"""Standalone Cloud entry point for the browser-local workbook."""
import base64
import hashlib
import io
import json
from pathlib import Path

import pymupdf
import streamlit as st
from PIL import Image

import daguan

ROOT = Path(__file__).resolve().parent


@st.cache_resource(show_spinner="正在整理高数和线代原题，首次加载需要一点时间…")
def question_data() -> str:
    rows = []
    for filename, digest in (("calculus.pdf", daguan.CALC), ("algebra.pdf", daguan.LINEAR)):
        path = ROOT / filename
        if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
            raise ValueError("题册版本不匹配")
        with pymupdf.open(path) as doc:
            for number, (tag, clips, stem) in enumerate(daguan.extract(doc, digest == daguan.LINEAR), 1):
                key = hashlib.sha256(f"{digest}:{number}".encode()).hexdigest()
                images = []
                for page, *rect in clips:
                    pix = doc[page - 1].get_pixmap(matrix=pymupdf.Matrix(1.7, 1.7),
                                                   clip=rect, colorspace=pymupdf.csGRAY)
                    buf = io.BytesIO()
                    Image.frombytes("L", (pix.width, pix.height), pix.samples).save(buf, "WEBP", quality=86)
                    images.append(base64.b64encode(buf.getvalue()).decode())
                rows.append([key, tag, stem, clips[0][0], images])
    if len(rows) != 4276:
        raise ValueError("题数异常")
    return json.dumps(rows, ensure_ascii=False).replace("<", "\\u003c")

def workbook() -> str:
    html = (ROOT / "workbook.html").read_text(encoding="utf8")
    for marker, filename in (("__STUDY__", "study.js"), ("__APP__", "app.js")):
        html = html.replace(marker, (ROOT / filename).read_text(encoding="utf8"))
    return html.replace("__BANK__", question_data())


if __name__ == "__main__":
    st.set_page_config(page_title="考研数学 · 练习册", layout="wide")
    if hasattr(st, "iframe"):
        st.iframe(workbook(), height="content")
    else:  # Existing installations on Streamlit 1.49.
        st.components.v1.html(workbook(), height=1000, scrolling=True)
