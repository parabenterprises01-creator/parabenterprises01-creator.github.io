"""End-to-end browser tests for Shayanam (Playwright + local static server).
Run:  python3 tests/test_app.py   (screenshots go to tests/shots/)
"""
import functools
import http.server
import os
import socketserver
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
SHOTS = os.path.join(ROOT, 'tests', 'shots')
os.makedirs(SHOTS, exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.webmanifest': 'application/manifest+json', '.mp4': 'audio/mp4', '.woff': 'font/woff'}

    def log_message(self, *a):
        pass


def serve():
    handler = functools.partial(Quiet, directory=ROOT)
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f'http://localhost:{httpd.server_address[1]}/'


def shot(page, name):
    page.screenshot(path=os.path.join(SHOTS, name + '.png'))


def main():
    httpd, base = serve()
    errors, external = [], []
    with sync_playwright() as p:
        br = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        ctx = br.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.on('request', lambda r: external.append(r.url) if not r.url.startswith(base) and not r.url.startswith('data:') and not r.url.startswith('blob:') else None)

        # 1. onboarding + language
        pg.goto(base); pg.wait_for_selector('#onb')
        assert 'शयनम् मध्ये स्वागत' in pg.inner_text('#onb')
        shot(pg, '01-onboarding')
        pg.click('[data-onblang=hi]'); assert 'शयनम् में स्वागत' in pg.inner_text('#onb')
        pg.click('[data-onblang=mr]'); pg.click('[data-action=onbStart]')
        assert pg.locator('#onb').count() == 0
        assert 'पाच आधारस्तंभ' in pg.inner_text('main')
        assert pg.locator('.moon-today svg path').count() >= 27 and ('पक्ष' in pg.inner_text('.moon-today'))
        pg.wait_for_function("document.fonts.check('16px Poppins', 'शयनम्')")
        shot(pg, '02-home')

        # 2. sleep now: two sounds + 30 min timer
        pg.click('[data-action=sleepNow]')
        pg.wait_for_function("window.syAudio.state().nada === 'om-432' && window.syAudio.state().nature === 'rain' && window.syAudio.state().timerMinutes === 30", timeout=15000)
        st = pg.evaluate('window.syAudio.state()')
        assert st['playing'] and 1790 <= st['timerLeft'] <= 1800, st
        assert pg.evaluate("window.syAudio.ctx.state") == 'running'
        # loops are exactly 60 s and gapless (Web Audio loop window)
        assert pg.evaluate("window.syAudio.channels.nada.src.loop && window.syAudio.channels.nada.src.loopEnd") == 60
        assert pg.is_visible('#player') and 'पाऊस' in pg.inner_text('#player')
        shot(pg, '03-playing')

        # 2b. sleep choice: Om only, rain only, both
        pg.click('#player [data-action=stopAll]'); pg.wait_for_function('!window.syAudio.state().playing')
        pg.click('[data-sleepmix=om]'); assert 'ॐ नाद · ' in pg.inner_text('.sleep-now') and 'पाऊस' not in pg.inner_text('.sleep-now')
        pg.click('[data-action=sleepNow]')
        pg.wait_for_function("window.syAudio.state().nada === 'om-432' && window.syAudio.state().timerMinutes === 30", timeout=15000)
        assert pg.evaluate('window.syAudio.state().nature') is None
        pg.click('[data-sleepmix=rain]'); pg.click('[data-action=sleepNow]')
        pg.wait_for_function("window.syAudio.state().nature === 'rain' && window.syAudio.state().nada === null", timeout=15000)
        pg.click('[data-sleepmix=both]'); assert pg.get_attribute('[data-sleepmix=both]', 'aria-pressed') == 'true'
        pg.click('[data-action=sleepNow]')
        pg.wait_for_function("window.syAudio.state().nada === 'om-432' && window.syAudio.state().nature === 'rain'", timeout=15000)

        # 3. pause / resume / timer change / stop
        pg.click('#player [data-action=pause]'); pg.wait_for_function("window.syAudio.ctx.state === 'suspended'")
        pg.click('#player [data-action=resume]'); pg.wait_for_function("window.syAudio.ctx.state === 'running'")
        pg.click('#player [data-timer="10"]'); assert pg.evaluate('window.syAudio.state().timerMinutes') == 10
        pg.click('#player [data-timer="0"]'); assert pg.evaluate('window.syAudio.state().timerMinutes') == 0
        pg.click('#player [data-action=stopAll]'); pg.wait_for_function('!window.syAudio.state().playing')
        assert not pg.is_visible('#player')

        # 4. sounds mixer: one nada + one nature; switching replaces within channel
        pg.click('.tab[href="#sounds"]'); pg.wait_for_selector('.tiles')
        pg.click('.tile-main[data-sound=bells]'); pg.click('.tile-main[data-sound=ocean]')
        pg.wait_for_function("window.syAudio.state().nada === 'bells' && window.syAudio.state().nature === 'ocean'", timeout=15000)
        pg.click('.tile-main[data-sound=crickets]')
        pg.wait_for_function("window.syAudio.state().nature === 'crickets'", timeout=15000)
        assert pg.locator('.tile.on').count() == 2
        pg.fill('input[data-vol=nature]', '30'); pg.dispatch_event('input[data-vol=nature]', 'input')
        assert abs(pg.evaluate('window.syAudio.channels.nature.vol') - 0.3) < 0.01
        pg.click('.tile [data-fav=bells]'); assert pg.get_attribute('.tile [data-fav=bells]', 'aria-pressed') == 'true'
        shot(pg, '04-sounds')
        pg.click('.tile-main[data-sound=bells]'); pg.wait_for_function("window.syAudio.state().nada === null")
        pg.click('#player [data-action=stopAll]')

        # 5. every sound file decodes to a 60 s loop
        durations = pg.evaluate("""async () => {
          const out = {}; for (const s of window.SY_CONTENT.sounds) { const b = await window.syAudio.load(s); out[s.id] = Math.round(b.duration * 10) / 10; } return out; }""")
        assert all(59.9 <= d <= 60.2 for d in durations.values()), durations

        # 6. mantra + japa counter
        pg.click('.tab[href="#mantras"]'); pg.click('a[href="#mantra-nidra"]'); pg.wait_for_selector('.japa-btn')
        assert 'निद्रारूपेण' in pg.inner_text('.m-text')
        for _ in range(11):
            pg.click('.japa-btn')
        assert pg.inner_text('#jc') == '11' and 'जप पूर्ण' in pg.inner_text('#jmsg')
        shot(pg, '05-mantra')
        pg.click('[data-japa-reset=nidra]'); assert pg.inner_text('#jc') == '0'

        # 7. stories: filter, reader, background sound, font size
        pg.click('.tab[href="#stories"]'); pg.wait_for_selector('.story-card')
        assert pg.locator('.story-card').count() == 6
        pg.click('[data-storycat=shaurya]'); assert pg.locator('.story-card').count() == 3
        pg.click('a[href="#story-pavankhind"]'); pg.wait_for_selector('.story-text')
        assert 'पावनखिंड' in pg.inner_text('.story-text')
        pg.click('.story-tools [data-sound=rain]'); pg.wait_for_function("window.syAudio.state().nature === 'rain'", timeout=15000)
        pg.click('[data-font="1"]'); assert pg.evaluate("getComputedStyle(document.querySelector('.story')).getPropertyValue('--fs').trim()") == '1.1'
        pg.click('#readBtn')                       # no Marathi voice in test browser -> friendly note
        assert pg.is_visible('#voiceNote')
        shot(pg, '06-story')
        pg.click('#player [data-action=stopAll]')

        # 8. pillar links and favourites on home
        pg.click('.tab[href="#home"]'); assert 'मंदिरातील घंटानाद' in pg.inner_text('.chips')
        pg.click('a.pillar[data-cat=sanskar]'); pg.wait_for_selector('.story-card'); assert pg.locator('.story-card').count() == 3
        pg.click('.tab[href="#home"]'); pg.click('[data-action=soonVoice]'); assert pg.is_visible('#toast')

        # 9. languages
        pg.click('.tab[href="#settings"]'); pg.click('[data-lang=hi]')
        assert 'सेटिंग्स' in pg.inner_text('main') and pg.evaluate('document.documentElement.lang') == 'hi'
        pg.click('[data-lang=en]'); assert 'Settings' in pg.inner_text('main')
        pg.click('.tab[href="#stories"]'); pg.click('a[href="#story-chandoba"]'); pg.wait_for_selector('.story-text'); assert 'currently in Marathi' in pg.inner_text('main')
        pg.click('.tab[href="#settings"]'); pg.click('[data-lang=mr]')

        # 10. offline: service worker caches everything, then app works with network off
        pg.wait_for_function("navigator.serviceWorker && navigator.serviceWorker.controller", timeout=20000)
        pg.wait_for_function("caches.open('shayanam-v0.2.1').then(c => c.keys()).then(k => k.length >= 25)", timeout=20000)
        pg.reload(); pg.wait_for_selector('#offlineMsg')
        pg.wait_for_function("document.querySelector('#offlineMsg').textContent.includes('इंटरनेटशिवायही')", timeout=10000)
        shot(pg, '07-settings')
        ctx.set_offline(True)
        pg.goto(base + '#stories'); pg.wait_for_selector('.story-card')
        pg.goto(base + '#sounds'); pg.wait_for_selector('.tiles')
        pg.click('.tile-main[data-sound=deep]')
        pg.wait_for_function("window.syAudio.state().nada === null && window.syAudio.state().nature === 'deep' && !!window.syAudio.channels.nature.src", timeout=15000)
        ctx.set_offline(False)

        # 11. desktop layout
        d = br.new_page(viewport={'width': 1280, 'height': 800})
        d.goto(base); d.wait_for_selector('.pillars'); shot(d, '08-desktop')

        # 12. no horizontal overflow on a small phone
        s = br.new_page(viewport={'width': 340, 'height': 700})
        for r in ['home', 'sounds', 'mantra-shanti', 'story-sinhagad', 'settings']:
            s.goto(base + '#' + r); s.wait_for_timeout(200)
            if s.locator('#onb').count(): s.click('[data-action=onbStart]')
            assert s.evaluate('document.documentElement.scrollWidth <= 340'), r
        br.close()
    httpd.shutdown()
    errors = [e for e in errors if 'favicon' not in e]
    print('page errors:', errors)
    print('outside requests:', external)
    assert not errors and not external
    print('ALL SHAYANAM CHECKS PASSED')


if __name__ == '__main__':
    main()
