/* Shayanam app: screens, navigation and local (on-device) state. No accounts, no tracking. */
'use strict';

(function () {
  const VERSION = '0.4.0';
  const C = window.SY_CONTENT;
  const I18N = window.SY_I18N;
  const LANGS = { mr: 'मराठी', hi: 'हिंदी', en: 'English' };
  const $ = (sel, root = document) => root.querySelector(sel);
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

  // ---------------------------------------------------------------- state (this device only)
  const KEY = 'shayanam.v1';
  const defaults = { lang: 'mr', onboarded: false, favs: [], last: null, vol: { nada: 0.8, nature: 0.6 }, font: 1, japa: {}, storyCat: 'all', sleepMix: 'both', voicePin: null };
  let S = { ...defaults };
  try { S = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* storage unavailable */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } };

  const t = (k, vars) => {
    let s = (I18N[S.lang] && I18N[S.lang][k]) ?? I18N.en[k] ?? k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.replace('{' + a + '}', b);
    return s;
  };
  const L = (obj) => (obj && (obj[S.lang] || obj.mr || obj.en)) || '';
  const soundById = (id) => C.sounds.find((s) => s.id === id);
  const mantraById = (id) => C.mantras.find((m) => m.id === id);
  const storyById = (id) => C.stories.find((s) => s.id === id);

  // ---------------------------------------------------------------- audio
  const audio = new window.SyAudio();
  window.syAudio = audio;             // handy for testing
  audio.titleFor = (id) => L((soundById(id) || {}).name) || id;
  audio.setVolume('nada', S.vol.nada);
  audio.setVolume('nature', S.vol.nature);
  audio.onTimerEnd = () => { stopReading(); stopVoice(); };
  audio.on(() => { renderPlayer(); syncActive(); });

  function playSound(sound) {
    const ch = sound.kind === 'nature' ? 'nature' : 'nada';
    return audio.play(ch, sound).then(() => {
      S.last = { ...(S.last || {}), [ch]: sound.id };
      save();
    }).catch(() => toast(t('audio.error')));
  }
  function toggleSound(sound) {
    const ch = sound.kind === 'nature' ? 'nature' : 'nada';
    if (audio.channels[ch].id === sound.id) { audio.stop(ch); return; }
    playSound(sound);
  }

  // ---------------------------------------------------------------- icons (inline, decorative)
  const IC = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    sound: '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>',
    mantra: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',
    book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 21V5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
    play: '<path d="M8 5l11 7-11 7z" fill="currentColor"/>',
    pause: '<path d="M8 5v14M16 5v14"/>',
    stop: '<rect x="6" y="6" width="12" height="12" rx="2"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
    heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0"/>',
    rain: '<path d="M7 15a4 4 0 0 1 .5-8A6 6 0 0 1 19 9a3 3 0 0 1-1 6zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
    wave: '<path d="M2 12c3 0 3-3 6-3s3 3 6 3 3-3 6-3M2 17c3 0 3-3 6-3s3 3 6 3 3-3 6-3"/>',
    wind: '<path d="M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8"/>',
    dot: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2" fill="currentColor"/>',
    om: '<text x="12" y="17" text-anchor="middle" font-size="15" fill="currentColor" stroke="none" font-family="Poppins, sans-serif">ॐ</text>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
    voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    leaf: '<path d="M5 19c0-9 6-14 15-14 0 9-5 15-14 15zM5 19l8-8"/>',
  };
  const icon = (name, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${IC[name] || ''}</svg>`;

  // ---------------------------------------------------------------- routing
  const route = () => location.hash.slice(1) || 'home';
  const TABS = [['home', 'nav.home', 'home'], ['sounds', 'nav.sounds', 'sound'], ['mantras', 'nav.mantras', 'mantra'], ['stories', 'nav.stories', 'book'], ['settings', 'nav.settings', 'gear']];
  const tabOf = (r) => (r.startsWith('mantra') ? 'mantras' : r.startsWith('story') ? 'stories' : TABS.some((x) => x[0] === r) ? r : 'home');

  function render() {
    document.documentElement.lang = S.lang;
    document.title = t('app.name') + ' · Shayanam';
    const r = route();
    const view = $('#view');
    if (r !== currentRoute) { stopReading(); stopVoice(); if (currentRoute === 'voices') leaveVoices(); }
    currentRoute = r;
    let html;
    if (r === 'home') html = vHome();
    else if (r === 'sounds') html = vSounds();
    else if (r === 'mantras') html = vMantras();
    else if (r.startsWith('mantra-') && mantraById(r.slice(7))) html = vMantra(mantraById(r.slice(7)));
    else if (r === 'stories') html = vStories();
    else if (r.startsWith('story-') && storyById(r.slice(6))) html = vStory(storyById(r.slice(6)));
    else if (r === 'settings') html = vSettings();
    else if (r === 'voices') html = vVoices();
    else html = vHome();
    view.innerHTML = html;
    $('#nav').innerHTML = TABS.map(([h, k, ic]) => `<a href="#${h}" class="tab"${tabOf(r) === h ? ' aria-current="page"' : ''}>${icon(ic)}<span>${esc(t(k))}</span></a>`).join('');
    renderPlayer();
    syncActive();
    if (r === 'settings') checkOffline();
    paintVoices();
    if (r === 'voices' || r.startsWith('story-')) refreshVoices().then(paintVoices);
  }
  let currentRoute = '';

  // ---------------------------------------------------------------- views
  function greeting() {
    const h = new Date().getHours();
    return t(h < 5 ? 'greet.night' : h < 12 ? 'greet.morning' : h < 17 ? 'greet.afternoon' : h < 20 ? 'greet.evening' : 'greet.night');
  }

  const favBtn = (id) => {
    const on = S.favs.includes(id);
    return `<button class="fav" data-fav="${esc(id)}" aria-pressed="${on}" aria-label="${esc(t(on ? 'fav.remove' : 'fav.add'))}">${icon('heart')}</button>`;
  };

  function itemLink(id) {
    const s = soundById(id); if (s) return { label: L(s.name), sub: L(s.note), act: `data-sound="${esc(id)}"`, ic: s.icon };
    const m = mantraById(id); if (m) return { label: L(m.title), sub: L(m.source), href: `#mantra-${id}`, ic: 'om' };
    const st = storyById(id); if (st) return { label: L(st.title), sub: L(st.summary), href: `#story-${id}`, ic: st.cat === 'shaurya' ? 'shield' : 'star' };
    return null;
  }

  function vHome() {
    const pillars = [
      ['personal', 'voice', '#voices'], ['shaurya', 'shield', '#stories', false, 'shaurya'], ['spiritual', 'om', '#mantras'],
      ['nature', 'leaf', '#sounds'], ['sanskar', 'star', '#stories', false, 'sanskar'],
    ];
    const last = S.last && (S.last.nada || S.last.nature);
    const favs = S.favs.map(itemLink).filter(Boolean);
    return `
    <header class="hero">
      ${moonBlock()}
      <p class="greet">${esc(greeting())}</p>
      <h1 class="wordmark">${esc(t('app.name'))}</h1>
      <p class="tagline">${esc(t('app.tagline'))}</p>
    </header>
    <button class="sleep-now" data-action="sleepNow">
      <span class="moon-orb" aria-hidden="true"></span>
      <span class="sleep-text"><strong>${esc(t('home.sleepNow'))}</strong><small>${esc(t('home.sleepNowSub', { what: sleepWhat() }))}</small></span>
      ${icon('play', 'go')}
    </button>
    <div class="sleep-mix"><span class="muted small">${esc(t('sleep.choose'))}</span>
      <div class="seg" role="group" aria-label="${esc(t('sleep.choose'))}">${['om', 'rain', 'both'].map((k) => `<button data-sleepmix="${k}" aria-pressed="${S.sleepMix === k}">${esc(t('sleep.' + k))}</button>`).join('')}</div></div>
    ${last ? `<button class="row-btn" data-action="continue">${icon('moon')}<span><strong>${esc(t('home.continue'))}</strong><small>${esc([S.last.nada, S.last.nature].filter(Boolean).map((id) => L(soundById(id).name)).join(' + '))}</small></span></button>` : ''}
    <section>
      <h2 class="sec">${esc(t('fav.title'))}</h2>
      ${favs.length ? `<div class="chips">${favs.map((f) => f.href ? `<a class="chip" href="${f.href}">${icon(f.ic)}${esc(f.label)}</a>` : `<button class="chip" ${f.act}>${icon(f.ic)}${esc(f.label)}</button>`).join('')}</div>`
        : `<p class="muted small">${esc(t('fav.none'))}</p>`}
    </section>
    <section>
      <h2 class="sec">${esc(t('home.pillars'))}</h2>
      <div class="pillars">
        ${pillars.map(([k, ic, href, soon, cat]) => `
        <${href ? `a href="${href}"${cat ? ` data-cat="${cat}"` : ''}` : 'button data-action="soonVoice"'} class="pillar${soon ? ' is-soon' : ''}">
          <span class="p-ic">${icon(ic)}</span>
          <span class="p-txt"><strong>${esc(t('pillar.' + k))}</strong><small>${esc(t('pillar.' + k + '.d'))}</small></span>
          ${soon ? `<span class="badge">${esc(t('soon'))}</span>` : ''}
        </${href ? 'a' : 'button'}>`).join('')}
      </div>
    </section>`;
  }

  // "Sleep now" plays Om drone, rain, or both (founder's request)
  function sleepWhat() {
    return S.sleepMix === 'om' ? t('sleep.om') : S.sleepMix === 'rain' ? t('sleep.rain') : `${t('sleep.om')} + ${t('sleep.rain')}`;
  }

  // ---------------------------------------------------------------- living moon (tithi + nakshatra)
  function panchang() {
    const m = window.SyMoon.today();
    const TN = I18N.tithiNames[S.lang] || I18N.tithiNames.en, NN = I18N.nakNames[S.lang] || I18N.nakNames.en;
    const tName = (ti) => (ti === 30 ? TN[15] : TN[(ti <= 15 ? ti : ti - 15) - 1]);
    return {
      m, tithi: tName(m.tithi), now: m.nowTithi !== m.tithi ? tName(m.nowTithi) : '',
      paksha: t(m.paksha === 'shukla' ? 'moon.shukla' : 'moon.krishna'), nak: NN[m.nakshatra],
    };
  }
  function moonBlock() {
    let p;
    try { p = panchang(); } catch (e) { return ''; }
    return `<figure class="moon-today" title="${esc(t('moon.note'))}">
      <div class="moon-art" aria-hidden="true">${window.SyMoon.emblemSVG({ elong: p.m.elong, highlight: p.m.nakshatra, id: 'hm' })}</div>
      <figcaption><span class="mt-label">${esc(t('moon.today'))}</span>
        <strong>${esc(p.paksha)} · ${esc(p.tithi)}</strong>
        <span>${esc(t('moon.nak', { n: p.nak }))}${p.now ? ' · ' + esc(t('moon.now', { t: p.now })) : ''}</span></figcaption>
    </figure>`;
  }
  // keep the moon current while the app stays open (tithi/nakshatra change during the day)
  setInterval(() => { if (route() === 'home') { const f = $('.moon-today'); if (f) f.outerHTML = moonBlock(); } }, 10 * 60 * 1000);

  function soundTile(s) {
    return `<div class="tile" data-tile="${esc(s.id)}">
      <button class="tile-main" data-sound="${esc(s.id)}" aria-pressed="false">
        <span class="t-ic">${icon(s.icon)}</span>
        <span class="t-txt"><strong>${esc(L(s.name))}</strong><small>${esc(L(s.note))}</small></span>
      </button>${favBtn(s.id)}</div>`;
  }

  function vSounds() {
    const vol = (ch) => `<label class="vol"><span>${esc(t('player.volume'))}</span><input type="range" min="0" max="100" value="${Math.round(S.vol[ch] * 100)}" data-vol="${ch}" aria-label="${esc(t('player.volume'))}"></label>`;
    return `
    <h1 class="title">${esc(t('sounds.title'))}</h1>
    <p class="muted small">${esc(t('sounds.mixHint'))}</p>
    <section><div class="sec-row"><h2 class="sec">${esc(t('sounds.nada'))}</h2>${vol('nada')}</div>
      <div class="tiles">${C.sounds.filter((s) => s.kind === 'nada').map(soundTile).join('')}</div></section>
    <section><div class="sec-row"><h2 class="sec">${esc(t('sounds.nature'))}</h2>${vol('nature')}</div>
      <div class="tiles">${C.sounds.filter((s) => s.kind === 'nature').map(soundTile).join('')}</div></section>`;
  }

  function vMantras() {
    return `<h1 class="title">${esc(t('mantras.title'))}</h1>
    <div class="list">${C.mantras.map((m) => `
      <a class="card mantra-card" href="#mantra-${esc(m.id)}">
        <span class="m-glyph" lang="sa">${esc(m.text.split('\n')[0].slice(0, 22))}${m.text.length > 22 ? '…' : ''}</span>
        <span class="c-txt"><strong>${esc(L(m.title))}</strong><small>${esc(L(m.source))} · ${m.count} ${esc(t('mantra.count'))}</small></span>
      </a>`).join('')}</div>`;
  }

  function japaRing(count, target) {
    const r = 64, c = 2 * Math.PI * r, p = Math.min(1, count / target);
    return `<svg viewBox="0 0 160 160" class="ring" aria-hidden="true">
      <circle cx="80" cy="80" r="${r}" class="ring-bg"/>
      <circle cx="80" cy="80" r="${r}" class="ring-fg" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - p)).toFixed(1)}"/></svg>`;
  }

  function vMantra(m) {
    const count = S.japa[m.id] || 0;
    const done = count >= m.count;
    const snd = soundById(m.sound);
    return `<p><a href="#mantras" class="back">← ${esc(t('mantras.title'))}</a></p>
    <article class="mantra">
      <div class="m-head"><h1 class="title">${esc(L(m.title))}</h1>${favBtn(m.id)}</div>
      <p class="m-text" lang="sa">${esc(m.text).replace(/\n/g, '<br>')}</p>
      <p class="muted small">${esc(t('mantra.source'))}: ${esc(L(m.source))}</p>
      <div class="card m-meaning"><h2 class="sec">${esc(t('mantra.meaning'))}</h2><p>${esc(L(m.meaning))}</p></div>
      <div class="japa">
        <button class="japa-btn" data-japa="${esc(m.id)}" aria-label="${esc(t('mantra.tap'))}">
          ${japaRing(count, m.count)}<span class="j-count"><strong id="jc">${count}</strong><small>/ ${m.count}</small></span>
        </button>
        <p class="muted small" id="jmsg">${esc(done ? t('mantra.done') : t('mantra.tap'))}</p>
        <div class="row">
          <button class="btn ghost" data-japa-reset="${esc(m.id)}">${esc(t('mantra.reset'))}</button>
          <button class="btn" data-sound="${esc(snd.id)}" aria-pressed="false">${icon('sound')}${esc(t('mantra.withSound'))}: ${esc(L(snd.name))}</button>
        </div>
      </div>
    </article>`;
  }

  function vStories() {
    const cats = ['all', 'shaurya', 'sanskar', 'panchatantra', 'isapniti'];
    const list = C.stories.filter((s) => S.storyCat === 'all' || s.cat === S.storyCat);
    return `<h1 class="title">${esc(t('stories.title'))}</h1>
    <div class="seg" role="group">${cats.map((c) => `<button data-storycat="${c}" aria-pressed="${S.storyCat === c}">${esc(t('stories.' + c))}</button>`).join('')}</div>
    <div class="list">${list.map((s) => `
      <a class="card story-card" href="#story-${esc(s.id)}">
        <span class="s-ic">${icon(s.cat === 'shaurya' ? 'shield' : 'star')}</span>
        <span class="c-txt"><strong>${esc(L(s.title))}</strong><small>${esc(L(s.summary))}</small>
        <em>${esc(t('stories.' + s.cat))} · ${esc(t('stories.minutes', { n: s.minutes }))}</em></span>
      </a>`).join('')}</div>`;
  }

  function vStory(s) {
    const bg = soundById(s.sound);
    const paras = s.text.split(/\n\s*\n/).map((p) => `<p>${esc(p.trim())}</p>`).join('');
    return `<p><a href="#stories" class="back">${esc(t('stories.back'))}</a></p>
    <article class="story" style="--fs:${S.font}">
      <div class="m-head"><h1 class="title">${esc(L(s.title))}</h1>${favBtn(s.id)}</div>
      <p class="muted small">${esc(L(s.summary))} · ${esc(t('stories.minutes', { n: s.minutes }))}</p>
      ${S.lang !== 'mr' ? `<p class="note small">${esc(t('stories.textLang'))}</p>` : ''}
      <div class="story-tools">
        <button class="btn" data-read="${esc(s.id)}" id="readBtn">${icon('voice')}<span>${esc(t('stories.read'))}</span></button>
        <button class="btn ghost" data-sound="${esc(bg.id)}" aria-pressed="false">${icon(bg.icon)}${esc(t('stories.bg'))}: ${esc(L(bg.name))}</button>
        <span class="font-ctl" role="group" aria-label="${esc(t('stories.font'))}">
          <button class="btn ghost sm" data-font="-1" aria-label="A-">A−</button><button class="btn ghost sm" data-font="1" aria-label="A+">A+</button></span>
      </div>
      <div class="voice-row" id="storyVoices" data-story="${esc(s.id)}"></div>
      <p class="note small" id="voiceNote" hidden>${esc(t('stories.noVoice'))}</p>
      <div class="story-text" lang="mr">${paras}</div>
    </article>`;
  }

  function vSettings() {
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    return `<h1 class="title">${esc(t('settings.title'))}</h1>
    <section class="card"><h2 class="sec">${esc(t('settings.lang'))}</h2>
      <div class="seg" role="group">${Object.entries(LANGS).map(([k, v]) => `<button data-lang="${k}" lang="${k}" aria-pressed="${S.lang === k}">${v}</button>`).join('')}</div></section>
    <section class="card"><h2 class="sec">${esc(t('settings.install'))}</h2>
      ${standalone ? `<p>${esc(t('settings.installed'))}</p>` : `
      <button class="btn" data-action="install" id="installBtn" ${deferredInstall ? '' : 'hidden'}>${esc(t('settings.installBtn'))}</button>
      <p class="small">${esc(t('settings.android'))}</p><p class="small">${esc(t('settings.ios'))}</p>`}</section>
    <section class="card"><h2 class="sec">${esc(t('settings.offline'))}</h2><p class="small" id="offlineMsg">${esc(t('settings.offlineWait'))}</p></section>
    <section class="card"><h2 class="sec">${esc(t('settings.privacy'))}</h2><p class="small">${esc(t('settings.privacyText'))}</p><p class="small"><a href="privacy.html">${esc(t('settings.privacyLink'))}</a></p></section>
    <section class="card"><h2 class="sec">${esc(t('settings.health'))}</h2><p class="small">${esc(t('settings.healthText'))}</p></section>
    <section class="card about"><img src="img/logo-card.jpg" alt="${esc(t('app.name'))}" width="120" height="129">
      <div><h2 class="sec">${esc(t('settings.about'))}</h2><p class="small">${esc(t('settings.version', { v: VERSION }))}</p><p class="small muted">${esc(t('settings.credits'))}</p></div></section>`;
  }

  // ---------------------------------------------------------------- player bar
  function fmt(sec) { const m = Math.floor(sec / 60), s = sec % 60; return `${m}:${String(s).padStart(2, '0')}`; }

  function renderPlayer() {
    const st = audio.state();
    const bar = $('#player');
    if (!st.playing) { bar.hidden = true; document.body.classList.remove('has-player'); return; }
    bar.hidden = false; document.body.classList.add('has-player');
    const names = [st.nada, st.nature].filter(Boolean).map((id) => L(soundById(id).name)).join(' + ');
    const opts = [0, 10, 20, 30, 45, 60];
    bar.innerHTML = `
      <div class="p-now"><small>${esc(t('player.nowPlaying'))}</small><strong>${esc(names)}</strong></div>
      <div class="p-ctl">
        <button class="pbtn" data-action="${st.paused ? 'resume' : 'pause'}" aria-label="${esc(t(st.paused ? 'player.play' : 'player.pause'))}">${icon(st.paused ? 'play' : 'pause')}</button>
        <button class="pbtn" data-action="stopAll" aria-label="${esc(t('player.stop'))}">${icon('stop')}</button>
      </div>
      <div class="p-timer"><span class="tlabel">${icon('timer')}${st.timerLeft ? esc(t('timer.left', { t: fmt(st.timerLeft) })) : esc(t('timer.title'))}</span>
        <div class="tchips" role="group" aria-label="${esc(t('timer.title'))}">${opts.map((m) => `<button data-timer="${m}" aria-pressed="${st.timerMinutes === m || (!st.timerMinutes && m === 0)}">${esc(m ? t('timer.min', { n: m }) : t('timer.off'))}</button>`).join('')}</div>
      </div>`;
  }

  function syncActive() {
    const st = audio.state();
    document.querySelectorAll('[data-sound]').forEach((b) => {
      const on = b.dataset.sound === st.nada || b.dataset.sound === st.nature;
      b.setAttribute('aria-pressed', String(on));
      const tile = b.closest('.tile'); if (tile) tile.classList.toggle('on', on);
    });
  }

  // ---------------------------------------------------------------- read aloud (device voice)
  let reading = false;
  function pickVoice() {
    if (!('speechSynthesis' in window)) return null;
    const vs = speechSynthesis.getVoices();
    return vs.find((v) => /^mr/i.test(v.lang)) || null;
  }
  function startReading(story) {
    const voice = pickVoice();
    if (!voice) { const n = $('#voiceNote'); if (n) n.hidden = false; return; }
    stopReading();
    reading = true;
    const paras = story.text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
    let i = 0;
    const next = () => {
      if (!reading || i >= paras.length) { stopReading(); return; }
      const u = new SpeechSynthesisUtterance(paras[i++]);
      u.voice = voice; u.lang = voice.lang; u.rate = 0.82; u.pitch = 0.95; u.volume = 1;
      u.onend = () => setTimeout(next, 900);   // calm pause between paragraphs
      u.onerror = () => stopReading();
      speechSynthesis.speak(u);
    };
    next();
    updateReadBtn();
  }
  function stopReading() {
    reading = false;
    try { if ('speechSynthesis' in window) speechSynthesis.cancel(); } catch (e) { /* ignore */ }
    updateReadBtn();
  }
  function updateReadBtn() {
    const b = $('#readBtn'); if (!b) return;
    b.querySelector('span').textContent = t(reading ? 'stories.stopRead' : 'stories.read');
    b.setAttribute('aria-pressed', String(reading));
  }

  // ---------------------------------------------------------------- voices of loved ones (on this phone only)
  const V = window.SyVoices;
  const WHO = ['aai', 'baba', 'aaji', 'ajoba', 'other'];
  const voicePlayer = document.createElement('audio');
  voicePlayer.preload = 'auto';
  let voiceList = [];               // list rows only; the audio itself is read when played
  let voiceStoreOk = true;
  let vUnlocked = false;            // parents' area open (this visit to the page only)
  let vMode = '';                   // '', 'forgot', 'changePin'
  let vDel = null;                  // recording waiting for "yes, delete"
  let rec = null;                   // recording in progress
  let pending = null;               // a take waiting to be saved or redone
  let vDraft = { who: 'aai', name: '', target: 'lullaby' };
  let playingId = null, playUrl = null;
  const mkUrl = (b) => (window.URL && URL.createObjectURL ? URL.createObjectURL(b) : '');
  const dropUrl = (u) => { try { if (u && URL.revokeObjectURL) URL.revokeObjectURL(u); } catch (e) { /* ignore */ } };
  const toBuf = (b) => (b.arrayBuffer ? b.arrayBuffer() : new Promise((resolve, reject) => {
    const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.onerror = () => reject(fr.error); fr.readAsArrayBuffer(b);
  }));

  function refreshVoices() {
    if (!V) { voiceStoreOk = false; return Promise.resolve(); }
    return V.list().then((l) => { voiceList = l; voiceStoreOk = true; }).catch(() => { voiceList = []; voiceStoreOk = false; });
  }
  const whoName = (r) => (r.who === 'other' ? r.name : t('voice.who.' + r.who));
  const listenLabel = (r) => t('voice.listen.' + r.who, { name: r.name || '' });
  function targetName(r) {
    if (r.target === 'lullaby') return t('voice.lullaby');
    const s = storyById(r.target);
    return s ? L(s.title) : t('voice.otherItem');
  }
  const durTxt = (r) => (r.dur > 0 ? ' · ' + fmt(r.dur) : '');

  function playBtn(r, label) {
    const on = playingId === r.id;
    return `<button class="btn ghost" data-vplay="${esc(r.id)}" data-label="${esc(label)}" aria-pressed="${on}">${icon(on ? 'stop' : 'play')}<span>${esc(on ? t('voice.stopPlay') : label)}</span></button>`;
  }

  function vVoices() {
    return `<p><a href="#home" class="back">${esc(t('voice.back'))}</a></p>
    <h1 class="title">${esc(t('voice.title'))}</h1>
    <p class="muted">${esc(t('voice.intro'))}</p>
    <section><h2 class="sec">${esc(t('voice.listTitle'))}</h2><div id="vList" class="list"></div></section>
    <section class="card" id="vParents">${vParents()}</section>
    <section class="card"><ul class="small vnotes">
      <li>${esc(t('voice.note.consent'))}</li><li>${esc(t('voice.note.local'))}</li>
      <li>${esc(t('voice.note.uninstall'))}</li><li>${esc(t('voice.note.real'))}</li></ul></section>`;
  }

  function vListHtml() {
    if (!voiceStoreOk) return `<p class="note small">${esc(t('voice.noStore'))}</p>`;
    if (!voiceList.length) return `<p class="muted small">${esc(t('voice.none'))}</p>`;
    const order = [...voiceList].sort((a, b) => (a.target === 'lullaby' ? 0 : 1) - (b.target === 'lullaby' ? 0 : 1));
    return order.map((r) => `
      <div class="card vrow">
        <span class="s-ic">${icon('voice')}</span>
        <span class="c-txt"><strong>${esc(whoName(r))}</strong><small>${esc(targetName(r))}${esc(durTxt(r))}</small></span>
        <span class="vbtns">${playBtn(r, t('voice.play'))}
        ${vUnlocked ? (vDel === r.id
          ? `<span class="vdel-ask small">${esc(t('voice.delAsk'))}</span><button class="btn sm danger" data-vdelyes="${esc(r.id)}">${esc(t('voice.delYes'))}</button><button class="btn ghost sm" data-action="vDelNo">${esc(t('voice.cancel'))}</button>`
          : `<button class="btn ghost sm" data-vdel="${esc(r.id)}">${esc(t('voice.del'))}</button>`) : ''}</span>
      </div>`).join('');
  }

  const pinInput = (id, label, enter) => `<label class="pin-l"><span class="small">${esc(label)}</span>
    <input id="${id}" class="pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" autocomplete="off" data-enter="${enter}"></label>`;

  function vParents() {
    let h = `<h2 class="sec">${esc(t('voice.parents'))}</h2>`;
    if (!S.voicePin) {
      return h + `<p class="small">${esc(t('voice.setPinIntro'))}</p>
        <div class="pin-row">${pinInput('pin1', t('voice.pin'), 'vSetPin')}${pinInput('pin2', t('voice.pinAgain'), 'vSetPin')}</div>
        <button class="btn" data-action="vSetPin">${esc(t('voice.setPin'))}</button>`;
    }
    if (!vUnlocked) {
      if (vMode === 'forgot') {
        return h + `<p class="note small">${esc(t('voice.forgotText'))}</p>
          <div class="row-btns"><button class="btn danger" data-action="vForgotYes">${esc(t('voice.forgotYes'))}</button>
          <button class="btn ghost" data-action="vForgotNo">${esc(t('voice.cancel'))}</button></div>`;
      }
      return h + `<div class="pin-row">${pinInput('pin', t('voice.enterPin'), 'vUnlock')}</div>
        <div class="row-btns"><button class="btn" data-action="vUnlock">${esc(t('voice.unlock'))}</button>
        <button class="btn ghost sm" data-action="vForgot">${esc(t('voice.forgot'))}</button></div>`;
    }
    if (rec) {
      const s = storyById(rec.target);
      return h + `<p class="rec-live"><span class="rec-dot" aria-hidden="true"></span><strong>${esc(t('voice.recording'))}</strong> <span id="recTime">${fmt(Math.round((Date.now() - rec.started) / 1000))}</span></p>
        <p class="small muted">${esc(t('voice.recHint'))}</p>
        <button class="btn big" data-action="vStop">${icon('stop')}<span>${esc(t('voice.stopRec'))}</span></button>
        ${s ? `<h3 class="sec">${esc(L(s.title))}</h3><div class="story-text rec-text" lang="mr" style="--fs:${Math.max(1.2, S.font)}">${s.text.split(/\n\s*\n/).map((p) => `<p>${esc(p.trim())}</p>`).join('')}</div>` : ''}`;
    }
    if (pending) {
      return h + `<p><strong>${esc(pending.who === 'other' ? pending.name : t('voice.who.' + pending.who))}</strong> · ${esc(targetName(pending))}</p>
        <p class="small">${esc(t('voice.preview'))}</p>
        ${pending.url ? `<audio controls preload="auto" src="${esc(pending.url)}" class="vprev"></audio>` : ''}
        <div class="row-btns"><button class="btn" data-action="vSave">${esc(t('voice.save'))}</button>
        <button class="btn ghost" data-action="vDiscard">${esc(t('voice.discard'))}</button></div>`;
    }
    const opts = [['lullaby', t('voice.lullaby')], ['other', t('voice.otherItem')]];
    h += `<p class="small">${esc(t('voice.who'))}</p>
      <div class="seg" role="group" aria-label="${esc(t('voice.who'))}">${WHO.map((w) => `<button data-vwho="${w}" aria-pressed="${vDraft.who === w}">${esc(t('voice.who.' + w))}</button>`).join('')}</div>
      ${vDraft.who === 'other' ? `<label class="fld"><span class="small">${esc(t('voice.name'))}</span><input id="vName" class="txt" maxlength="30" value="${esc(vDraft.name)}" autocomplete="off"></label>` : ''}
      <label class="fld"><span class="small">${esc(t('voice.what'))}</span>
      <select id="vTarget" class="txt">${opts.map(([v, l]) => `<option value="${v}"${vDraft.target === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}
        <optgroup label="${esc(t('voice.storyGroup'))}">${C.stories.map((s) => `<option value="${esc(s.id)}"${vDraft.target === s.id ? ' selected' : ''}>${esc(L(s.title))}</option>`).join('')}</optgroup></select></label>
      <button class="btn big" data-action="vRec">${icon('voice')}<span>${esc(t('voice.record'))}</span></button>
      <p class="note small" id="micMsg" hidden>${esc(t('voice.noMic'))}</p>
      <label class="btn ghost file-btn">${esc(t('voice.orFile'))}<input type="file" id="vFile" accept="audio/*"></label>
      <hr class="sep">
      ${vMode === 'changePin'
        ? `<div class="pin-row">${pinInput('pin1', t('voice.newPin'), 'vSavePin')}${pinInput('pin2', t('voice.pinAgain'), 'vSavePin')}</div>
           <div class="row-btns"><button class="btn" data-action="vSavePin">${esc(t('voice.setPin'))}</button><button class="btn ghost" data-action="vPinNo">${esc(t('voice.cancel'))}</button></div>`
        : `<div class="row-btns"><button class="btn ghost sm" data-action="vChangePin">${esc(t('voice.changePin'))}</button><button class="btn ghost sm" data-action="vLock">${esc(t('voice.lock'))}</button></div>`}`;
    return h;
  }

  function storyVoicesHtml(id) {
    const mine = voiceList.filter((r) => r.target === id);
    return mine.map((r) => playBtn(r, listenLabel(r))).join('')
      + `<a href="#voices" class="small add-voice" data-vtarget="${esc(id)}">${esc(t('voice.addForStory'))}</a>`;
  }

  function paintVoices() {
    const l = $('#vList'); if (l) l.innerHTML = vListHtml();
    const sv = $('#storyVoices'); if (sv) sv.innerHTML = storyVoicesHtml(sv.dataset.story);
  }
  function syncVoiceBtns() {
    document.querySelectorAll('[data-vplay]').forEach((b) => {
      const on = b.dataset.vplay === playingId;
      b.setAttribute('aria-pressed', String(on));
      b.innerHTML = `${icon(on ? 'stop' : 'play')}<span>${esc(on ? t('voice.stopPlay') : b.dataset.label)}</span>`;
    });
  }

  function readDraft() {
    const n = $('#vName'), tg = $('#vTarget');
    if (n) vDraft.name = n.value.trim();
    if (tg) vDraft.target = tg.value;
  }
  function draftOk() {
    readDraft();
    if (vDraft.who === 'other' && !vDraft.name) { toast(t('voice.needName')); return false; }
    return true;
  }
  function showMicMsg() { const m = $('#micMsg'); if (m) m.hidden = false; }

  async function startRecord() {
    if (!draftOk()) return;
    if (!V || !V.canRecord()) { showMicMsg(); return; }
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { showMicMsg(); return; }
    stopVoice(); stopReading();
    if (audio.state().playing) audio.pause();                    // keep background sound out of the recording
    let mr;
    try { mr = new MediaRecorder(stream); } catch (e) { stream.getTracks().forEach((x) => x.stop()); showMicMsg(); return; }
    const chunks = [];
    const r = { mr, stream, started: Date.now(), keep: true, who: vDraft.who, name: vDraft.name, target: vDraft.target };
    mr.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = async () => {
      stream.getTracks().forEach((x) => x.stop());
      clearInterval(r.timer);
      rec = null;
      const blob = new Blob(chunks, { type: mr.mimeType || (chunks[0] && chunks[0].type) || 'audio/webm' });
      if (!r.keep || !blob.size) { render(); return; }
      try { setPending(await toBuf(blob), blob.type, Math.round((Date.now() - r.started) / 1000), r); }
      catch (e) { render(); toast(t('voice.saveErr')); }
    };
    rec = r;
    mr.start(1000);
    r.timer = setInterval(() => {
      const secs = Math.round((Date.now() - r.started) / 1000);
      const el = $('#recTime'); if (el) el.textContent = fmt(secs);
      if (secs >= V.MAX_SECONDS && mr.state !== 'inactive') mr.stop();
    }, 1000);
    render();
  }
  function stopRecord() { if (rec && rec.mr.state !== 'inactive') rec.mr.stop(); }

  async function onFile(f) {
    if (!f || !vUnlocked) return;
    if (!draftOk()) return;
    if (!/^audio\//.test(f.type || '') && !/\.(mp3|m4a|aac|wav|ogg|oga|opus|webm|amr|3gp|flac)$/i.test(f.name || '')) { toast(t('voice.badFile')); return; }
    if (f.size > V.MAX_BYTES) { toast(t('voice.tooBig')); return; }
    try { setPending(await toBuf(f), f.type || 'audio/mpeg', 0, vDraft); } catch (e) { toast(t('voice.badFile')); }
  }
  function setPending(data, type, dur, d) {
    clearPending();
    pending = { data, type, dur, who: d.who, name: d.name, target: d.target, url: mkUrl(new Blob([data], { type })) };
    render();
    const a = $('.vprev');
    if (a && !dur) a.addEventListener('loadedmetadata', () => { if (pending && isFinite(a.duration)) pending.dur = Math.round(a.duration); }, { once: true });
  }
  function clearPending() { if (pending) dropUrl(pending.url); pending = null; }

  async function saveVoice() {
    if (!pending) return;
    const meta = { id: V.newId(), who: pending.who, name: pending.who === 'other' ? pending.name : '', target: pending.target, type: pending.type, dur: pending.dur || 0, created: Date.now() };
    try { await V.add(meta, pending.data); } catch (e) { toast(t('voice.saveErr')); return; }
    V.persist();
    clearPending();
    await refreshVoices();
    render();
    toast(t('voice.saved'));
  }

  async function playVoice(id) {
    if (playingId === id) { stopVoice(); return; }
    stopVoice(); stopReading();
    const m = voiceList.find((v) => v.id === id);
    let data = null;
    try { data = await V.getData(id); } catch (e) { /* handled below */ }
    if (!m || !data) { toast(t('voice.playErr')); return; }
    playUrl = mkUrl(new Blob([data], { type: m.type }));
    playingId = id;
    voicePlayer.src = playUrl;
    voicePlayer.onended = () => stopVoice();
    syncVoiceBtns();
    Promise.resolve().then(() => voicePlayer.play()).catch(() => { if (playingId === id) { stopVoice(); toast(t('voice.playErr')); } });
  }
  function stopVoice() {
    if (!playingId && !playUrl) return;
    try { voicePlayer.pause(); } catch (e) { /* ignore */ }
    voicePlayer.removeAttribute('src');
    dropUrl(playUrl); playUrl = null; playingId = null;
    syncVoiceBtns();
  }
  function leaveVoices() {
    if (rec) { rec.keep = true; stopRecord(); return; }   // a take in progress is kept for saving
    if (!pending) { vUnlocked = false; vMode = ''; vDel = null; }
  }

  const pinVal = (id) => { const el = $('#' + id); return el ? el.value.trim() : ''; };
  async function setNewPin() {
    const a = pinVal('pin1'), b = pinVal('pin2');
    if (!/^\d{4}$/.test(a)) { toast(t('voice.pin4')); return; }
    if (a !== b) { toast(t('voice.pinMismatch')); return; }
    S.voicePin = await V.hashPin(a); save();
    vUnlocked = true; vMode = '';
    render(); toast(t('voice.pinSet'));
  }
  async function unlock() {
    const p = pinVal('pin');
    if (S.voicePin && /^\d{4}$/.test(p) && (await V.hashPin(p)) === S.voicePin) { vUnlocked = true; vMode = ''; render(); return; }
    const el = $('#pin'); if (el) el.value = '';
    toast(t('voice.pinWrong'));
  }
  async function forgetAll() {
    stopVoice();
    try { await V.clear(); } catch (e) { toast(t('voice.saveErr')); return; }
    S.voicePin = null; save();
    vMode = ''; vUnlocked = false;
    await refreshVoices(); render(); toast(t('voice.wiped'));
  }

  function voiceClick(el, d) {
    if (d.vplay) { playVoice(d.vplay); return true; }
    if (d.vtarget) { vDraft.target = d.vtarget; return true; }           // link: let navigation continue
    if (d.vwho) { readDraft(); vDraft.who = d.vwho; render(); return true; }
    if (d.vdel && vUnlocked) { vDel = d.vdel; paintVoices(); return true; }
    if (d.vdelyes && vUnlocked) {
      const id = d.vdelyes; if (playingId === id) stopVoice();
      V.remove(id).then(refreshVoices).then(() => { vDel = null; paintVoices(); toast(t('voice.deleted')); }).catch(() => toast(t('voice.saveErr')));
      return true;
    }
    switch (d.action) {
      case 'vSetPin': if (!S.voicePin) setNewPin(); return true;
      case 'vSavePin': if (vUnlocked) setNewPin(); return true;
      case 'vUnlock': unlock(); return true;
      case 'vForgot': vMode = 'forgot'; render(); return true;
      case 'vForgotYes': forgetAll(); return true;
      case 'vForgotNo': case 'vPinNo': vMode = ''; render(); return true;
      case 'vChangePin': vMode = 'changePin'; render(); return true;
      case 'vLock': vUnlocked = false; vMode = ''; vDel = null; render(); return true;
      case 'vDelNo': vDel = null; paintVoices(); return true;
      case 'vRec': if (vUnlocked) startRecord(); return true;
      case 'vStop': stopRecord(); return true;
      case 'vSave': if (vUnlocked) saveVoice(); return true;
      case 'vDiscard': clearPending(); render(); return true;
      default: return false;
    }
  }

  // ---------------------------------------------------------------- toast / dialog
  let toastTimer;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, 4200);
  }

  // ---------------------------------------------------------------- events
  document.addEventListener('click', (e) => {
    const el = e.target.closest('button, a');
    if (!el) return;
    const d = el.dataset;
    if (voiceClick(el, d)) return;
    if (d.sound) { toggleSound(soundById(d.sound)); return; }
    if (d.fav) {
      S.favs = S.favs.includes(d.fav) ? S.favs.filter((x) => x !== d.fav) : [...S.favs, d.fav];
      save();
      const on = S.favs.includes(d.fav);
      el.setAttribute('aria-pressed', String(on)); el.setAttribute('aria-label', t(on ? 'fav.remove' : 'fav.add'));
      return;
    }
    if (d.timer !== undefined) { const m = Number(d.timer); if (m) audio.setTimer(m); else audio.clearTimer(); return; }
    if (d.japa) {
      const m = mantraById(d.japa);
      S.japa[m.id] = (S.japa[m.id] || 0) + 1; save();
      if (navigator.vibrate) navigator.vibrate(S.japa[m.id] === m.count ? [30, 60, 30] : 12);
      const btn = $('.japa-btn');
      if (btn) {
        btn.querySelector('.ring').outerHTML = japaRing(S.japa[m.id], m.count);
        $('#jc').textContent = S.japa[m.id];
        $('#jmsg').textContent = S.japa[m.id] >= m.count ? t('mantra.done') : t('mantra.tap');
      }
      return;
    }
    if (d.japaReset) { S.japa[d.japaReset] = 0; save(); render(); return; }
    if (d.sleepmix) { S.sleepMix = d.sleepmix; save(); render(); return; }
    if (d.storycat) { S.storyCat = d.storycat; save(); render(); return; }
    if (d.cat) { S.storyCat = d.cat; save(); return; }            // pillar link: let navigation continue
    if (d.lang) { S.lang = d.lang; save(); render(); return; }
    if (d.font) { S.font = Math.max(0.85, Math.min(1.5, +(S.font + Number(d.font) * 0.1).toFixed(2))); save(); const a = $('.story'); if (a) a.style.setProperty('--fs', S.font); return; }
    if (d.read) { if (reading) stopReading(); else startReading(storyById(d.read)); return; }
    switch (d.action) {
      case 'sleepNow': {
        audio.ensure();
        const wantOm = S.sleepMix !== 'rain', wantRain = S.sleepMix !== 'om';
        if (!wantOm) audio.stop('nada');
        if (!wantRain) audio.stop('nature');
        Promise.all([wantOm && playSound(soundById('om-432')), wantRain && playSound(soundById('rain'))].filter(Boolean))
          .then(() => audio.setTimer(30));
        return;
      }
      case 'continue':
        audio.ensure();
        if (S.last.nada) playSound(soundById(S.last.nada));
        if (S.last.nature) playSound(soundById(S.last.nature));
        return;
      case 'pause': audio.pause(); return;
      case 'resume': audio.resume(); return;
      case 'stopAll': audio.stopAll(); stopReading(); stopVoice(); return;
      case 'soonVoice': toast(t('soon.voice')); return;
      case 'install': if (deferredInstall) { deferredInstall.prompt(); deferredInstall.userChoice.finally(() => { deferredInstall = null; render(); }); } return;
      case 'onbStart': S.onboarded = true; save(); $('#onb').remove(); render(); return;
      default:
    }
  });

  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'vFile') { onFile(e.target.files && e.target.files[0]); e.target.value = ''; } });
  document.addEventListener('keydown', (e) => {
    const go = e.key === 'Enter' && e.target && e.target.dataset && e.target.dataset.enter;
    if (go) { e.preventDefault(); const b = $(`[data-action="${go}"]`); if (b) b.click(); }
  });

  document.addEventListener('input', (e) => {
    const ch = e.target.dataset && e.target.dataset.vol;
    if (ch) { const v = Number(e.target.value) / 100; S.vol[ch] = v; audio.setVolume(ch, v); save(); }
  });

  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });
  if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => {};

  // ---------------------------------------------------------------- install + offline
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; const b = $('#installBtn'); if (b) b.hidden = false; });

  async function checkOffline() {
    const el = $('#offlineMsg'); if (!el) return;
    if (!('caches' in window) || !navigator.serviceWorker || !navigator.serviceWorker.controller) {
      el.textContent = t(swFailed ? 'settings.offlineNo' : 'settings.offlineWait'); return;
    }
    try {
      const all = await Promise.all(C.sounds.map((s) => caches.match(s.file)));
      el.textContent = t(all.every(Boolean) ? 'settings.offlineReady' : 'settings.offlineWait');
    } catch (e) { el.textContent = t('settings.offlineNo'); }
  }

  let swFailed = false;
  // When a new version takes over, reload once so the screen shows it (not on first install).
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded && !audio.state().playing) { reloaded = true; location.reload(); }
    });
  }
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { if (route() === 'settings') setTimeout(checkOffline, 500); })
      .catch(() => { swFailed = true; });
  } else { swFailed = true; }

  // ---------------------------------------------------------------- start
  function onboarding() {
    const d = document.createElement('div');
    d.id = 'onb'; d.className = 'onb'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-labelledby', 'onbT');
    const draw = () => {
      d.innerHTML = `<div class="onb-card">
        <img src="img/logo-card.jpg" alt="" width="260" height="280">
        <h1 id="onbT" class="wordmark sm">${esc(t('onb.welcome'))}</h1>
        <p class="muted">${esc(t('onb.pick'))}</p>
        <div class="seg">${Object.entries(LANGS).map(([k, v]) => `<button data-onblang="${k}" lang="${k}" aria-pressed="${S.lang === k}">${v}</button>`).join('')}</div>
        <button class="btn big" data-action="onbStart">${esc(t('onb.start'))}</button></div>`;
    };
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-onblang]'); if (b) { S.lang = b.dataset.onblang; save(); draw(); } });
    draw();
    document.body.appendChild(d);
  }

  render();
  if (!S.onboarded) onboarding();
})();
