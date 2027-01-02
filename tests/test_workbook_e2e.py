"""Browser tests for the local-first workbook UI.

The page is built from the real workbook.html, study.js and app.js with a
small synthetic question bank, so no PDFs or Streamlit runtime are needed.
Requires the optional Playwright dependency (requirements-dev.txt) and a
Chromium build (python -m playwright install chromium).
"""

from __future__ import annotations

import datetime as dt
import json
import tempfile
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

try:
    from playwright.sync_api import expect, sync_playwright
except ImportError:  # Playwright is an optional local/CI dependency.
    sync_playwright = None

PNG_1X1 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="

BANK_ROWS = [
    ["k1", "极限计算", "1.1.1-001 求极限", 10, [PNG_1X1]],
    ["k2", "极限计算", "1.1.1-002 求极限", 10, [PNG_1X1]],
    ["k3", "连续", "1.1.2-003 判断连续", 20, [PNG_1X1]],
    ["k4", "线代·矩阵", "线代·矩阵 · 1. 逆矩阵", 23, [PNG_1X1]],
]


def render_page(rows):
    html = (ROOT / "workbook.html").read_text(encoding="utf8")
    html = html.replace("__STUDY__", (ROOT / "study.js").read_text(encoding="utf8"))
    html = html.replace("__APP__", (ROOT / "app.js").read_text(encoding="utf8"))
    bank = json.dumps(rows, ensure_ascii=False).replace("<", "\\u003c")
    return html.replace("__BANK__", bank)


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):  # noqa: A002 - signature from the base class
        pass


