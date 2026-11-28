/* Shayanam audio engine.
 * - Gapless loops via Web Audio (exact 60 s loop window, no AAC edge gaps).
 * - Two mixer channels: 'nada' (drones/bells) and 'nature' (ambience).
 * - Sleep timer with a gentle fade-out.
 * - Lock-screen controls (Media Session). On Android the mix is routed through an
 *   <audio> element so playback continues with the screen off.
 */
'use strict';

(function () {
  const LOOP_SECONDS = 60;
  const FADE_IN = 2.5;
  const FADE_SWITCH = 0.8;
  const TIMER_FADE = 45;          // seconds of fade before the timer ends
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  class SyAudio {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.buffers = new Map();
      this.loading = new Map();
      this.channels = {
        nada: { id: null, src: null, gain: null, vol: 0.8 },
        nature: { id: null, src: null, gain: null, vol: 0.6 },
      };
      this.timer = { endAt: 0, minutes: 0, handle: null };
      this.listeners = new Set();
      this.outEl = null;
      this.titleFor = (id) => id;
    }

    on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    emit() { for (const fn of this.listeners) { try { fn(this.state()); } catch (e) { console.error(e); } } }

    state() {
      return {
        nada: this.channels.nada.id,
        nature: this.channels.nature.id,
        playing: !!(this.channels.nada.id || this.channels.nature.id),
        paused: !!this.ctx && this.ctx.state === 'suspended' && !!(this.channels.nada.id || this.channels.nature.id),
        timerLeft: this.timer.endAt ? Math.max(0, Math.round((this.timer.endAt - Date.now()) / 1000)) : 0,
        timerMinutes: this.timer.minutes,
        vol: { nada: this.channels.nada.vol, nature: this.channels.nature.vol },
      };
    }

    // Must be called from a user gesture the first time (browser autoplay rules).
    ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume();
        if (this.outEl && this.outEl.paused) this.outEl.play().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC({ latencyHint: 'playback' });
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* optional */ }
      this.master = this.ctx.createGain();
      this.master.gain.value = 1;
      for (const ch of Object.values(this.channels)) {
        ch.gain = this.ctx.createGain();
        ch.gain.gain.value = 0;
        ch.gain.connect(this.master);
      }
      // Android/desktop: play the mix through a media element so the OS treats it as
      // real media playback (keeps going with the screen off, shows lock-screen controls).
      if (!isIOS && this.ctx.createMediaStreamDestination) {
        try {
          const dest = this.ctx.createMediaStreamDestination();
          this.master.connect(dest);
          this.outEl = new Audio();
          this.outEl.srcObject = dest.stream;
          this.outEl.play().catch(() => { this.fallbackDirect(); });
        } catch (e) { this.fallbackDirect(); }
      } else {
        this.master.connect(this.ctx.destination);
      }
      this.setupMediaSession();
      return this.ctx;
    }

    fallbackDirect() {
      try { this.master.disconnect(); } catch (e) { /* ignore */ }
      this.master.connect(this.ctx.destination);
      this.outEl = null;
    }

    async load(sound) {
      if (this.buffers.has(sound.id)) return this.buffers.get(sound.id);
      if (!this.loading.has(sound.id)) {
        this.loading.set(sound.id, (async () => {
          const res = await fetch(sound.file);
          if (!res.ok) throw new Error('fetch ' + res.status);
          const data = await res.arrayBuffer();
          const buf = await new Promise((ok, fail) => this.ctx.decodeAudioData(data, ok, fail));
          this.buffers.set(sound.id, buf);
          return buf;
        })().finally(() => this.loading.delete(sound.id)));
      }
      return this.loading.get(sound.id);
    }

    async play(channelName, sound) {
      this.ensure();
      const ch = this.channels[channelName];
      ch.id = sound.id;                         // show selection immediately
      this.emit();
      let buf;
      try { buf = await this.load(sound); } catch (e) {
        if (ch.id === sound.id) { ch.id = null; this.emit(); }
        throw e;
      }
      if (ch.id !== sound.id) return;          // user picked something else meanwhile
      const now = this.ctx.currentTime;
      this.retire(ch, now);
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.loopStart = 0;
      src.loopEnd = Math.min(buf.duration, LOOP_SECONDS);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(1, now + FADE_IN);
      src.connect(g).connect(ch.gain);
      src.start(now, 0);
      ch.src = src; ch.srcGain = g;
      ch.gain.gain.cancelScheduledValues(now);
      ch.gain.gain.setValueAtTime(ch.gain.gain.value, now);
      ch.gain.gain.linearRampToValueAtTime(ch.vol, now + 0.05);
      this.updateMediaSession();
      this.emit();
    }

    retire(ch, now) {
      if (!ch.src) return;
      const old = ch.src, oldG = ch.srcGain;
      oldG.gain.cancelScheduledValues(now);
      oldG.gain.setValueAtTime(oldG.gain.value, now);
      oldG.gain.linearRampToValueAtTime(0, now + FADE_SWITCH);
      try { old.stop(now + FADE_SWITCH + 0.05); } catch (e) { /* already stopped */ }
      ch.src = null; ch.srcGain = null;
    }

    stop(channelName) {
      const ch = this.channels[channelName];
      if (this.ctx) this.retire(ch, this.ctx.currentTime);
      ch.id = null;
      if (!this.state().playing) this.clearTimer();
      this.updateMediaSession();
      this.emit();
    }

    stopAll() {
      this.stop('nada');
      this.stop('nature');
    }

    toggle(channelName, sound) {
      if (this.channels[channelName].id === sound.id) { this.stop(channelName); return Promise.resolve(); }
      return this.play(channelName, sound);
    }

    pause() { if (this.ctx && this.ctx.state === 'running') { this.ctx.suspend().then(() => this.emit()); } this.setPlaybackState('paused'); }
    resume() { this.ensure(); this.setPlaybackState('playing'); setTimeout(() => this.emit(), 50); }

    setVolume(channelName, v) {
      const ch = this.channels[channelName];
      ch.vol = Math.max(0, Math.min(1, v));
      if (this.ctx && ch.gain) {
        const now = this.ctx.currentTime;
        ch.gain.gain.cancelScheduledValues(now);
        ch.gain.gain.setTargetAtTime(ch.id ? ch.vol : 0, now, 0.05);
      }
      this.emit();
    }

    // ---------------- sleep timer
    setTimer(minutes) {
      this.clearTimer(false);
      if (!minutes) { this.emit(); return; }
      this.ensure();
      this.timer.minutes = minutes;
      this.timer.endAt = Date.now() + minutes * 60000;
      if (this.ctx) {
        const now = this.ctx.currentTime;
        const total = minutes * 60;
        const fade = Math.min(TIMER_FADE, total);
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(1, now);
        this.master.gain.setValueAtTime(1, now + total - fade);
        this.master.gain.linearRampToValueAtTime(0.0001, now + total);
      }
      this.timer.handle = setInterval(() => {
        if (Date.now() >= this.timer.endAt) {
          this.clearTimer(false);
          this.stopAll();
          if (this.onTimerEnd) this.onTimerEnd();
          // restore level for the next session
          if (this.ctx) this.master.gain.setValueAtTime(1, this.ctx.currentTime + 1);
        }
        this.emit();
      }, 1000);
      this.emit();
    }

    clearTimer(emit = true) {
      if (this.timer.handle) clearInterval(this.timer.handle);
      this.timer = { endAt: 0, minutes: 0, handle: null };
      if (this.ctx && this.master) {
        const now = this.ctx.currentTime;
        this.master.gain.cancelScheduledValues(now);
        this.master.gain.setValueAtTime(1, now);
      }
      if (emit) this.emit();
    }

    // ---------------- lock screen
    setupMediaSession() {
      if (!('mediaSession' in navigator)) return;
      const ms = navigator.mediaSession;
      const safe = (a, f) => { try { ms.setActionHandler(a, f); } catch (e) { /* unsupported */ } };
      safe('play', () => this.resume());
      safe('pause', () => this.pause());
      safe('stop', () => this.stopAll());
    }

    updateMediaSession() {
      if (!('mediaSession' in navigator)) return;
      const names = [this.channels.nada.id, this.channels.nature.id].filter(Boolean).map((id) => this.titleFor(id));
      try {
        navigator.mediaSession.metadata = names.length ? new MediaMetadata({
          title: names.join(' + '),
          artist: 'शयनम् · Shayanam',
          artwork: [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }],
        }) : null;
      } catch (e) { /* MediaMetadata unsupported */ }
      this.setPlaybackState(names.length ? 'playing' : 'none');
    }

    setPlaybackState(s) { try { navigator.mediaSession.playbackState = s; } catch (e) { /* ignore */ } }
  }

  window.SyAudio = SyAudio;
})();
