"""Render Shayanam's icons and logo card: full moon with Om and 27 nakshatras.
Uses the same drawing code as the app (js/moon.js), rendered by headless Chromium.
Usage: python3 tools/gen_moon_icons.py
"""
import base64
import os

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MOON_JS = open(os.path.join(ROOT, 'js/moon.js'), encoding='utf-8').read()
FONT = base64.b64encode(open(os.path.join(ROOT, 'fonts/poppins-bold.woff'), 'rb').read()).decode()
FONT_R = base64.b64encode(open(os.path.join(ROOT, 'fonts/poppins-medium.woff'), 'rb').read()).decode()

BG = 'radial-gradient(ellipse 85% 70% at 50% 38%, #2B4E86 0%, #172a5e 55%, #0B1339 100%)'

PAGE = f"""<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: Poppins; src: url(data:font/woff;base64,{FONT}); font-weight: 700; }}
@font-face {{ font-family: Poppins; src: url(data:font/woff;base64,{FONT_R}); font-weight: 500; }}
html, body {{ margin: 0; background: transparent; }}
.box {{ display: grid; place-items: center; background: {BG}; overflow: hidden; }}
.box svg {{ display: block; }}
.card {{ width: 520px; height: 600px; display: grid; justify-items: center; align-content: center; gap: 6px; background: {BG}; font-family: Poppins; }}
.card .wm {{ font-size: 92px; font-weight: 700; line-height: 1.1; margin-top: -6px;
  background: linear-gradient(180deg, #F7E3AE, #C6A15B 60%, #9C7A3A); -webkit-background-clip: text; color: transparent; }}
.card .sl {{ font-size: 21px; font-weight: 500; color: #E2C88E; text-align: center; line-height: 1.55; }}
</style></head><body><div id="out"></div><script>{MOON_JS}</script></body></html>"""


def main():
    with sync_playwright() as p:
        br = p.chromium.launch()
        pg = br.new_page(device_scale_factor=1)
        pg.set_content(PAGE)
        pg.wait_for_function("document.fonts.ready.then(() => true)")

        def icon(name, size, scale):
            px = round(size * scale)
            pg.evaluate("""([size, px]) => {
              const o = document.getElementById('out');
              o.innerHTML = `<div class="box" style="width:${size}px;height:${size}px">` +
                SyMoon.emblemSVG({ elong: 180, highlight: -1, id: 'i' }).replace('<svg ', `<svg width="${px}" height="${px}" `) + '</div>';
            }""", [size, px])
            pg.locator('#out .box').screenshot(path=os.path.join(ROOT, 'icons', name))

        icon('icon-512.png', 512, 0.96)
        icon('icon-192.png', 192, 0.96)
        icon('maskable-512.png', 512, 0.74)        # Android safe zone
        icon('apple-touch-icon.png', 180, 0.9)
        icon('favicon-48.png', 48, 1.9)          # tiny size: just the moon and Om, larger

        pg.evaluate("""() => {
          document.getElementById('out').innerHTML = '<div class="card">' +
            SyMoon.emblemSVG({ elong: 180, highlight: -1, id: 'c' }).replace('<svg ', '<svg width="330" height="330" ') +
            '<div class="wm">शयनम्</div><div class="sl">या देवी सर्वभूतेषु निद्रारूपेण संस्थिता।<br>नमस्तस्यै नमस्तस्यै नमस्तस्यै नमो नमः॥</div></div>';
        }""")
        pg.wait_for_timeout(200)
        pg.locator('#out .card').screenshot(path=os.path.join(ROOT, 'img', 'logo-card.png'))
        br.close()
    from PIL import Image
    Image.open(os.path.join(ROOT, 'img', 'logo-card.png')).convert('RGB').save(
        os.path.join(ROOT, 'img', 'logo-card.jpg'), quality=88, optimize=True, progressive=True)
    os.remove(os.path.join(ROOT, 'img', 'logo-card.png'))
    print('moon icons done')


if __name__ == '__main__':
    main()
