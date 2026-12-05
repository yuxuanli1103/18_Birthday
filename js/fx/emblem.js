/* emblem.js — vector marks that have to sit on parchment without a photo
   background: the four house crests and the Elder Wand. Everything is generated
   as SVG paths so it can be *drawn* — stroke-dashoffset — rather than faded in.

   All four crests keep the same class names (.hc-shield, .hc-snake,
   .hc-snake-hi, .hc-head, .hc-eye) so the draw-in animation in ch3.css works
   without knowing which house it is showing. */

import { HOUSES } from '../data/profile.js';

/* A path whose stroke can be animated by CSS (.draw-in uses dashoffset). */
const P = (d, extra = '') => `<path d="${d}" ${extra}/>`;

/* Per-house palette. `ink` is the heavy line, `hi` the highlight that redraws
   over it a beat later, `bright` the eye. */
const PALETTE = {
  slytherin: { fill: ['#1d8a58', '#0f5f3c', '#062a1c'], stroke: '#0e5136', edge: '#2f9d68', ink: '#0d3f2a', hi: '#9fe3bd' },
  gryffindor: { fill: ['#b3452f', '#7a2518', '#3d120c'], stroke: '#7d2a1a', edge: '#d97a52', ink: '#5a1b10', hi: '#ffc9a8' },
  ravenclaw: { fill: ['#3f6a9e', '#24456b', '#101f33'], stroke: '#2b4d75', edge: '#6f9ec9', ink: '#1d3450', hi: '#bcd8f2' },
  hufflepuff: { fill: ['#c99a3e', '#8a641f', '#4a350d'], stroke: '#8a641f', edge: '#e2bb62', ink: '#5e4415', hi: '#ffe3a3' },
};

/* The shield is shared; only the charge inside it changes. */
const SHIELD = 'M100 8 C 74 30 44 38 18 42 L18 122 C18 178 56 214 100 236 C144 214 182 178 182 122 L182 42 C156 38 126 30 100 8 Z';
const SHIELD_INNER = 'M100 22 C 79 40 53 47 31 50 L31 121 C31 170 63 201 100 220 C137 201 169 170 169 121 L169 50 C147 47 121 40 100 22 Z';

/* --- the four charges, each kept under ~420 units of path so the 420-unit
       dash animation never runs out of line mid-draw ------------------------ */

const CHARGES = {
  /* serpent coiling through the shield */
  slytherin: () => ({
    main: ['M74 84 C 100 66 136 76 136 100 C 136 124 92 122 76 144 C 60 166 84 184 116 180'],
    hi: ['M74 84 C 100 66 136 76 136 100 C 136 124 92 122 76 144 C 60 166 84 184 116 180'],
    head: ['M74 84 L 62 76', 'M62 76 L 54 70 M62 76 L 55 83', 'M74 84 C 70 90 68 94 70 98'],
    eyes: [{ x: 72, y: 86 }],
  }),

  /* lion's head, mane as a scalloped ring */
  gryffindor: () => ({
    main: [
      'M100 66 C 82 66 70 78 68 92 C 56 88 48 96 52 106 C 42 112 46 124 56 126 ' +
      'C 52 138 62 146 74 142 C 80 152 92 154 100 148 C 108 154 120 152 126 142 ' +
      'C 138 146 148 138 144 126 C 154 124 158 112 148 106 C 152 96 144 88 132 92 ' +
      'C 130 78 118 66 100 66 Z',
    ],
    hi: ['M100 82 C 88 82 80 92 82 104 C 84 118 92 126 100 126 C 108 126 116 118 118 104 C 120 92 112 82 100 82 Z'],
    head: [
      'M90 100 L 96 102', 'M110 100 L 104 102',
      'M100 108 L 94 116 L 100 118 L 106 116 Z',
      'M100 118 L 100 124 M96 122 C 98 126 102 126 104 122',
    ],
    eyes: [{ x: 92, y: 101 }, { x: 108, y: 101 }],
  }),

  /* eagle with spread wings */
  ravenclaw: () => ({
    main: [
      'M100 96 C 82 92 60 82 34 62 C 40 84 52 102 70 112 ' +
      'C 56 112 44 108 30 100 C 38 118 54 130 74 134 ' +
      'M100 96 C 118 92 140 82 166 62 C 160 84 148 102 130 112 ' +
      'C 144 112 156 108 170 100 C 162 118 146 130 126 134',
    ],
    hi: ['M100 88 C 94 106 94 128 100 150 C 106 128 106 106 100 88 Z'],
    head: [
      'M100 86 L 100 74',
      'M100 74 L 108 80 L 100 84 Z',
      'M92 140 L 100 152 L 108 140',
      'M88 148 L 100 158 L 112 148',
    ],
    eyes: [{ x: 96, y: 79 }],
  }),

  /* badger head, front view, with the two dark facial stripes */
  hufflepuff: () => ({
    main: [
      'M100 74 C 76 74 60 92 62 114 C 64 136 80 150 100 150 ' +
      'C 120 150 136 136 138 114 C 140 92 124 74 100 74 Z',
    ],
    hi: ['M84 80 C 82 100 82 126 84 146', 'M116 80 C 118 100 118 126 116 146'],
    head: [
      'M100 112 C 94 112 90 118 92 124 C 94 130 100 132 100 132 ' +
      'C 100 132 106 130 108 124 C 110 118 106 112 100 112 Z',
      'M100 126 L 100 132 M94 128 L 106 128',
    ],
    eyes: [{ x: 88, y: 106 }, { x: 112, y: 106 }],
  }),
};

