#!/usr/bin/env python3
"""Download a Noto Sans JP subset covering exactly the glyphs the mockups use."""
import glob, html, os, re, urllib.parse, urllib.request

chars = set()
for p in glob.glob(os.path.join(os.path.dirname(os.path.abspath(__file__)), "*.svg")):
    s = open(p).read()
    for m in re.findall(r"<text[^>]*>(.*?)</text>", s, re.S):
        chars.update(html.unescape(m))
chars.update(map(chr, range(0x20, 0x7f)))
chars.update("ー・、。「」（）〜＋×→←↑↓")
text = "".join(sorted(c for c in chars if c.strip()))
os.makedirs("/tmp/fonts-data/fonts", exist_ok=True)
ua = "Mozilla/5.0 (Linux; U; Android 2.2)"
for w in (400, 500, 700):
    url = ("https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@%d&text=%s"
           % (w, urllib.parse.quote(text)))
    css = urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": ua}), timeout=40).read().decode()
    u = re.findall(r"url\((https://[^)]+)\)", css)[0]
    data = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": ua}), timeout=40).read()
    open("/tmp/fonts-data/fonts/NotoSansJP-%d.ttf" % w, "wb").write(data)
    print("font", w, len(data), "bytes;", len(text), "glyphs requested")
