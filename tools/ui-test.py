#!/usr/bin/env python3
"""快圖PDF 真 Chromium 測試（390×844 @3x）

跑法：
    PLAYWRIGHT_BROWSERS_PATH=/opt/data/profiles/apps/cache/pw/browsers \
    /opt/data/profiles/apps/cache/pwpy/bin/python tools/ui-test.py

會自己起一個 127.0.0.1 隨機 port 嘅靜態 server（只供測試），跑完自動收。
"""
import functools
import http.server
import os
import re
import socketserver
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIXTURE = os.path.join(ROOT, "tools", "fixtures", "sample.pdf")
FAILS = []


def wait(page, expr, timeout):
    try:
        page.wait_for_function(expr, timeout=timeout)
        return True
    except Exception:
        return False


def check(name, cond, detail=""):
    if cond:
        print(f"  \033[32m✓\033[0m {name}")
    else:
        print(f"  \033[31m✗\033[0m {name} {detail}")
        FAILS.append(name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        pass


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def start_server():
    handler = functools.partial(Quiet, directory=ROOT)
    httpd = Server(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def main():
    if not os.path.exists(FIXTURE):
        print(f"缺少測試 PDF：{FIXTURE}")
        return 1

    httpd, port = start_server()
    base = f"http://127.0.0.1:{port}"
    errs = []

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(args=["--no-sandbox"])
            ctx = browser.new_context(
                viewport={"width": 390, "height": 844},
                device_scale_factor=3,
                is_mobile=True,
                has_touch=True,
                locale="zh-HK",
            )
            page = ctx.new_page()
            page.on("pageerror", lambda e: errs.append(f"pageerror: {e}"))
            page.on("console", lambda m: errs.append(f"console: {m.text}") if m.type == "error" else None)

            print("── 首頁 ──")
            page.goto(f"{base}/index.html", wait_until="load")
            page.wait_for_function("() => !!window.__pz", timeout=20000)
            check("標題係快圖PDF", "快圖PDF" in page.title(), page.title())
            check("首頁顯示", page.evaluate("!document.getElementById('home').hidden"))
            check("閱讀器隱藏", page.evaluate("document.getElementById('stage').hidden"))
            ver = page.text_content("#menuVersion") or ""
            check("版本行有 vNN", bool(re.search(r"v\d+", ver)), ver)
            empty_n = page.evaluate("document.querySelectorAll('#homeList .home-empty').length")
            check("首頁空狀態只出一次（唔重複）", empty_n == 1, f"{empty_n} 個")
            theme_before = page.evaluate("getComputedStyle(document.body).backgroundColor")

            print("── 開檔 ──")
            page.set_input_files("#file", FIXTURE)
            opened = wait(page,
                "() => { try { return window.__pz.state().pageCount > 0 } catch(e) { return false } }",
                45000)
            check("PDF 開到（2 頁）", opened, "45 秒內未開到文件")
            if not opened:
                browser.close()
                return 1
            wait(page, "() => window.__pz.perf().sharpness === 1", 45000)
            st = page.evaluate("window.__pz.state()")
            pf = page.evaluate("window.__pz.perf()")
            check("頁數 = 2", st["pageCount"] == 2, st.get("pageCount"))
            check("閱讀器顯示、首頁隱藏", page.evaluate(
                "!document.getElementById('stage').hidden && document.getElementById('home').hidden"))
            check("頁碼顯示 1 / 2", (page.text_content("#pgLabel") or "").strip() == "1 / 2",
                  page.text_content("#pgLabel"))
            check("已出清晰格", pf["tileCount"] >= 1 and pf["detailMpx"] > 0, pf)
            check("清晰度 = 1", pf["sharpness"] == 1, pf.get("sharpness"))
            check("載入提示已收", page.evaluate("document.getElementById('badge').hidden"))

            print("── 放大 4× ──")
            page.evaluate("window.__pz.zoomTo(window.__pz.state().fitScale * 4)")
            zoomed = wait(page,
                "() => { const s = window.__pz.state(); return s.s > s.fitScale * 3.8 }", 20000)
            check("放大 4× 生效", zoomed, "縮放倍數冇升")
            wait(page, "() => window.__pz.perf().detailScale > 2", 45000)
            pf2 = page.evaluate("window.__pz.perf()")
            check("縮放倍數真係大過 3.8×", pf2["detailScale"] > 2, pf2["detailScale"])
            check("放大後清晰度提升", pf2["detailScale"] > pf["detailScale"] * 2,
                  f'{pf["detailScale"]} → {pf2["detailScale"]}')
            px = page.evaluate("""() => {
              const cs = [...document.querySelectorAll('#detailLayer canvas')];
              if (!cs.length) return { n: 0 };
              const c = cs[0], ctx = c.getContext('2d');
              const w = Math.min(80, c.width), h = Math.min(80, c.height);
              const d = ctx.getImageData(0, 0, w, h).data;
              let min = 255, max = 0;
              for (let i = 0; i < d.length; i += 4) {
                const v = (d[i] + d[i+1] + d[i+2]) / 3;
                if (v < min) min = v; if (v > max) max = v;
              }
              return { n: cs.length, spread: max - min };
            }""")
            check("放大後畫面有內容（非空白）", px.get("spread", 0) > 20, px)

            print("── 搵字 ──")
            page.evaluate("document.getElementById('openBtn').click()")
            wait(page, "() => !document.getElementById('findBar').hidden", 5000)
            page.fill("#findInput", "申請")
            found = wait(page,
                "() => /\\d+ \\/ \\d+/.test(document.getElementById('findCount').textContent)", 45000)
            count_text = (page.text_content("#findCount") or "").strip()
            check("搵字有結果", found and bool(count_text), count_text or "冇結果數")
            parts = [int(x) for x in count_text.split("/")] if found else [0, 0]
            cur, total = parts
            check("目前結果編號有效", 1 <= cur <= total, count_text)
            check("黃框層有尺寸", page.evaluate(
                "(() => { const c = document.getElementById('findOverlay'); return c.width > 0 && c.height > 0 })()"))
            page.evaluate("document.getElementById('findClose').click()")

            print("── 返回首頁 ──")
            page.evaluate("document.getElementById('backHome').click()")
            back = wait(page, "() => !document.getElementById('home').hidden", 10000)
            check("返到首頁", back)
            wait(page, "() => document.querySelectorAll('#homeList .file-card').length > 0", 10000)
            cards = page.evaluate("document.querySelectorAll('#homeList .file-card').length")
            check("最近開啟有紀錄", cards >= 1, cards)
            check("最近開啟卡冇重複", cards == 1, f"{cards} 張")

            print("── 日光／黑夜 ──")
            page.evaluate("document.getElementById('menuBtn').click()")
            page.evaluate("document.getElementById('menuTheme').click()")
            page.wait_for_timeout(400)
            theme_after = page.evaluate("getComputedStyle(document.body).backgroundColor")
            check("切換主題會變色", theme_before != theme_after, f"{theme_before} → {theme_after}")

            print("── 私隱政策 ──")
            foot = page.evaluate("""() => {
              const a = document.querySelector('.home-foot a'); const cs = getComputedStyle(a);
              const bg = getComputedStyle(document.getElementById('home')).backgroundColor;
              const rgb = c => c.match(/[\d.]+/g).slice(0,3).map(Number);
              const op = parseFloat(cs.opacity);
              const fg = rgb(cs.color), bk = rgb(bg);
              const mix = fg.map((v,i)=>v*op + bk[i]*(1-op));
              const lum = c => { const [r,g,b] = c.map(v=>{v/=255; return v<=0.03928? v/12.92 : Math.pow((v+0.055)/1.055,2.4)}); return 0.2126*r+0.7152*g+0.0722*b; };
              const L1 = lum(mix), L2 = lum(bk);
              return { ratio: (Math.max(L1,L2)+0.05)/(Math.min(L1,L2)+0.05), h: a.getBoundingClientRect().height };
            }""")
            check("私隱連結對比 >= 4.5（日光）", foot["ratio"] >= 4.5, round(foot["ratio"], 2))
            check("私隱連結觸控高度 >= 44px", foot["h"] >= 44, round(foot["h"], 1))
            link = page.evaluate("(() => { const a = document.querySelector('.home-foot a'); return a ? {href: a.getAttribute('href'), text: a.textContent.trim(), visible: a.offsetParent !== null} : null })()")
            check("首頁有私隱政策連結", bool(link and link["href"] == "privacy.html" and link["visible"]), link)
            page.goto(f"{base}/privacy.html", wait_until="load")
            ptxt = page.inner_text("body")
            check("私隱頁標題正確", "私隱政策" in (page.title() or "") and "快圖PDF" in ptxt, page.title())
            check("私隱頁冇提 AdMob（首版無廣告）", "AdMob" not in ptxt and "廣告 ID" not in ptxt and "advertising ID" not in ptxt.lower(), "仲有 AdMob／廣告 ID 字眼")
            page.goto(f"{base}/index.html", wait_until="load")
            page.wait_for_function("() => !!window.__pz", timeout=20000)

            print("── Console ──")
            noise = [e for e in errs if "favicon" not in e.lower()]
            check("0 console / page error", not noise, str(noise[:3]))

            browser.close()
    finally:
        httpd.shutdown()
        httpd.server_close()

    if FAILS:
        print(f"\n\033[31m{len(FAILS)} 項失敗\033[0m")
        return 1
    print("\n\033[32m全部通過\033[0m")
    return 0


if __name__ == "__main__":
    sys.exit(main())