/** A house crest: a shield with that house's charge inside it. */
export function houseCrest({ size = 200, cls = '', id = 'sw', house = 'slytherin' } = {}) {
  const key = CHARGES[house] ? house : 'slytherin';
  const pal = PALETTE[key];
  const charge = CHARGES[key]();
  const label = (HOUSES[key]?.name) || 'Hogwarts';
  const [f0, f1, f2] = pal.fill;

  return `<svg class="house-crest ${cls}" viewBox="0 0 200 244" width="${size}" height="${size * 1.22}"
      fill="none" stroke-linecap="round" stroke-linejoin="round" aria-label="${label}">
    <defs>
      <linearGradient id="${id}-fill" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${f0}" stop-opacity=".20"/>
        <stop offset=".55" stop-color="${f1}" stop-opacity=".30"/>
        <stop offset="1" stop-color="${f2}" stop-opacity=".42"/>
      </linearGradient>
    </defs>
    <g class="hc-shield">
      ${P(SHIELD, `fill="url(#${id}-fill)" stroke="${pal.stroke}" stroke-width="2.4"`)}
      ${P(SHIELD_INNER, `stroke="${pal.edge}" stroke-width=".9" opacity=".55"`)}
    </g>
    <g class="hc-snake" stroke="${pal.ink}" stroke-width="9">
      ${charge.main.map(d => P(d)).join('')}
    </g>
    <g class="hc-snake-hi" stroke="${pal.hi}" stroke-width="2.8" opacity=".9">
      ${charge.hi.map(d => P(d)).join('')}
    </g>
    <g class="hc-head" stroke="${pal.ink}" stroke-width="3">
      ${charge.head.map(d => P(d)).join('')}
    </g>
    ${charge.eyes.map(e => `<circle class="hc-eye" cx="${e.x}" cy="${e.y}" r="2.1" fill="${pal.hi}" stroke="none"/>`).join('')}
  </svg>`;
}

/** The Elder Wand: a long taper with knuckled nodes along its length. */
export function elderWand({ width = 300, cls = '', id = 'ew' } = {}) {
  // sample a width profile along the shaft; nodes are local bulges
  const L = 300, N = 74;
  const top = [], bot = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const base = 2.1 + 5.6 * Math.pow(1 - t, .78);      // tapers toward the tip
    const node = Math.max(0,
      .34 * Math.exp(-Math.pow((t - .18) / .035, 2)) +
      .46 * Math.exp(-Math.pow((t - .34) / .030, 2)) +
      .30 * Math.exp(-Math.pow((t - .52) / .026, 2)) +
      .22 * Math.exp(-Math.pow((t - .68) / .022, 2)) +
      .16 * Math.exp(-Math.pow((t - .82) / .020, 2)));
    const w = base * (1 + node);
    const x = t * L;
    // a very slight sag so it reads as a hand-carved branch, not a cylinder
    const y = 26 + Math.sin(t * 3.1) * 2.6 + t * 3.4;
    top.push([x, y - w]); bot.push([x, y + w]);
  }
  const d = [
    ...top.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`),
    ...bot.reverse().map(p => `L${p[0].toFixed(1)} ${p[1].toFixed(1)}`),
    'Z',
  ].join(' ');

  return `<svg class="elder-wand ${cls}" viewBox="0 0 ${L} 56" width="${width}" height="${width * 56 / L}"
      aria-label="Wand">
    <defs>
      <linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#f7e6c2"/>
        <stop offset=".34" stop-color="#c9a86a"/>
        <stop offset=".62" stop-color="#7b5a2c"/>
        <stop offset="1" stop-color="#3a2713"/>
      </linearGradient>
    </defs>
    <path class="ew-body" d="${d}" fill="url(#${id}-g)" stroke="#2a1a0b" stroke-width=".9"/>
    <path class="ew-hi" d="M6 26.5 L 292 21" stroke="#fff3d4" stroke-width=".8" opacity=".5" fill="none"/>
  </svg>`;
}