@unittest.skipIf(sync_playwright is None, "需要安装 playwright（requirements-dev.txt）")
class WorkbookE2ETests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        (Path(cls.tmp.name) / "index.html").write_text(render_page(BANK_ROWS), encoding="utf8")
        handler = partial(QuietHandler, directory=cls.tmp.name)
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.url = f"http://127.0.0.1:{cls.server.server_address[1]}/index.html"
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch()

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()
        cls.tmp.cleanup()

    def setUp(self):
        self.context = self.browser.new_context(accept_downloads=True)
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.set_default_timeout(5000)
        self.page_errors = []
        self.page.on("pageerror", lambda error: self.page_errors.append(str(error)))
        self.page.goto(self.url)
        self.page.locator("#menu button").first.wait_for()

    def tearDown(self):
        self.assertEqual(self.page_errors, [])

    def storage(self, key):
        return self.page.evaluate("key => JSON.parse(localStorage.getItem(key))", key)

    def open_sequential(self):
        self.page.locator('#menu [data-value="bank"]').click()
        expect(self.page.locator("#results")).to_contain_text("共 4 题")
        self.page.locator("#results").get_by_role("button", name="顺序练习").click()
        expect(self.page.locator(".tag.badge")).to_contain_text("1 / 4")

    def test_first_visit_creates_default_profile(self):
        expect(self.page.locator("#profile")).to_contain_text("我的练习")
        menu = self.page.locator("#menu")
        for title in ["学习首页", "题库中心", "知识体系", "智能复习", "我的收藏", "我的笔记"]:
            expect(menu).to_contain_text(title)
        expect(self.page.locator("#view")).to_contain_text("快速开始")
        expect(self.page.locator("#view")).to_contain_text("极限计算")
        self.assertEqual(self.storage("math-workbook-v1:我的练习"), [])
        self.assertEqual(self.page.evaluate("() => localStorage.getItem('math-selected')"), "我的练习")

    def test_wrong_answer_enters_review_and_redo_clears_it(self):
        self.open_sequential()
        expect(self.page.locator("#view h2")).to_have_text("极限计算")
        expect(self.page.locator("#view")).to_contain_text("#1 · 1.1.1-001 · 高等数学 PDF 第 10 页")
        expect(self.page.locator("#paper img")).to_have_count(1)

        self.page.locator('[data-action="mark"][data-value="错"]').click()
        expect(self.page.locator(".tag.badge")).to_contain_text("2 / 4")
        expect(self.page.locator("#view")).to_contain_text("1.1.1-002")
        self.assertEqual(self.storage("math-workbook-v1:我的练习"), [["k1", "错"]])
        expect(self.page.locator('#menu [data-value="review"]')).to_contain_text("1")

        self.page.locator('[data-action="back"]').click()
        self.page.locator('#menu [data-value="review"]').click()
        expect(self.page.locator("#results")).to_contain_text("共 1 题")
        expect(self.page.locator("#results")).to_contain_text("极限计算 · PDF 第 10 页")
        self.page.locator('#results [data-action="open"]').first.click()
        expect(self.page.locator(".tag.badge")).to_contain_text("1 / 1")

        self.page.locator('[data-action="mark"][data-value="对"]').click()
        expect(self.page.locator("#view")).to_contain_text("本轮练习完成")
        expect(self.page.locator("#view")).to_contain_text("共 1 题 · 做对 1 题")
        self.page.wait_for_function(
            "() => JSON.parse(localStorage.getItem('math-study-v2:我的练习')).cursor === null"
        )
        self.assertNotIn("resume", self.storage("math-study-v2:我的练习"))

        self.page.locator('#menu [data-value="home"]').click()
        expect(self.page.locator("#view")).to_contain_text("已练 1 / 4")
        expect(self.page.locator("#view")).to_contain_text("待复习 0")
        expect(self.page.locator('#menu [data-value="review"] small')).to_have_count(0)

    def test_continue_resumes_unfinished_session(self):
        self.open_sequential()
        self.page.locator('[data-action="mark"][data-value="对"]').click()
        expect(self.page.locator(".tag.badge")).to_contain_text("2 / 4")
        self.page.locator('[data-action="back"]').click()
        self.page.locator('#menu [data-value="home"]').click()
        start = self.page.locator('[data-action="continue"]')
        expect(start).to_contain_text("继续练习")
        start.click()
        expect(self.page.locator(".tag.badge")).to_contain_text("2 / 4")
        expect(self.page.locator("#view")).to_contain_text("1.1.1-002")
        self.page.locator('[data-action="mark"][data-value="跳过"]').click()
        expect(self.page.locator(".tag.badge")).to_contain_text("3 / 4")
        self.assertEqual(self.storage("math-workbook-v1:我的练习"), [["k1", "对"], ["k2", "跳过"]])

    def test_notes_favorite_zoom_and_persistence_after_reload(self):
        self.open_sequential()
        self.page.locator('[data-action="favorite"]').click()
        expect(self.page.locator('[data-action="favorite"]')).to_contain_text("已收藏")

        self.page.locator('[data-action="edit"]').click()
        self.page.locator("#memo").fill("先求左右极限")
        self.page.locator('#modal [data-action="save"]').click()
        expect(self.page.locator("#view details")).to_contain_text("先求左右极限")
        expect(self.page.locator("#modal")).not_to_be_visible()

        paper = self.page.locator("#paper")
        paper.click()
        expect(paper).to_have_class("paper zoom")
        paper.click()
        expect(paper).to_have_class("paper")

        self.page.reload()
        self.page.locator("#menu button").first.wait_for()
        expect(self.page.locator("#profile")).to_contain_text("我的练习")
        extra = self.storage("math-study-v2:我的练习")
        self.assertEqual(extra["stars"], ["k1"])
        self.assertEqual(extra["notes"], {"k1": "先求左右极限"})

        self.page.locator('#menu [data-value="note"]').click()
        expect(self.page.locator("#results")).to_contain_text("共 1 题")
        expect(self.page.locator("#results")).to_contain_text("先求左右极限")
        self.page.locator('#menu [data-value="star"]').click()
        expect(self.page.locator("#results")).to_contain_text("共 1 题")
        expect(self.page.locator("#results")).to_contain_text("1.1.1-001")

    def test_search_by_code_and_subject_filter(self):
        self.page.locator('#menu [data-value="bank"]').click()
        expect(self.page.locator("#results")).to_contain_text("共 4 题")

        self.page.locator("#query").fill("1.1.1-002")
        expect(self.page.locator("#results")).to_contain_text("共 1 题")
        expect(self.page.locator("#results")).to_contain_text("1.1.1-002")

        self.page.locator("#query").fill("")
        expect(self.page.locator("#results")).to_contain_text("共 4 题")

        self.page.locator("#subject").select_option(label="线性代数")
        expect(self.page.locator("#results")).to_contain_text("共 1 题")
        expect(self.page.locator("#results")).to_contain_text("线代 23 页 · 1")
        expect(self.page.locator("#subject")).to_have_value("线性代数")

    def test_export_and_import_backup_as_new_profile(self):
        self.open_sequential()
        self.page.locator('[data-action="mark"][data-value="错"]').click()
        expect(self.page.locator(".tag.badge")).to_contain_text("2 / 4")
        self.page.wait_for_function(
            "() => JSON.parse(localStorage.getItem('math-study-v2:我的练习')).cursor === 'k2'"
        )

        self.page.locator("#profile").click()
        expect(self.page.locator("#modalTitle")).to_have_text("本地档案")
        with self.page.expect_download() as download_info:
            self.page.locator('#modal [data-action="backup"]').click()
        download = download_info.value
        self.assertEqual(download.suggested_filename, "数学练习记录.json")
        backup = json.loads(Path(download.path()).read_text(encoding="utf-8"))
        self.assertEqual(backup["version"], 2)
        self.assertEqual(backup["log"], [["k1", "错"]])
        self.assertEqual(backup["extra"]["cursor"], "k2")

        with self.page.expect_file_chooser() as chooser_info:
            self.page.locator('#modal [data-action="restore"]').click()
        chooser_info.value.set_files(download.path())

        expect(self.page.locator("#modalTitle")).to_have_text("新建档案")
        self.page.locator("#name").fill("备份档案")
        self.page.locator('#modal [data-action="create"]').click()
        expect(self.page.locator("#profile")).to_contain_text("备份档案")
        expect(self.page.locator("#view")).to_contain_text("待复习 1")
        expect(self.page.locator("#modal")).not_to_be_visible()
        self.assertEqual(self.storage("math-workbook-v1:备份档案"), [["k1", "错"]])
        self.assertEqual(self.storage("math-workbook-v1:我的练习"), [["k1", "错"]])

    def test_invalid_backup_shows_error_dialog(self):
        invalid = Path(self.tmp.name) / "invalid.json"
        invalid.write_text("{not json", encoding="utf-8")
        self.page.locator("#profile").click()
        with self.page.expect_file_chooser() as chooser_info:
            self.page.locator('#modal [data-action="restore"]').click()
        chooser_info.value.set_files(str(invalid))

        expect(self.page.locator("#modalTitle")).to_have_text("无法导入")

    def test_theme_toggle_persists_across_reload(self):
        dark = "() => document.documentElement.classList.contains('dark')"
        self.assertFalse(self.page.evaluate(dark))
        self.page.locator('[data-action="theme"]').click()
        self.assertTrue(self.page.evaluate(dark))
        self.assertEqual(self.page.evaluate("() => localStorage.getItem('math-theme')"), "dark")
        self.page.reload()
        self.page.locator("#menu button").first.wait_for()
        self.assertTrue(self.page.evaluate(dark))
        self.page.locator('[data-action="theme"]').click()
        self.assertFalse(self.page.evaluate(dark))

    def test_exam_date_shows_countdown(self):
        target = (dt.date.today() + dt.timedelta(days=30)).isoformat()
        self.page.locator('[data-action="exam"]').click()
        self.page.locator("#date").fill(target)
        self.page.locator('#modal [data-action="saveDate"]').click()

        days = self.page.locator("#view section.stat").filter(has_text="距初试").locator(".big")
        expect(days).to_have_text("30")
        self.assertEqual(self.page.evaluate("() => localStorage.getItem('math-exam:我的练习')"), target)
