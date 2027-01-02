# 考研数学练习册

- [在线刷题](https://ljk0613-math-practice.streamlit.app/) · 4,276 道高数和线代题，支持搜题、个性化推荐和错题重练。

## 在线刷题教程

打开后自动建立「我的练习」档案，无需注册。请自行核对答案并标记结果，练习册暂不提供标准答案或自动判分。

1. **开始练习**。首页根据最近 100 次操作中的知识点错误情况推荐题目，每第 5 次选题优先安排新题。中途返回首页，点「继续练习」回到上次停留的题目。开始另一组练习后，续练位置随之更新。
2. **选题**。在「题库中心」组合筛选学科、章节、考点和做题状态。可搜题干、年份、笔记、题号或全库编号。例如输入 `2.2.2.2.1.3-008` 找到高数第 61 页的极限题。线代同页可能重号，可用列表里的 `#序号` 精确定位。
3. **专项练习**。在「知识体系」展开章节，选择练习整章或某个知识点。题目列表可顺序练习、从指定题目开始，或随机抽取最多 10 道题，优先抽取未做题。
4. **做题和复习**。点击题图放大。点「做错了」加入待复习，点「做对了」移出，跳过保留原状态。「智能复习」优先显示多次做错的题，首页列出最近出现过错误的知识点。进度按不同题目的最后一次对错标记统计。
5. **收藏和笔记**。在题目上方收藏或写笔记，随时在导航中查看。保存空白笔记会移除该条笔记。点击「同类练习」可练习本考点的其他题目。
6. **每日学习**。首页提供每日一题、随机快练和可自行设置的初试倒计时。右上角可切换浅色或深色显示。

### 保存进度与换设备

数据保存在当前设备的当前浏览器。不同浏览器不会自动同步。档案没有密码保护。请在清除网站数据或换设备前备份。

- 在电脑端点击侧栏下方的档案名，手机端点击右上方档案名。可切换或新建档案。
- 选中要备份的档案，点击「导出当前档案」，保存下载的 `数学练习记录.json`。备份包含答题历史、收藏、笔记和续练位置，主题与目标日期仅在本机保存。
- 点击「导入为新档案」，选择备份并输入新名称。支持旧版答题历史和新版 JSON 文件，不覆盖原档案。备份包含个人笔记，请自行保管。

## 题库与实现

题库来自澄潇宇数学大观的排版优化版高数题册和线代题册。高数 3,320 题，线代 956 题。

- `daguan.py` 根据题号、字体和版面坐标识别题目，处理双栏、跨页及矩阵题。
- `workbook_app.py` 从本地或缓存读取两份 PDF，生成原题图和检索数据。
- `workbook_assets.py` 在找不到题册 PDF 时，从 GitHub Release（标签 `workbook-v1`）下载 `calculus.pdf` 和 `algebra.pdf`，并用 `daguan.py` 中记录的 SHA-256 校验；校验失败会删除文件并报错。两本 PDF 不再提交到 git。
- `workbook.html` 和 `app.js` 提供浏览器界面，用 localStorage 保存学习记录。
- `study.js` 处理章节索引、搜索、推荐和备份校验。安装 Node.js 后可选运行 `node --test study.test.js` 检查核心逻辑。
- `tests/` 下的 `test_workbook_assets.py` 覆盖题册下载与校验；`test_workbook_e2e.py` 用 Playwright 驱动真实页面（注入合成题库，无需 PDF）验证建档、答题、错题复习、续练、收藏笔记、搜索筛选、备份导入、主题与倒计时。

## 本地运行

在项目根目录执行以下命令。首次打开会自动下载约 9 MB 的两本题册并生成题图，需要一点时间；之后的运行直接读缓存。

```bash
python -m pip install -r requirements.txt
python -m streamlit run workbook_app.py
```

- 想提前下载题册可运行 `python workbook_assets.py`，两个 PDF 会保存到缓存目录（默认 `~/.cache/math-workbook`，可用环境变量 `MATH_WORKBOOK_CACHE` 指定，`MATH_WORKBOOK_ASSET_BASE` 可替换下载地址）。如果项目根目录已有校验通过的 PDF，会直接使用。
- 浏览器端到端测试（可选）：

```bash
python -m pip install -r requirements-dev.txt
python -m playwright install chromium
python -m unittest discover -s tests -p "test_workbook_e2e.py" -v
python -m unittest discover -s tests -p "test_workbook_assets.py" -v
```

在 Streamlit Community Cloud 部署时，选择 `workbook_app.py` 作为入口。应用无需模型密钥或云数据库；首次冷启动会从 Release 下载并校验题册。
