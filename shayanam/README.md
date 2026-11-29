# शयनम् · Shayanam

**तुमची स्वप्ने, आमची साथ** — Indian sleep & calm companion: mantras, soft drones,
nature sounds and bedtime stories, in Marathi, Hindi and English.

This is **Phase A**: an installable web app (PWA) that works fully offline.
Founder: Mayuresh Parab · Parab Enterprises.

## What works
| Area | Details |
|---|---|
| Living moon | Tonight's moon phase, tithi, paksha and nakshatra (ring of 27 with today's star lit); computed offline, checked against Drik Panchang to within minutes |
| Home | Greeting, one-tap "आता झोपायचे आहे" (Om 432 + rain, 30-min timer), favourites, five pillars |
| Sounds (नाद) | 3 drones/bells + 5 nature sounds, all original; mix one drone + one nature sound; separate volumes |
| Mantras | 5 mantras (public-domain texts) with source and meaning in 3 languages; japa counter with progress ring; optional drone |
| Stories (कथा) | 6 original bedtime stories (3 valour, 3 values) in Marathi; background sound; text size; read-aloud with the phone's Marathi voice where available |
| Sleep timer | 10–60 min; sound fades out over the last 45 s and stops |
| Offline | Service worker saves the whole app (~5 MB) on first visit |
| Lock screen | Media Session controls; on Android audio continues with the screen off |
| Privacy | No accounts, no analytics, no outside requests; settings stay on the phone |

## Project layout
```
index.html              app shell
css/app.css             Midnight Blue & Gold theme
js/i18n.js              screen text (mr / hi / en)
js/content.js           sounds, mantras, stories
js/audio.js             gapless Web Audio engine, mixer, sleep timer
js/app.js               screens, navigation, on-device state
js/moon.js              tithi / nakshatra maths and moon drawing
sw.js                   offline cache
manifest.webmanifest    install details, icons
audio/*.mp4             60-second seamless loops, AAC (generated)
fonts/                  Poppins subset (SIL OFL) for Devanagari
tools/gen_audio.py      re-creates every sound from scratch
tools/gen_moon_icons.py builds the full-moon icons and logo card
tools/gen_icons.py      (earlier) icons from the founder's crescent logo
tests/test_app.py       end-to-end browser tests (Playwright)
```

## Commands
```bash
python3 tools/gen_audio.py              # rebuild sounds (numpy, scipy, ffmpeg)
python3 tools/gen_icons.py "logo 1.png" # rebuild icons
python3 -m http.server 8000             # preview at http://localhost:8000
python3 tests/test_app.py               # run all browser tests
node --test tests/moon.test.js          # tithi / nakshatra maths vs panchang
```

## Before public launch
- Have the three historical stories reviewed by a historian.
- Replace sample sounds with professional recordings where wanted (same file names).
- Record narration for stories (device read-aloud is a stop-gap).
- Add the official `OFL.txt` to `fonts/` (see `fonts/FONT-LICENSE.md`).
- Trademark search for "शयनम् / Shayanam".
- Keep wording to relaxation and calm; no medical or healing claims.

## Next phases
- **B**: accounts, Premium via Razorpay, Play Store listing (Trusted Web Activity).
- **C**: "प्रियजनांचा आवाज" — parents record lullabies on their own phone (real voice, with consent); AI voice only later, with documented consent.
- **D**: Flutter native app once users grow.
