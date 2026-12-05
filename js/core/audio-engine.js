/* audio-engine.js — fully synthesised score + SFX via Web Audio.
   No external audio files: pads, bells, plucks, whoosh, fire-crackle and the
   parchment quill are all generated. Chapters call audio.setMood('fractal')
   and the engine cross-fades between generatively composed layers. */

const NOTES = (n) => 440 * Math.pow(2, (n - 69) / 12); // MIDI → Hz
const N = { C3: 48, D3: 50, E3: 52, F3: 53, G3: 55, A3: 57, B3: 59, C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71, C5: 72, D5: 74, E5: 76, G5: 79, A5: 81, C6: 84, D6: 86, E6: 88 };

/* Scale sets per mood (MIDI) */
const MOODS = {
  boot: { root: 45, scale: [0, 7, 12, 15, 19], bpm: 52, padGain: .05, type: 'sine', shimmer: .3 },
  fractal: { root: 45, scale: [0, 3, 7, 10, 12, 15], bpm: 46, padGain: .055, type: 'sine', shimmer: .55 },
  terminal: { root: 33, scale: [0, 1, 5, 6, 7], bpm: 96, padGain: .028, type: 'sawtooth', shimmer: .12, drone: true },
  moebius: { root: 45, scale: [0, 2, 3, 7, 9, 10], bpm: 60, padGain: .05, type: 'triangle', shimmer: .4 },
  ministry: { root: 41, scale: [0, 2, 4, 5, 7, 9, 11], bpm: 54, padGain: .045, type: 'sine', shimmer: .25, bells: true },
  archive: { root: 41, scale: [0, 3, 5, 7, 10], bpm: 50, padGain: .05, type: 'sine', shimmer: .3, bells: true },
  potion: { root: 43, scale: [0, 2, 5, 7, 9], bpm: 58, padGain: .04, type: 'triangle', shimmer: .5, bells: true },
  finale: { root: 38, scale: [0, 2, 3, 7, 9, 12], bpm: 60, padGain: .05, type: 'sine', shimmer: .45, swell: true },
  epilogue: { root: 45, scale: [0, 4, 7, 11, 12], bpm: 42, padGain: .055, type: 'sine', shimmer: .35, bells: true },
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.mood = 'boot';
    this.ready = false;
    this._padOsc = [];
    this._moodNodes = [];
    this._timer = null;
    this._bellTimer = null;
    this._step = 0;
    this._droneNodes = [];
    this._currentMoodDef = MOODS.boot;
  }

  async init() {
    if (this.ready) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0;
    // gentle limiter + reverb-ish convolver
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 6; comp.attack.value = .01; comp.release.value = .35;
    this.master.connect(comp).connect(this.ctx.destination);
    this.reverb = await this._makeReverb(3.6, 2.6);
    this.reverbGain = this.ctx.createGain();
    this.reverbGain.gain.value = .55;
    this.reverb.connect(this.reverbGain).connect(this.master);
    this.ready = true;
    this.master.gain.setTargetAtTime(this.muted ? 0 : .8, this.ctx.currentTime, 1.2);
  }

  /** Unlock the context after the user gesture. Never awaited without a guard:
      some browsers leave ctx.resume() pending indefinitely when autoplay is
      denied or the page is not actually visible (headless, background tab), and
      the caller is the boot sequence — a stuck promise there means the whole
      experience never starts. Sound is optional; the show is not. */
  async resume() {
    if (!this.ctx || this.ctx.state !== 'suspended') return;
    try {
      await Promise.race([
        this.ctx.resume(),
        new Promise(r => setTimeout(r, 1200)),
      ]);
    } catch { /* autoplay refused — stay silent and carry on */ }
  }

  /** simple algorithmic impulse response for a cathedral-ish space */
  _makeReverb(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // sparse early reflections + dense tail
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < rate * .05 ? .5 : 1);
      }
    }
    const conv = this.ctx.createConvolver();
    conv.buffer = buf;
    return conv;
  }

  setMuted(m) {
    this.muted = m;
    document.body.classList.toggle('muted', m);
    if (!this.ctx) return;
    this.master.gain.setTargetAtTime(m ? 0 : .8, this.ctx.currentTime, .4);
  }

  toggleMute() { this.setMuted(!this.muted); return this.muted; }

  /* ---------------- generative score ---------------- */
  setMood(name, { fade = 4 } = {}) {
    if (!this.ready || !MOODS[name] || this.mood === name) { this.mood = name; return; }
    this.mood = name;
    const def = MOODS[name];
    this._currentMoodDef = def;
    this._fadeMood(fade);
    this._startMood(def, fade);
  }

  _fadeMood(seconds) {
    const now = this.ctx.currentTime;
    for (const n of this._moodNodes) {
      try {
        if (n.gain) n.gain.gain.setTargetAtTime(0, now, seconds / 4);
        n.stop?.(now + seconds);
      } catch (e) { }
    }
    this._moodNodes = [];
    if (this._timer) { clearInterval(this._timer); this._timer = null; }
    if (this._bellTimer) { clearInterval(this._bellTimer); this._bellTimer = null; }
  }

  _startMood(def, fade) {
    const now = this.ctx.currentTime;
    const bus = this.ctx.createGain();
    bus.gain.value = 0;
    bus.gain.setTargetAtTime(1, now, fade / 3);
    bus.connect(this.master);
    const send = this.ctx.createGain();
    send.gain.value = 0.35;
    bus.connect(send).connect(this.reverb);
    this._moodNodes.push({ gain: bus });

    // ---- pad: two detuned oscillators per note, slow attack ----
    const padGain = this.ctx.createGain();
    padGain.gain.value = def.padGain;
    padGain.connect(bus);
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass'; filt.frequency.value = def.type === 'sawtooth' ? 420 : 1400; filt.Q.value = .7;
    filt.connect(padGain);

    const chords = this._chordProg(def);
    const playPad = () => {
      const t = this.ctx.currentTime;
      const chord = chords[(this._step++) % chords.length];
      const dur = Math.max(4, 60 / def.bpm * chords.length * .55);
      chord.forEach((midi) => {
        const f = NOTES(midi);
        for (const det of def.drone ? [0] : [-5, 5]) {
          const o = this.ctx.createOscillator();
          o.type = def.type;
          o.frequency.value = f;
          o.detune.value = det;
          const g = this.ctx.createGain();
          g.gain.value = 0;
          g.gain.setTargetAtTime(1 / chord.length / 2, t + .04, dur * .28);
          g.gain.setTargetAtTime(0, t + dur * .8, dur * .28);
          o.connect(g).connect(filt);
          o.start(t); o.stop(t + dur + 1);
          this._moodNodes.push({ gain: g, stop: (x) => o.stop(x) });
        }
      });
    };
    playPad();
    const beatMs = (60 / def.bpm) * 1000;
    this._timer = setInterval(playPad, beatMs * chords.length * .55 * 1.15);

    // ---- shimmer: sparse high bell/glass notes ----
    if (def.shimmer > .2) {
      const scale = def.scale.map(s => def.root + s + 24);
      this._bellTimer = setInterval(() => {
        if (Math.random() > def.shimmer) return;
        const midi = scale[(Math.random() * scale.length) | 0] + (Math.random() < .3 ? 12 : 0);
        this._pluck(NOTES(midi), { gain: .028, dur: rand(2.5, 5.5), type: 'sine', send: bus, bell: true });
      }, beatMs * 2.2);
    }

    // ---- low drone (terminal / finale) ----
    if (def.drone) {
      for (const [mult, gv] of [[.5, .5], [1, .22]]) {
        const o = this.ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = NOTES(def.root - 12) * mult;
        const g = this.ctx.createGain(); g.gain.value = 0;
        g.gain.setTargetAtTime(gv * .018, now, 3);
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
        o.connect(lp).connect(g).connect(bus);
        o.start(now);
        this._moodNodes.push({ gain: g, stop: (x) => o.stop(x) });
      }
    }
  }

  _chordProg(def) {
    const r = def.root;
    if (def.drone) return [[r, r + 7, r + 19], [r, r + 6, r + 18], [r + 2, r + 9, r + 21]];
    if (def.scale.includes(11)) return [
      [r, r + 7, r + 12, r + 16],
      [r + 5, r + 12, r + 16, r + 19],
      [r + 2, r + 9, r + 14, r + 17],
      [r + 7, r + 11, r + 14, r + 19],
    ];
    return [
      [r, r + 7, r + 12, r + 15],
      [r + 3, r + 10, r + 15, r + 19],
      [r + 5, r + 12, r + 17, r + 21],
      [r + 7, r + 14, r + 19, r + 22],
    ];
  }

  _pluck(freq, { gain = .1, dur = 1.6, type = 'sine', send = null, bell = false, pan = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = type; o.frequency.value = freq;
    if (bell) { o.frequency.setValueAtTime(freq, t); }
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    let node = o;
    if (bell) {
      const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2.76;
      const g2 = this.ctx.createGain(); g2.gain.value = .35;
      o2.connect(g2).connect(g); o2.start(t); o2.stop(t + dur);
    }
    const p = this.ctx.createStereoPanner(); p.pan.value = pan;
    o.connect(g).connect(p);
    (send || this.master).connect ? p.connect(send || this.master) : p.connect(this.master);
    if (send) p.connect(this.reverb);
    o.start(t); o.stop(t + dur + .05);
  }

  /* ---------------- SFX ---------------- */
  sfx(name, opts = {}) {
    if (!this.ready) return;
    const fn = SFX[name];
    if (fn) { try { fn(this, opts); } catch (e) { console.warn('sfx', name, e); } }
  }

  /** continuous typed-ink sound for the quill; returns stop() */
  inkLoop() {
    if (!this.ready) return () => { };
    let on = true;
    const id = setInterval(() => {
      if (!on) return;
      this._noiseBurst({ dur: rand(.03, .07), freq: rand(2400, 4200), gain: rand(.005, .014), pan: rand(-.4, .4) });
    }, 90 + Math.random() * 60);
    return () => { on = false; clearInterval(id); };
  }

  _noiseBurst({ dur = .1, freq = 1500, q = 1, gain = .05, pan = 0, type = 'bandpass', sweep = null } = {}) {
    const t = this.ctx.currentTime;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    if (sweep) { f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, sweep), t + dur); }
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    const p = this.ctx.createStereoPanner(); p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.master);
    src.start(t);
  }

  /** whoosh: filtered noise sweep */
  whoosh({ dur = 1.2, from = 200, to = 3000, gain = .09, pan = 0 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.1;
    f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain(); g.gain.value = gain;
    const p = this.ctx.createStereoPanner(); p.pan.value = pan;
    src.connect(f).connect(g).connect(p); p.connect(this.master); p.connect(this.reverb);
    src.start(t);
  }

  boom({ gain = .5, freq = 70, dur = 2.2 } = {}) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(freq * 2.4, t);
    o.frequency.exponentialRampToValueAtTime(freq * .6, t + dur * .7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .008);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + dur);
    this._noiseBurst({ dur: dur * .8, freq: 900, q: .6, gain: gain * .5, sweep: 120, type: 'lowpass' });
  }

  crackle(count = 14, spread = .6) {
    if (!this.ready) return;
    for (let i = 0; i < count; i++) {
      const delay = Math.random() * spread * 1000;
      const burst = () => this._noiseBurst({ dur: rand(.01, .045), freq: rand(2200, 7000), gain: rand(.008, .035), pan: rand(-1, 1) });
      setTimeout(burst, delay);
    }
  }
}

