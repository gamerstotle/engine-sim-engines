"""Packs the app into one file, Fractals.html, that opens with a double-click. Run: python3 build-single.py"""
import base64, pathlib
here = pathlib.Path(__file__).resolve().parent
html, js = ((here / f).read_text('utf-8') for f in ('index.html', 'app.js'))
icon = 'data:image/png;base64,' + base64.b64encode((here / 'icon-180.png').read_bytes()).decode()
assert '</script' not in js
for old, new in [
    ('<link rel="manifest" href="manifest.webmanifest">\n', f'<link rel="icon" href="{icon}">\n'),
    ('href="icon-180.png"', f'href="{icon}"'),
    ('<script src="app.js"></script>', '<script>\n' + js + '</script>'),
]:
    assert html.count(old) == 1, old
    html = html.replace(old, new)
(here / 'Fractals.html').write_text(html, 'utf-8')
