// Checks Shayanam's tithi/nakshatra maths against published Drik Panchang times (IST).
// Run: node --test tests/moon.test.js
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const M = require('../js/moon.js');

const ist = (s) => new Date(s + '+05:30');
function changeTime(fn, from, to) {
  let a = ist(from).getTime(), b = ist(to).getTime();
  const v0 = fn(new Date(a));
  while (b - a > 30000) { const m = (a + b) / 2; if (fn(new Date(m)) === v0) a = m; else b = m; }
  return b;
}
const near = (ms, ref, minutes = 8) => Math.abs(ms - ist(ref).getTime()) <= minutes * 60000;
const tithi = (d) => M.moonAt(d).tithi;
const nak = (d) => M.moonAt(d).nakshatra;

test('tithi changes match the panchang within 8 minutes', () => {
  const cases = [
    ['2026-12-03T18:00:00', '2026-12-04T03:00:00', '2026-12-03T23:03:00'], // Utpanna Ekadashi begins
    ['2026-12-04T18:00:00', '2026-12-05T03:00:00', '2026-12-04T23:44:00'], // ... ends
    ['2026-12-19T18:00:00', '2026-12-20T02:00:00', '2026-12-19T22:09:00'], // Mokshada Ekadashi begins
    ['2026-12-20T15:00:00', '2026-12-21T00:00:00', '2026-12-20T20:14:00'], // ... ends
    ['2026-11-20T03:00:00', '2026-11-20T11:00:00', '2026-11-20T07:15:00'], // Kartika Shukla Ekadashi
    ['2026-08-27T05:00:00', '2026-08-27T13:00:00', '2026-08-27T09:08:00'], // Shravana Purnima begins
    ['2026-11-29T20:00:00', '2026-11-30T06:00:00', '2026-11-30T01:46:00'], // Shashthi -> Saptami
  ];
  for (const [a, b, ref] of cases) assert.ok(near(changeTime(tithi, a, b), ref), ref);
});

test('nakshatra changes match the panchang', () => {
  assert.ok(near(changeTime(nak, '2026-11-29T06:00:00', '2026-11-29T16:00:00'), '2026-11-29T10:59:00')); // Pushya -> Ashlesha
  assert.ok(near(changeTime(nak, '2026-11-28T08:00:00', '2026-11-28T18:00:00'), '2026-11-28T12:50:00')); // Punarvasu -> Pushya
});

test('day panchang uses the tithi at sunrise', () => {
  const d = M.today(ist('2026-11-29T21:00:00'));
  assert.equal(d.paksha, 'krishna');
  assert.equal(d.tithiInPaksha, 6);          // Shashthi
  assert.equal(d.nakshatra, 7);              // Pushya (index from Ashwini = 0)
  const e = M.today(ist('2026-12-20T09:00:00'));
  assert.equal(e.tithi, 11);                 // Mokshada Ekadashi at sunrise
});

test('moon drawing: new, half and full', () => {
  assert.ok(M.emblemSVG({ elong: 180 }).includes('<circle cx="100" cy="100" r="44" fill="url(#ml)"'));
  assert.match(M.litPath(100, 100, 44, 90), /^M100 56 A44 44 0 0 1 100 144/);   // first quarter: lit on the right
  assert.match(M.litPath(100, 100, 44, 270), /^M100 56 A44 44 0 0 0 100 144/);  // last quarter: lit on the left
});