/* Individual SFX. Each receives (engine, opts). */
const SFX = {
  chime(e) {
    [0, 4, 7, 12].forEach((s, i) => setTimeout(() => e._pluck(NOTES(72 + s), { gain: .07, dur: 3.4, bell: true }), i * 90));
  },
  softchime(e) {
    [0, 7, 12, 16].forEach((s, i) => setTimeout(() => e._pluck(NOTES(76 + s), { gain: .045, dur: 4, bell: true }), i * 160));
  },
  click(e) { e._noiseBurst({ dur: .04, freq: 3200, gain: .03 }); },
  tick(e, o = {}) {
    const hz = o.hz || 1400;
    // a soft pitched blip: the pitch climbs as the camera dives deeper
    e._noiseBurst({ dur: .012, freq: 5200, gain: (o.gain || .02) * .5 });
    const t = e.ctx.currentTime;
    const osc = e.ctx.createOscillator(); osc.type = 'sine';
    osc.frequency.setValueAtTime(hz, t);
    const g = e.ctx.createGain();
    const peak = (o.gain || .02);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + .006);
    g.gain.exponentialRampToValueAtTime(.0001, t + .22);
    osc.connect(g).connect(e.master); osc.start(t); osc.stop(t + .25);
  },
  pop(e) {
    const o = e.ctx.createOscillator(); o.type = 'sine';
    const t = e.ctx.currentTime;
    o.frequency.setValueAtTime(680, t); o.frequency.exponentialRampToValueAtTime(180, t + .13);
    const g = e.ctx.createGain(); g.gain.setValueAtTime(.09, t); g.gain.exponentialRampToValueAtTime(.0001, t + .16);
    o.connect(g).connect(e.master); o.start(t); o.stop(t + .2);
  },
  whoosh(e, o = {}) { e.whoosh(o); },
  boom(e, o = {}) { e.boom(o); },
  crackle(e, o = {}) { e.crackle(o.count || 14, o.spread || .6); },
  sealthud(e) { e.boom({ gain: .42, freq: 48, dur: 2.6 }); e._noiseBurst({ dur: .5, freq: 500, gain: .1, sweep: 80, type: 'lowpass' }); },
  page(e) { e._noiseBurst({ dur: .35, freq: 1400, gain: .035, sweep: 4200 }); },
  magic(e) {
    for (let i = 0; i < 7; i++) setTimeout(() => e._pluck(NOTES(79 + [0, 4, 7, 11, 14, 16, 19][i]), { gain: .03, dur: rand(1.6, 3.2), bell: true, pan: rand(-.8, .8) }), i * 70);
  },
  swell(e) {
    e.whoosh({ dur: 2.4, from: 120, to: 2400, gain: .07 });
    [0, 7, 12, 19].forEach((s, i) => setTimeout(() => e._pluck(NOTES(60 + s), { gain: .05, dur: 4, bell: true }), i * 130));
  },
};

const rand = (a, b) => a + Math.random() * (b - a);
