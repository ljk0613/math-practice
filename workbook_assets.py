"""Locate, download and verify the two workbook PDFs.

The PDFs are not stored in git; they are assets of the ``workbook-v1``
GitHub release. A local copy at the repository root or in the cache
directory is used when its SHA-256 matches the digest recorded in
``daguan.py``; otherwise the file is downloaded from the release and
verified before use.
"""

from __future__ import annotations

import hashlib
import os
import tempfile
import urllib.request
from pathlib import Path

import daguan

ROOT = Path(__file__).resolve().parent
RELEASE_BASE = os.environ.get(
    "MATH_WORKBOOK_ASSET_BASE",
    "https://github.com/ljk0613/math-practice/releases/download/workbook-v1",
)
CACHE_DIR = Path(os.environ.get("MATH_WORKBOOK_CACHE") or Path.home() / ".cache" / "math-workbook")
ASSETS = (("calculus.pdf", daguan.CALC), ("algebra.pdf", daguan.LINEAR))


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def _download(url: str, target: Path, timeout: float = 120.0) -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    handle, temp_name = tempfile.mkstemp(dir=target.parent, prefix=target.name, suffix=".part")
    try:
        with os.fdopen(handle, "wb") as out, urllib.request.urlopen(url, timeout=timeout) as response:
            while chunk := response.read(1 << 16):
                out.write(chunk)
        os.replace(temp_name, target)
    finally:
        Path(temp_name).unlink(missing_ok=True)


def ensure_asset(
    filename: str,
    digest: str,
    *,
    root: Path | None = None,
    cache_dir: Path | None = None,
    base_url: str | None = None,
) -> Path:
    """Return a verified local path to a workbook PDF, downloading it if needed."""
    search_root = Path(root) if root is not None else ROOT
    cache = Path(cache_dir) if cache_dir is not None else CACHE_DIR
    base = (base_url if base_url is not None else RELEASE_BASE).rstrip("/")
    for candidate in (search_root / filename, cache / filename):
        if candidate.is_file() and sha256(candidate) == digest:
            return candidate
    target = cache / filename
    _download(f"{base}/{filename}", target)
    actual = sha256(target)
    if actual != digest:
        target.unlink(missing_ok=True)
        raise ValueError(f"{filename} 校验失败：期望 {digest}，实际 {actual}。请检查下载来源或缓存目录。")
    return target


if __name__ == "__main__":
    for name, expected in ASSETS:
        print(ensure_asset(name, expected))
