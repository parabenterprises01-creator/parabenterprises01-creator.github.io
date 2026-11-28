/* Shayanam moon: today's tithi, paksha and nakshatra, computed on the phone (offline).
 * Sun and Moon positions use Paul Schlyter's method with the main lunar perturbations
 * (accuracy about 1-2 arc-minutes, i.e. tithi changes within a few minutes of a panchang).
 * Nakshatra uses the Lahiri ayanamsa. The day's tithi follows the panchang rule:
 * the tithi running at sunrise (sunrise approximated for Maharashtra).
 */
'use strict';

(function (root) {
  const RAD = Math.PI / 180;
  const norm = (x) => ((x % 360) + 360) % 360;
  const sind = (x) => Math.sin(x * RAD);
  const cosd = (x) => Math.cos(x * RAD);

  // days since 2000 Jan 0.0 UT
  const dayNumber = (date) => date.getTime() / 86400000 + 2440587.5 - 2451543.5;

  function kepler(M, e) {
    let E = M + (e / RAD) * sind(M) * (1 + e * cosd(M));
    for (let i = 0; i < 6; i++) E = E - (E - (e / RAD) * sind(E) - M) / (1 - e * cosd(E));
    return E;
  }

  function sunLongitude(d) {
    const w = 282.9404 + 4.70935e-5 * d;
    const e = 0.016709 - 1.151e-9 * d;
    const M = norm(356.0470 + 0.9856002585 * d);
    const E = kepler(M, e);
    const xv = cosd(E) - e;
    const yv = Math.sqrt(1 - e * e) * sind(E);
    return { lon: norm(Math.atan2(yv, xv) / RAD + w), M, L: norm(M + w) };
  }

  function moonLongitude(d, sun) {
    const N = norm(125.1228 - 0.0529538083 * d);
    const i = 5.1454;
    const w = norm(318.0634 + 0.1643573223 * d);
    const e = 0.054900;
    const M = norm(115.3654 + 13.0649929509 * d);
    const E = kepler(M, e);
    const xv = cosd(E) - e;
    const yv = Math.sqrt(1 - e * e) * sind(E);
    const v = Math.atan2(yv, xv) / RAD;
    const xh = cosd(N) * cosd(v + w) - sind(N) * sind(v + w) * cosd(i);
    const yh = sind(N) * cosd(v + w) + cosd(N) * sind(v + w) * cosd(i);
    let lon = Math.atan2(yh, xh) / RAD;
    // main perturbations
    const Ms = sun.M, Mm = M;
    const Lm = norm(M + w + N);
    const D = Lm - sun.L, F = Lm - N;
    lon += -1.274 * sind(Mm - 2 * D) + 0.658 * sind(2 * D) - 0.186 * sind(Ms)
      - 0.059 * sind(2 * Mm - 2 * D) - 0.057 * sind(Mm - 2 * D + Ms) + 0.053 * sind(Mm + 2 * D)
      + 0.046 * sind(2 * D - Ms) + 0.041 * sind(Mm - Ms) - 0.035 * sind(D)
      - 0.031 * sind(Mm + Ms) - 0.015 * sind(2 * F - 2 * D) + 0.011 * sind(Mm - 4 * D);
    return norm(lon);
  }

  // Lahiri ayanamsa (degrees), good to a few arc-seconds for this century
  const ayanamsa = (d) => 23.8530 + 0.0139665 * (d / 365.25);

  function moonAt(date) {
    const d = dayNumber(date);
    const sun = sunLongitude(d);
    const moon = moonLongitude(d, sun);
    const elong = norm(moon - sun.lon);                 // 0 = new moon, 180 = full moon
    const tithi = Math.floor(elong / 12) + 1;           // 1..30
    const nak = Math.floor(norm(moon - ayanamsa(d)) / (360 / 27));   // 0..26
    return {
      elong,
      illum: (1 - cosd(elong)) / 2,
      waxing: elong < 180,
      tithi,                                            // 1-15 shukla, 16-30 krishna (30 = amavasya)
      paksha: tithi <= 15 ? 'shukla' : 'krishna',
      tithiInPaksha: tithi <= 15 ? tithi : tithi - 15,  // 15 = purnima / amavasya
      nakshatra: nak,
    };
  }

  // Approximate sunrise for Maharashtra (Pune ~18.5°N), in IST, for the given calendar day.
  function sunriseIST(y, m, day) {
    const doy = Math.round((Date.UTC(y, m, day) - Date.UTC(y, 0, 0)) / 86400000);
    const minutes = 6 * 60 + 37 + 33 * Math.cos(2 * Math.PI * (doy + 10) / 365);   // ~06:04 Jun .. ~07:10 Jan
    return new Date(Date.UTC(y, m, day, 0, 0) + (minutes - 330) * 60000);           // IST = UTC+5:30
  }

  // Panchang of a day: tithi and nakshatra at that day's sunrise (India), moon picture now.
  function today(now = new Date()) {
    const ist = new Date(now.getTime() + 330 * 60000);
    let y = ist.getUTCFullYear(), m = ist.getUTCMonth(), day = ist.getUTCDate();
    let rise = sunriseIST(y, m, day);
    if (now < rise) {                                   // before sunrise: still the previous panchang day
      const prev = new Date(Date.UTC(y, m, day - 1));
      rise = sunriseIST(prev.getUTCFullYear(), prev.getUTCMonth(), prev.getUTCDate());
    }
    const atRise = moonAt(rise);
    const nowMoon = moonAt(now);
    return { ...atRise, nowTithi: nowMoon.tithi, nowNakshatra: nowMoon.nakshatra, elong: nowMoon.elong, illum: nowMoon.illum, waxing: nowMoon.waxing };
  }

  // ---------------------------------------------------------------- drawing
  const star = (cx, cy, r) => {
    let p = '';
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r;
      p += `${k ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
    }
    return p + 'Z';
  };

  // Lit part of the moon for a given elongation (0..360). Waxing is lit on the right.
  function litPath(cx, cy, r, elong) {
    const e = norm(elong);
    const waxing = e < 180;
    const phi = waxing ? e : 360 - e;                   // 0 new .. 180 full
    const k = Math.cos(phi * RAD);                      // 1 new .. -1 full
    const rx = Math.abs(k) * r;
    const top = `${cx} ${cy - r}`, bot = `${cx} ${cy + r}`;
    const outer = waxing ? 1 : 0;                       // sweep for the outer semicircle
    const inner = (k > 0) === waxing ? 0 : 1;           // crescent bulges toward lit side, gibbous away
    return `M${top} A${r} ${r} 0 0 ${outer} ${bot} A${rx.toFixed(2)} ${r} 0 0 ${inner} ${top}Z`;
  }

  /* opts: { elong, highlight (0-26 or -1), size, om (bool), id } */
  function emblemSVG(opts) {
    const { elong = 180, highlight = -1, om = true, id = 'm' } = opts;
    const C = 100, R = 44, RING = 84;
    let stars = '';
    for (let k = 0; k < 27; k++) {
      const a = -Math.PI / 2 + (k * 2 * Math.PI) / 27;          // Ashwini at the top, clockwise
      const x = C + RING * Math.cos(a), y = C + RING * Math.sin(a);
      const on = k === highlight;
      stars += `<path d="${star(x, y, on ? 6.2 : 3.9)}" fill="${on ? '#FFE7A8' : '#F3DEA6'}" opacity="${on ? 1 : 0.82}"${on ? ` filter="url(#${id}g)"` : ''}/>`;
    }
    const full = norm(elong) > 178 && norm(elong) < 182;
    const lit = full ? `<circle cx="${C}" cy="${C}" r="${R}" fill="url(#${id}l)"/>` : `<path d="${litPath(C, C, R, elong)}" fill="url(#${id}l)"/>`;
    return `<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" role="img">
  <defs>
    <radialGradient id="${id}l" cx="42%" cy="38%" r="70%"><stop offset="0" stop-color="#FFF6DE"/><stop offset=".55" stop-color="#F6D7A0"/><stop offset="1" stop-color="#D9A967"/></radialGradient>
    <radialGradient id="${id}h" cx="50%" cy="50%" r="50%"><stop offset=".55" stop-color="#F0C98B" stop-opacity=".35"/><stop offset="1" stop-color="#F0C98B" stop-opacity="0"/></radialGradient>
    <filter id="${id}g" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>
  <circle cx="${C}" cy="${C}" r="${R * 1.55}" fill="url(#${id}h)" opacity="${(0.25 + 0.75 * ((1 - Math.cos(norm(elong) * RAD)) / 2)).toFixed(2)}"/>
  <circle cx="${C}" cy="${C}" r="${R}" fill="#1B2659" stroke="#3A4A8A" stroke-width=".8"/>
  ${lit}
  ${om ? `<text x="${C}" y="${C + 12}" text-anchor="middle" font-size="34" fill="#A9763A" opacity=".55" font-family="Poppins, sans-serif">ॐ</text>` : ''}
  ${stars}
</svg>`;
  }

  const api = { moonAt, today, emblemSVG, litPath, sunriseIST };
  if (typeof module !== 'undefined') module.exports = api; else root.SyMoon = api;
})(typeof window !== 'undefined' ? window : globalThis);
