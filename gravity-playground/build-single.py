"""Packs each page into one file that opens with a double-click: Gravity.html and Universe-app.html.
Run: python3 build-single.py"""
import base64, pathlib, re
here = pathlib.Path(__file__).resolve().parent
icon = 'data:image/png;base64,' + base64.b64encode((here / 'icon-180.png').read_bytes()).decode()
def script(m):
    js = (here / m[1]).read_text('utf-8')
    assert '</script' not in js
    return '<script>\n' + js + '</script>'
for page, out in [('index.html', 'Gravity.html'), ('universe.html', 'Universe-app.html')]:
    html = (here / page).read_text('utf-8')
    html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', f'<link rel="icon" href="{icon}">\n').replace('href="icon-180.png"', f'href="{icon}"')
    html = re.sub(r'<a [^>]*data-web.*?</a>\n?', '', html)      # links between pages only work on the web
    html, n = re.subn(r'<script src="([\w.]+)"></script>', script, html)
    assert n == 2, page
    (here / out).write_text(html, 'utf-8')
