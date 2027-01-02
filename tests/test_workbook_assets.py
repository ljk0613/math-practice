import hashlib
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

import daguan
from workbook_assets import ASSETS, ensure_asset, sha256


class QuietHandler(SimpleHTTPRequestHandler):
    requests = []

    def log_message(self, format, *args):  # noqa: A002 - signature from the base class
        type(self).requests.append(self.path)


def digest(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


class AssetLoaderTests(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        base = Path(self.tmp.name)
        self.remote = base / "remote"
        self.remote.mkdir()
        self.root = base / "root"
        self.root.mkdir()
        self.cache = base / "cache"
        self.payload = b"fake workbook pdf bytes " * 100
        (self.remote / "calculus.pdf").write_bytes(self.payload)
        QuietHandler.requests = []
        handler = partial(QuietHandler, directory=str(self.remote))
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.base_url = f"http://127.0.0.1:{self.server.server_address[1]}"

    def test_matching_local_copy_is_used_without_download(self):
        (self.root / "calculus.pdf").write_bytes(self.payload)

        path = ensure_asset(
            "calculus.pdf", digest(self.payload), root=self.root, cache_dir=self.cache, base_url=self.base_url
        )

        self.assertEqual(path, self.root / "calculus.pdf")
        self.assertEqual(QuietHandler.requests, [])

    def test_verified_cache_copy_is_used_without_download(self):
        self.cache.mkdir()
        (self.cache / "calculus.pdf").write_bytes(self.payload)

        path = ensure_asset(
            "calculus.pdf", digest(self.payload), root=self.root, cache_dir=self.cache, base_url=self.base_url
        )

        self.assertEqual(path, self.cache / "calculus.pdf")
        self.assertEqual(QuietHandler.requests, [])

    def test_missing_asset_is_downloaded_and_verified(self):
        path = ensure_asset(
            "calculus.pdf", digest(self.payload), root=self.root, cache_dir=self.cache, base_url=self.base_url
        )

        self.assertEqual(path, self.cache / "calculus.pdf")
        self.assertEqual(sha256(path), digest(self.payload))
        self.assertEqual(QuietHandler.requests, ["/calculus.pdf"])
        self.assertEqual([entry.name for entry in self.cache.iterdir()], ["calculus.pdf"])

    def test_corrupt_cached_file_is_replaced(self):
        self.cache.mkdir()
        (self.cache / "calculus.pdf").write_bytes(b"corrupted")

        path = ensure_asset(
            "calculus.pdf", digest(self.payload), root=self.root, cache_dir=self.cache, base_url=self.base_url
        )

        self.assertEqual(sha256(path), digest(self.payload))
        self.assertEqual(QuietHandler.requests, ["/calculus.pdf"])

    def test_downloaded_digest_mismatch_raises_and_leaves_no_file(self):
        with self.assertRaisesRegex(ValueError, "校验失败"):
            ensure_asset("calculus.pdf", "0" * 64, root=self.root, cache_dir=self.cache, base_url=self.base_url)

        self.assertFalse((self.cache / "calculus.pdf").exists())
        self.assertEqual(list(self.cache.glob("*.part")), [])

    def test_assets_table_matches_daguan_digests(self):
        self.assertEqual(dict(ASSETS), {"calculus.pdf": daguan.CALC, "algebra.pdf": daguan.LINEAR})
