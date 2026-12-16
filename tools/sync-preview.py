#!/usr/bin/env python3
"""將 root 檔同步去 preview/（測試站）

preview 同 root 有三處結構性差異，唔可以盲複製：
  1. index.html 嘅 APK link：release/ → ../release/
  2. js/pdfium-engine.js 嘅 vendor 路徑：../vendor/ → ../../vendor/
  3. sw.js 嘅快取名：pdf-zoom-vNN → pdf-zoom-preview-NN
     同 ENGINE_WASM 路徑：vendor/... → ../vendor/...

用法：python3 tools/sync-preview.py
"""
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FILES = [
    "index.html",
    "privacy.html",
    "css/app.css",
    "js/app.js",
    "js/render-engine.js",
    "js/pdfium-engine.js",
    "sw.js",
    "manifest.webmanifest",
]


def transform(name, text):
    if name == "index.html":
        return text.replace('href="release/', 'href="../release/')
    if name == "js/pdfium-engine.js":
        return text.replace("'../vendor/", "'../../vendor/")
    if name == "sw.js":
        text = text.replace("const V = 'pdf-zoom-v", "const V = 'pdf-zoom-preview-")
        return text.replace("const ENGINE_WASM = 'vendor/", "const ENGINE_WASM = '../vendor/")
    return text


def main():
    changed = []
    for name in FILES:
        src = os.path.join(ROOT, name)
        dst = os.path.join(ROOT, "preview", name)
        with open(src, encoding="utf-8") as f:
            want = transform(name, f.read())
        have = None
        if os.path.exists(dst):
            with open(dst, encoding="utf-8") as f:
                have = f.read()
        if have != want:
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            with open(dst, "w", encoding="utf-8") as f:
                f.write(want)
            changed.append(name)

    if changed:
        print("已同步：" + "、".join(changed))
    else:
        print("preview 已經同 root 同步")
    return 0


if __name__ == "__main__":
    sys.exit(main())
