/* ch4-magic.js — CHAPTER 04 · THE ART OF MAGIC
   Two rooms, one corridor between them.

   Part I is the archive: a reading room at night, one unfinished record, one
   sentence the reader has to leave behind. The sentence is not decoration — it
   is the only input to the letter that comes back, written by a wizard who has
   actually read it. (The DeepSeek call is server-side; see server/server.js.)

   Part II is the workroom: the same archive, one bench further in. A cauldron
   is lit, the wish is spoken into it, and the bottle that comes out is drawn
   from the model's own colours — not a stock image.

   The chapter never asks the reader to click through a slideshow: every beat
   is either something they wrote or something the model wrote. */
import { Chapter } from '../core/chapter.js';
import { el, clamp, lerp, rand, ease, TAU, pick, wait } from '../core/utils.js';
import { CH4, PROFILE } from '../data/content.js';
import { promptProfile } from '../data/profile.js';
import { inkWrite } from '../fx/ink.js';
import { Cauldron, Vial } from '../fx/potion.js';
import { ledgerSheet, archiveSeal, featherQuill, apothecaryJar } from '../fx/archive.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* Deterministic persona choice — mirrors server/server.js pickPersona, so the
   name on the letter never changes between the "identifying" beat and the
   arrival of the text. */
function pickCharacter(message) {
  const ids = CH4.characters.map(c => c.id);
  let h = 2166136261;
  for (const ch of String(message)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  const id = ids[Math.abs(h) % ids.length];
  return CH4.characters.find(c => c.id === id) || CH4.characters[0];
}

/* generic jars used before the model's ingredient list exists */
const JAR_NAMES = ['月露', '星屑', '凤羽', '银叶', '晨雾'];

export class MagicChapter extends Chapter {
  constructor(o) {
    super(o);
    this.mood = 'archive';
    this.cauldron = null;
    this.vial = null;
    this._cauldronOn = false;
    this._vialOn = false;
    this._dust = [];
    this._dustT = 0;
    this._portraitStop = null;
    this._letterFetch = null;
    this._potionFetch = null;
    this._view = 1;
  }

  /* ------------------------------------------------------------------ build */

  build() {
    this.el.classList.add('ch-magic');

    this.bg = this.layer('bg', { z: 1 });
    this.seedDust();

    /* ---------- room chrome ---------- */
    this.room = el('div', 'mg-room');
    this.room.innerHTML = `
      <div class="mg-shelf left" aria-hidden="true"></div>
      <div class="mg-shelf right" aria-hidden="true"></div>
      <div class="mg-actmark">
        <span class="mg-num">04</span>
        <span class="mg-act">${CH4.actTitle}</span>
        <span class="mg-actcn">${CH4.actSub}</span>
      </div>
    `;
    this.el.appendChild(this.room);

    /* ---------- Part I · the archive ---------- */
    this.view1 = el('div', 'mg-view mg-view-1 active');
    this.view1.innerHTML = `
      <div class="mg-notice">
        <div class="mg-notice-head">${CH4.part1.archiveNotice.head}</div>
        <div class="mg-notice-body"></div>
      </div>
      <article class="mg-card">
        <div class="mg-eyebrow">CHAPTER 04 · MINISTRY ARCHIVE · RESTRICTED</div>
        <h1 class="mg-title">${CH4.part1.title}</h1>
        <div class="mg-title-cn">${CH4.part1.titleCn}</div>
        <div class="mg-rule"><i></i><em>✦</em><i></i></div>
        <p class="mg-dear">${CH4.part1.dear}</p>
        <p class="mg-prompt">${CH4.part1.prompt}</p>
        <div class="mg-q">${CH4.part1.q}</div>
        <div class="mg-field">
          <textarea class="mg-input" rows="3"
            placeholder="${esc(CH4.part1.placeholder)}"></textarea>
          <div class="mg-quill" aria-hidden="true">${featherQuill({ width: 52 })}</div>
        </div>
        <div class="mg-meta">
          <span class="mg-counter">${CH4.part1.counter}</span>
          <span class="mg-count">0 / 200</span>
        </div>
        <button class="mg-seal" type="button">${CH4.part1.seal}</button>
        <div class="mg-seal-hint">${CH4.part1.sealHint}</div>
        <p class="mg-data-note">${esc(CH4.part1.dataNote)}</p>
        <p class="mg-data-note-cn">${esc(CH4.part1.dataNoteCn)}</p>
      </article>
      <p class="mg-hint">${CH4.part1.hint}</p>
    `;
    this.el.appendChild(this.view1);

    this.noticeBody = this.view1.querySelector('.mg-notice-body');
    this.input = this.view1.querySelector('.mg-input');
    this.sealBtn = this.view1.querySelector('.mg-seal');
    this.count = this.view1.querySelector('.mg-count');
    this.counter = this.view1.querySelector('.mg-counter');
    this.card = this.view1.querySelector('.mg-card');
    this.notice = this.view1.querySelector('.mg-notice');

    /* notice lines exist before the script but are hidden (CSS) */
    for (const line of CH4.part1.archiveNotice.lines) {
      const n = el('div', 'mg-notice-line' + (line ? '' : ' blank'), line || '&nbsp;');
      this.noticeBody.appendChild(n);
    }

    /* ---------- the "sending" interstitial ---------- */
    this.sending = el('div', 'mg-sending');
    this.sending.innerHTML = `<div class="mg-sending-inner"></div>`;
    this.view1.appendChild(this.sending);

    /* ---------- the reply ---------- */
    this.view2 = el('div', 'mg-view mg-view-2');
    this.view2.innerHTML = `
      <div class="mg-diary">
        <div class="mg-diary-tape" aria-hidden="true"></div>
        <div class="mg-diary-head">
          <span class="mg-from">A LETTER FROM <b class="mg-from-name"></b></span>
          <span class="mg-from-cn"></span>
        </div>
        <div class="mg-diary-body"></div>
        <div class="mg-diary-foot">
          <span class="mg-owl">OWL POST RECEIVED...</span>
          <button class="mg-continue" type="button">CONTINUE <span>▸</span></button>
        </div>
      </div>
      <div class="mg-yours">
        <span class="mg-yours-k">YOUR WORDS, PRESERVED</span>
        <span class="mg-yours-v"></span>
      </div>
    `;
    this.el.appendChild(this.view2);
    this.diaryBody = this.view2.querySelector('.mg-diary-body');
    this.diary = this.view2.querySelector('.mg-diary');
    this.continueBtn = this.view2.querySelector('.mg-continue');
    this.yours = this.view2.querySelector('.mg-yours');

    /* ---------- the corridor ---------- */
    this.view3 = el('div', 'mg-view mg-view-3');
    this.view3.innerHTML = `<div class="mg-transition"><div class="mg-t-lines"></div></div>`;
    this.el.appendChild(this.view3);
    this.tLines = this.view3.querySelector('.mg-t-lines');

    /* ---------- Part II · the workroom ---------- */
    this.view4 = el('div', 'mg-view mg-view-4');
    this.view4.innerHTML = `
      <div class="mg-p2">
        <header class="mg-p2-head">
          <div class="mg-eyebrow">${CH4.part2.partLabel}</div>
          <h2 class="mg-p2-title">${CH4.part2.title}</h2>
          <div class="mg-p2-cn">${CH4.part2.titleCn}</div>
          <p class="mg-p2-opening">${CH4.part2.opening}</p>
          <p class="mg-p2-sub">${CH4.part2.openingSub}</p>
        </header>
        <div class="mg-bench">
          <div class="mg-cauldron-wrap">
            <canvas class="mg-cauldron"></canvas>
            <div class="mg-hud">
              <div class="mg-stages"></div>
              <div class="mg-log"></div>
            </div>
          </div>
          <div class="mg-wish">
            <p class="mg-question">${CH4.part2.question}</p>
            <p class="mg-question-cn">${CH4.part2.questionCn}</p>
            <div class="mg-wish-field">
              <input class="mg-wish-input" type="text" maxlength="120"
                placeholder="${esc(CH4.part2.placeholder)}">
              <button class="mg-fire" type="button">${CH4.part2.begin}</button>
            </div>
            <p class="mg-examples">${CH4.part2.examples}</p>
            <p class="mg-hmm">${CH4.part2.hmm}</p>
            <p class="mg-data-note">${esc(CH4.part2.dataNote)}</p>
            <p class="mg-data-note-cn">${esc(CH4.part2.dataNoteCn)}</p>
          </div>
        </div>
      </div>
    `;
    this.el.appendChild(this.view4);
    this.p2 = this.view4.querySelector('.mg-p2');
    this.stagesEl = this.view4.querySelector('.mg-stages');
    this.logEl = this.view4.querySelector('.mg-log');
    this.wishInput = this.view4.querySelector('.mg-wish-input');
    this.fireBtn = this.view4.querySelector('.mg-fire');
    this.cauldronWrap = this.view4.querySelector('.mg-cauldron-wrap');
    this.cauldronCanvas = this.view4.querySelector('.mg-cauldron');

    CH4.part2.stageNames.forEach((name, i) => {
      const n = el('span', 'mg-stage', `<em>0${i + 1}</em>${name}`);
      this.stagesEl.appendChild(n);
    });

    /* vial overlay */
    this.vialCanvas = document.createElement('canvas');
    this.vialCanvas.className = 'mg-vial';
    this.cauldronWrap.appendChild(this.vialCanvas);

    /* ---------- the archive card ---------- */
    this.view5 = el('div', 'mg-view mg-view-5');
    this.view5.innerHTML = `<div class="mg-archive-scroll"><div class="mg-archive"></div></div>`;
    this.el.appendChild(this.view5);
    this.archiveScroll = this.view5.querySelector('.mg-archive-scroll');
    this.archive = this.view5.querySelector('.mg-archive');

    /* ---------- frame loop ---------- */
    this.frame((dt) => {
      if (!this.el.classList.contains('is-active')) return;
      this.tickDust(dt);
      if (this._cauldronOn && this.cauldron) { this.cauldron.update(dt); this.cauldron.draw(); }
      if (this._vialOn && this.vial) { this.vial.update(dt); this.vial.draw(); }
    });

    this.engine.onResize(() => {
      if (!this.el.classList.contains('is-active')) return;
      this.seedDust();
      this.cauldron?.resize();
      this.vial?.resize();
    });

    /* live counter on the sentence */
    this.input.addEventListener('input', () => {
      const n = [...this.input.value].length;
      this.count.textContent = `${n} / 200`;
      this.count.classList.toggle('over', n > 200);
      this.sealBtn.classList.toggle('ready', n > 0);
      // 200 is a suggestion, not a limit — past it the card keeps the words and
      // says so, rather than implying they will be refused.
      this.counter.textContent = n <= 200
        ? CH4.part1.counter
        : 'Longer than suggested. The archive will still keep it.';
    });

    /* Enter seals, Shift+Enter breaks the line */
    this.input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (this.input.value.trim()) this.sealBtn.click();
      }
    });
  }

  /* ------------------------------------------------------------- backdrop */

  seedDust() {
    const W = this.bg.w || innerWidth;
    const H = this.bg.h || innerHeight;
    this._dust = Array.from({ length: 90 }, () => ({
      x: rand(0, W), y: rand(0, H),
      r: rand(.5, 1.9),
      vx: rand(-4, 4), vy: rand(-9, -2),
      a: rand(.08, .45),
      ph: rand(0, TAU),
    }));
  }

  tickDust(dt) {
    const g = this.bg.ctx;
    if (!g) return;
    const W = this.bg.w, H = this.bg.h;
    this._dustT += dt;
    g.clearRect(0, 0, W, H);

    /* one warm pool of lamplight, breathing very slowly */
    const glow = g.createRadialGradient(W * .5, H * .42, 0, W * .5, H * .42, Math.max(W, H) * .72);
    const pulse = .085 + .018 * Math.sin(this._dustT * .5);
    glow.addColorStop(0, `rgba(198,142,58,${pulse.toFixed(3)})`);
    glow.addColorStop(.45, 'rgba(90,60,24,.05)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);

    for (const p of this._dust) {
      p.x += (p.vx + Math.sin(this._dustT * .5 + p.ph) * 3) * dt;
      p.y += p.vy * dt;
      if (p.y < -6) { p.y = H + 6; p.x = rand(0, W); }
      if (p.x < -6) p.x = W + 6;
      if (p.x > W + 6) p.x = -6;
      g.globalAlpha = p.a * (.6 + .4 * Math.sin(this._dustT * .8 + p.ph));
      g.fillStyle = '#f0cf85';
      g.beginPath(); g.arc(p.x, p.y, p.r, 0, TAU); g.fill();
    }
    g.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------ enter */

  async enter(tl, sm) {
    /* CH3 leaves a gold veil over the stage; lift it before anything shows. */
    await sm.veilOff(1000);
    if (tl.cancelled) return;

    this.reset();
    this.audio.setMood('archive', { fade: 3 });
    await tl.wait(300);
    if (tl.cancelled) return;

    /* ============ I · the archive notice ================================= */
    this.notice.classList.add('on');
    for (const line of [...this.noticeBody.children]) {
      if (tl.cancelled) return;
      line.classList.add('on');
      if (line.textContent.trim()) this.audio.sfx('tick', { gain: .022, hz: 1500 });
      await tl.wait(line.textContent.trim() ? 230 : 110);
    }
    await tl.wait(420);
    if (tl.cancelled) return;

    /* ============ II · the last page ===================================== */
    this.audio.sfx('page');
    this.card.classList.add('on');
    await tl.wait(1300);
    if (tl.cancelled) return;
    this.audio.sfx('softchime');

    /* focus is offered, never stolen: the quill sits ready */
    this.input.focus({ preventScroll: true });

    const sent = await this.waitClick(tl, this.sealBtn, () => this.input.value.trim());
    if (!sent || tl.cancelled) return;

    // no cap here any more: the box is deliberately unrestricted, so clipping
    // the sentence before it is posted would silently discard what was written
    const message = this.input.value.trim();
    const character = pickCharacter(message);

    /* ============ III · the archive answers ============================== */
    this.audio.sfx('click');
    this.card.classList.add('sealing');
    await tl.wait(560);
    if (tl.cancelled) return;

    this.sending.classList.add('on');
    const inner = this.sending.querySelector('.mg-sending-inner');
    inner.innerHTML = '';
    this._letterFetch = this.fetchLetter(character.id, message);
    for (const line of CH4.part1.sending) {
      if (tl.cancelled) return;
      const row = el('div', 'mg-send-line', esc(line));
      inner.appendChild(row);
      void row.offsetWidth;
      row.classList.add('on');
      this.audio.sfx('tick', { gain: .03, hz: 1200 });
      await tl.wait(520);
    }
    if (tl.cancelled) return;

    let reply;
    try {
      reply = await this._letterFetch;
    } catch (e) {
      reply = null;
    }
    if (tl.cancelled) return;

    /* ============ IV · the letter materialises =========================== */
    this.view1.classList.remove('active');
    this.view2.classList.add('active');
    this.view2.querySelector('.mg-from-name').textContent = (reply?.persona?.name || character.name).toUpperCase();
    this.view2.querySelector('.mg-from-cn').textContent = character.cn;
    this.diary.style.setProperty('--accent', character.accent || '#c8a45c');
    this.yours.querySelector('.mg-yours-v').textContent = `“${message}”`;

    this.audio.sfx('page');
    void this.diary.offsetWidth;
    this.diary.classList.add('on');
    await tl.wait(700);
    if (tl.cancelled) return;

    const body = reply?.text || this.offlineLine(message);
    this.audio.sfx('softchime');

    const salutation = el('div', 'mg-letter-salute', `Dear ${esc(PROFILE.name.split(' ')[0])},`);
    this.diaryBody.appendChild(salutation);
    void salutation.offsetWidth;
    salutation.classList.add('on');
    await tl.wait(700);
    if (tl.cancelled) return;

    /* the letter is written, not printed */
    const host = el('div', 'mg-letter-text');
    this.diaryBody.appendChild(host);
    await inkWrite(tl, host, body, { cps: 17, delay: 260 });
    if (tl.cancelled) return;

    const sig = el('div', 'mg-letter-sig');
    sig.innerHTML = `<span class="mg-sig-name">${esc(reply?.persona?.name || character.name)}</span>
      <span class="mg-sig-title">${esc(reply?.persona?.title || character.house)}</span>`;
    this.diaryBody.appendChild(sig);
    void sig.offsetWidth;
    sig.classList.add('on');
    this.audio.sfx('softchime');
    await tl.wait(900);
    if (tl.cancelled) return;

    /* the reader's own sentence, kept as an object */
    this.yours.classList.add('on');

    this.continueBtn.classList.add('on');
    const go = await this.waitClick(tl, this.continueBtn, () => true);
    if (!go || tl.cancelled) return;
    this.audio.sfx('click');

    /* ============ V · the corridor ====================================== */
    this.view2.classList.remove('active');
    this.view3.classList.add('active');
    this.audio.setMood('ministry', { fade: 3 });
    for (const line of CH4.transition) {
      if (tl.cancelled) return;
      const row = el('div', 'mg-t-line' + (line ? '' : ' blank'), esc(line) || '&nbsp;');
      this.tLines.appendChild(row);
      void row.offsetWidth;
      row.classList.add('on');
      if (line) this.audio.sfx('tick', { gain: .02, hz: 980 });
      await tl.wait(line ? 560 : 260);
    }
    await tl.wait(400);
    if (tl.cancelled) return;
    const nx = el('div', 'mg-t-next');
    nx.innerHTML = `<span class="k">${esc(CH4.nextExperiment[0])}</span><span class="v">${esc(CH4.nextExperiment[1])}</span>`;
    this.tLines.appendChild(nx);
    void nx.offsetWidth;
    nx.classList.add('on');
    this.audio.sfx('swell');
    await tl.wait(2800);
    if (tl.cancelled) return;

    /* ============ VI · the workroom ===================================== */
    this.view3.classList.remove('active');
    this.view4.classList.add('active');
    this.startCauldron();
    this.audio.setMood('potion', { fade: 3 });
    await tl.wait(600);
    if (tl.cancelled) return;

    /* the fire button opens the second half; it is the only gate */
    const lit = await this.waitClick(tl, this.fireBtn, () => this.wishInput.value.trim());
    if (!lit || tl.cancelled) return;
    const wish = this.wishInput.value.trim().slice(0, 600);

    this.fireBtn.classList.add('done');
    this.fireBtn.disabled = true;
    this.wishInput.disabled = true;
    this.audio.sfx('whoosh', { dur: 1.4, from: 90, to: 700, gain: .09 });
    this.audio.sfx('crackle', { count: 20, spread: .8 });
    this.cauldron.heat = .18;
    await tl.wait(500);
    if (tl.cancelled) return;

    /* the wish is sent while the cauldron lights: the model works in parallel
       with the theatre, so the wait is never a spinner */
    this._potionFetch = this.fetchPotion(wish);

    await this.runStages(tl, wish);
    if (tl.cancelled) return;

    /* ============ VII · the bottle ====================================== */
    let potion = this._potion || this.fallbackPotion(wish);
    this.cauldron.setPotion(potion);
    this.cauldron.level = 1;
    this.cauldron.glow = 1;

    this.revealVial();
    this.audio.sfx('magic');
    this.audio.sfx('chime');
    await tl.wait(3400);
    if (tl.cancelled) return;

    this._vialOn = false;   // smoke closes over it; the card carries it now
    this.buildArchive(potion);
    this.view4.classList.remove('active');
    this.view5.classList.add('active');
    this._cauldronOn = false;
    this.audio.sfx('page');
    await this.showArchive(tl);
    if (tl.cancelled) return;

    /* ============ VIII · the next door ================================== */
    this.archive.querySelector('.mg-next').classList.add('on');
    const onward = await this.waitClick(tl, this.archive.querySelector('.mg-next'), () => true);
    if (!onward || tl.cancelled) return;

    this.audio.sfx('swell');
    await sm.veilOn({ color: 'black', ms: 1500 });
    sm.advance();
  }

  /* -------------------------------------------------------------- stages */

  async runStages(tl, wish) {
    const names = CH4.part2.stageNames;
    const pills = [...this.stagesEl.children];
    const logs = [];
    const log = (txt) => {
      const row = el('div', 'mg-log-line', esc(txt));
      this.logEl.appendChild(row);
      void row.offsetWidth;
      row.classList.add('on');
      logs.push(row);
      while (logs.length > 3) logs.shift().classList.remove('on');
    };

    /* 01 · intention */
    pills[0].classList.add('on');
    this.audio.sfx('pop');
    log(CH4.part2.stages[0]);
    this.cauldron.heat = .32;
    this.cauldron.runes = .25;
    await tl.wait(1500);
    if (tl.cancelled) return;

    /* 02 · ingredients — the jars are thrown in */
    pills[1].classList.add('on');
    log(CH4.part2.stages[1]);
    let potion = await this.race(this._potionFetch, 2600);
    const ings = potion?.ingredients?.length
      ? potion.ingredients.map(i => i.name)
      : JAR_NAMES;
    for (let i = 0; i < Math.min(5, Math.max(3, ings.length)); i++) {
      if (tl.cancelled) return;
      this.flyIngredient(ings[i] || JAR_NAMES[i], i);
      this.audio.sfx('pop');
      await tl.wait(340);
    }
    if (tl.cancelled) return;
    this.cauldron.heat = .55;
    await tl.wait(700);
    if (tl.cancelled) return;

    /* 03 · brewing */
    pills[2].classList.add('on');
    log(CH4.part2.stages[2]);
    this.audio.sfx('whoosh', { dur: 2.2, from: 60, to: 320, gain: .05 });
    await tl.tween(2400, (e) => {
      this.cauldron.heat = lerp(.55, 1, e);
      this.cauldron.level = lerp(.42, .74, e);
      this.cauldron.glow = lerp(.1, .5, e);
      if (this.cauldron.bubbles.length > 90) this.cauldron.bubbles.length = 90;
    }, ease.inOutSine);
    if (tl.cancelled) return;

    /* 04 · transmutation — colour arrives from the model */
    pills[3].classList.add('on');
    log(CH4.part2.stages[3]);
    potion = potion || await this.race(this._potionFetch, 2200);
    if (potion) {
      this.cauldron.setPotion(potion);
      this._potion = potion;
    }
    this.cauldron.runes = 1;
    this.audio.sfx('magic');
    this.audio.sfx('swell');
    await tl.tween(3000, (e) => {
      this.cauldron.glow = lerp(.5, 1, e);
      this.cauldron.level = lerp(.74, .92, e);
    }, ease.inOutCubic);
    if (tl.cancelled) return;

    /* light spills out of the bowl, and the room shakes once */
    this.cauldronWrap.classList.add('flash');
    this.audio.sfx('boom', { gain: .12, freq: 62, dur: 1.6 });
    await tl.wait(900);
    if (tl.cancelled) return;

    /* 05 · revelation */
    pills[4].classList.add('on');
    log(CH4.part2.stages[4]);
    potion = potion || await this.race(this._potionFetch, 3200);
    if (!potion) potion = await this.race(this._potionFetch, 5000);   // give the model one last beat
    this._potion = potion || this.fallbackPotion(wish);

    if (this._potion) {
      const p = this._potion;
      const nameRow = el('div', 'mg-log-name');
      nameRow.innerHTML = `<span class="n">${esc(p.name)}</span><span class="s">${esc(p.subtitle)}</span>`;
      this.logEl.appendChild(nameRow);
      void nameRow.offsetWidth;
      nameRow.classList.add('on');
      this.audio.sfx('chime');
    }
    await tl.wait(1200);
  }

  flyIngredient(label, i) {
    const cv = this.cauldronCanvas.getBoundingClientRect();
    const wrap = this.cauldronWrap.getBoundingClientRect();
    if (!cv.width) return;
    const m = this.cauldron.mouth();
    /* the cauldron canvas fills the wrap, so canvas px == wrap px */
    const tx = (cv.left - wrap.left) + m.x;
    const ty = (cv.top - wrap.top) + m.y;

    const jar = el('div', 'mg-jar');
    jar.innerHTML = `${apothecaryJar({ size: 46 })}<span class="mg-jar-label">${esc(label)}</span>`;
    jar.style.setProperty('--tx', tx.toFixed(1) + 'px');
    jar.style.setProperty('--ty', ty.toFixed(1) + 'px');
    jar.style.left = '0px';
    jar.style.top = '0px';
    this.cauldronWrap.appendChild(jar);
    void jar.offsetWidth;
    jar.classList.add('fly');
    setTimeout(() => {
      jar.remove();
      this.cauldron.level = clamp(this.cauldron.level + .05);
      this.cauldron.glow = clamp(this.cauldron.glow + .06);
    }, 1050);
    /* a small splash where it lands */
    const rip = el('div', 'mg-splash');
    rip.style.left = tx + 'px';
    rip.style.top = ty + 'px';
    this.cauldronWrap.appendChild(rip);
    setTimeout(() => rip.remove(), 900);
  }

  startCauldron() {
    this.cauldron = new Cauldron(this.cauldronCanvas);
    this.cauldron.resize();
    this.cauldron.level = .30;
    this.cauldron.heat = 0;
    this.cauldron.glow = 0;
    this.cauldron.runes = 0;
    this.cauldron.setPotion({ color: '#1c3a72', secondaryColor: '#9fd7ff', visualEffect: 'blue_ember' });
    this._cauldronOn = true;
  }

  revealVial() {
    this.vial = new Vial(this.vialCanvas);
    this.vial.resize();
    this.vial.setPotion(this._potion || this.fallbackPotion('wish'));
    this.vial.fill = 0;
    const wrap = this.cauldronWrap.getBoundingClientRect();
    this.vialCanvas.style.setProperty('--rise', Math.max(40, wrap.height * .04) + 'px');
    this._vialOn = true;
    void this.vialCanvas.offsetWidth;
    this.vialCanvas.classList.add('on');
    const t0 = performance.now();
    const grow = () => {
      if (!this._vialOn) return;
      const k = clamp((performance.now() - t0) / 2200);
      this.vial.fill = ease.outCubic(k) * .86;
      requestAnimationFrame(grow);
    };
    grow();
  }

  /* ------------------------------------------------------------- archive */

  buildArchive(p) {
    const ings = p.ingredients.map(i =>
      `<li><b>${esc(i.name)}</b><span>${esc(i.symbolism)}</span></li>`).join('');

    this.archive.innerHTML = `
      <div class="mg-arch-bg" aria-hidden="true">${ledgerSheet({ w: 900, h: 760, lines: 26 })}</div>
      <div class="mg-arch-inner">
        <div class="mg-arch-head">${CH4.part2.archiveHead}</div>
        <div class="mg-arch-title">
          <h3 class="mg-arch-name">${esc(p.name)}</h3>
          <p class="mg-arch-sub">${esc(p.subtitle)}</p>
        </div>
        <p class="mg-arch-appearance">${esc(p.appearance)}</p>
        <div class="mg-arch-grid">
          <div class="mg-arch-cell">
            <h4>${CH4.part2.labels.classification}</h4>
            <p>${esc(p.classification)}</p>
          </div>
          <div class="mg-arch-cell">
            <h4>${CH4.part2.labels.properties}</h4>
            <p>${p.effects.map(esc).join(' · ')}</p>
          </div>
          <div class="mg-arch-cell wide">
            <h4>${CH4.part2.labels.ingredients}</h4>
            <ul class="mg-arch-ings">${ings}</ul>
          </div>
          <div class="mg-arch-cell wide">
            <h4>${CH4.part2.labels.message}</h4>
            <p class="mg-arch-ded">${esc(p.dedication)}</p>
          </div>
        </div>
        <div class="mg-arch-foot">
          <div class="mg-arch-for">
            <span class="k">${CH4.part2.brewedFor}</span>
            <span class="v">${esc(PROFILE.name)} · ${esc(PROFILE.magicName)}</span>
          </div>
          <div class="mg-arch-seal">${archiveSeal({ size: 92, label: 'M' })}</div>
          <div class="mg-arch-no">
            <span class="k">${CH4.part2.no}</span>
            <span class="v">${PROFILE.issueDateText}</span>
          </div>
        </div>
        <div class="mg-arch-success">
          ${CH4.part2.success.filter(Boolean).map(s => `<span>${esc(s)}</span>`).join('')}
        </div>
        <button class="mg-next" type="button">CONTINUE TO CHAPTER 05 <span>▸</span></button>
      </div>
    `;
  }

  async showArchive(tl) {
    const q = (s) => this.archive.querySelector(s);
    const beats = [
      [q('.mg-arch-head'), 0],
      [q('.mg-arch-title'), 260],
      [q('.mg-arch-appearance'), 520],
      [q('.mg-arch-grid'), 760],
      [q('.mg-arch-foot'), 1040],
      [q('.mg-arch-success'), 1320],
    ];
    beats.forEach(([n, d]) => {
      if (!n) return;
      n.style.opacity = '0';
      n.style.transform = 'translateY(10px)';
      n.style.transition = `opacity 1.1s var(--ease-out) ${d}ms, transform 1.1s var(--ease-out) ${d}ms`;
    });
    void this.archive.offsetWidth;
    beats.forEach(([n]) => { if (!n) return; n.style.opacity = '1'; n.style.transform = 'none'; });

    const seal = q('.mg-arch-seal');
    if (seal) {
      seal.style.opacity = '0';
      seal.style.transform = 'translateY(-26px) scale(1.5)';
      seal.style.transition = 'opacity .5s ease-out 1.4s, transform .9s cubic-bezier(.2,1.4,.3,1) 1.4s';
      void seal.offsetWidth;
      seal.style.opacity = '1';
      seal.style.transform = 'none';
      await tl.delay(1500, () => {
        this.audio.sfx('sealthud');
        this.archive.classList.add('stamped');
      });
    }
    await tl.wait(1900);
    this.audio.sfx('softchime');
  }

  /* ---------------------------------------------------------------- data */

  async fetchLetter(character, message) {
    try {
      const r = await fetch('/api/letter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ character, message, profile: promptProfile(PROFILE) }),
      });
      if (!r.ok) throw new Error('http ' + r.status);
      return await r.json();
    } catch (e) {
      return null;
    }
  }

  async fetchPotion(wish) {
    try {
      const r = await fetch('/api/potion', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ wish, profile: promptProfile(PROFILE) }),
      });
      if (!r.ok) throw new Error('http ' + r.status);
      const j = await r.json();
      return j.potion || null;
    } catch (e) {
      return null;
    }
  }

  /** resolve with the promise's value, or null after ms — without cancelling it */
  async race(promise, ms) {
    if (!promise) return null;
    let done = false;
    const v = await Promise.race([
      promise.then(x => { done = true; return x; }).catch(() => { done = true; return null; }),
      wait(ms).then(() => null),
    ]);
    if (!done && v == null) return null;
    return v;
  }

  fallbackPotion(wish) {
    /* same shape and palette the server falls back to; used only if the network
       is gone entirely, so the scene still completes */
    return {
      name: 'Aurelia Fortuna',
      subtitle: 'The Elixir of Unwritten Possibilities',
      classification: 'Experimental · Personal',
      color: '#D9A441',
      secondaryColor: '#F4D98B',
      visualEffect: 'golden_particles',
      appearance: '液态金子缓慢旋转，光在瓶壁上留下一圈不闭合的环。',
      ingredients: [
        { name: 'Phoenix Feather', symbolism: '重生与一再开始的勇气' },
        { name: 'Stardust', symbolism: '对未知世界的好奇' },
        { name: 'Moonflower', symbolism: '自由与内心的平静' },
      ],
      effects: ['鼓励探索', '象征创造的自由', '代表勇气'],
      dedication: '你最强的魔法，是你尚未创造出来的那个未来。',
    };
  }

  offlineLine(message) {
    return `你的那句话我已经收进档案了。\n\n成年不是把十七岁的你关上门，而是给他一把钥匙。你写下的每一个字，都会在以后某个需要它的夜里亮起来。`;
  }

  /* --------------------------------------------------------------- helpers */

  /** wait for a click on `btn`; resolves false on timeline cancel.
      `enabled()` gates the button (a disabled/empty form must not advance). */
  waitClick(tl, btn, enabled = () => true) {
    return new Promise((resolve) => {
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        btn.removeEventListener('click', onClick);
        tl._cleanups = tl._cleanups.filter(f => f !== cancel);
        resolve(ok);
      };
      const onClick = () => {
        if (!enabled()) {
          btn.classList.remove('nudge');
          void btn.offsetWidth;
          btn.classList.add('nudge');
          return;
        }
        done(true);
      };
      const cancel = () => done(false);
      btn.addEventListener('click', onClick);
      tl.onCancel(cancel);
    });
  }

  setView(n) {
    this._view = n;
    [this.view1, this.view2, this.view3, this.view4, this.view5].forEach((v, i) => {
      v.classList.toggle('active', i + 1 === n);
    });
  }

  reset() {
    this._cauldronOn = false;
    this._vialOn = false;
    this._potion = null;
    this._letterFetch = null;
    this._potionFetch = null;

    this.setView(1);
    this.notice.classList.remove('on');
    [...this.noticeBody.children].forEach(n => n.classList.remove('on'));
    this.card.classList.remove('on', 'sealing');
    this.sending.classList.remove('on');
    this.sending.querySelector('.mg-sending-inner').innerHTML = '';
    this.sealBtn.classList.remove('ready', 'nudge');
    this.diaryBody.innerHTML = '';
    this.continueBtn.classList.remove('on');
    this.diary.classList.remove('on');
    this.yours.classList.remove('on');
    this.tLines.innerHTML = '';
    this.logEl.innerHTML = '';
    [...this.stagesEl.children].forEach(n => n.classList.remove('on'));
    this.fireBtn.classList.remove('done');
    this.fireBtn.disabled = false;
    this.wishInput.disabled = false;
    this.wishInput.value = '';
    this.input.value = '';
    this.count.textContent = '0 / 200';
    this.count.classList.remove('over');
    this.counter.textContent = CH4.part1.counter;
    this.cauldronWrap.classList.remove('flash');
    this.cauldronWrap.querySelectorAll('.mg-jar,.mg-splash').forEach(n => n.remove());
    this.vialCanvas.classList.remove('on');
    this.archive.innerHTML = '';
    this.archive.classList.remove('stamped');
    this.archiveScroll.scrollTop = 0;
    this.p2.scrollTop = 0;
    if (this.cauldron) { this.cauldron.bubbles.length = 0; this.cauldron.sparks.length = 0; }
    this.cauldron = null;
    this.vial = null;
  }

  async leave(ms) {
    this._cauldronOn = false;
    this._vialOn = false;
    this._letterFetch = null;
    this._potionFetch = null;
    this._portraitStop?.(); this._portraitStop = null;
    this.diaryBody.innerHTML = '';
    this.archive.innerHTML = '';
    await super.leave(ms);
  }
}
