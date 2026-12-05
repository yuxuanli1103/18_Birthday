/* archive.js — the paper objects of CHAPTER 04.
   The Ministry documents have width and depth; these marks have to read as
   *quires* — ruled paper, torn edges, red wax, ink that has been sitting in a
   drawer since 1997. All procedural SVG so nothing has to be downloaded and
   nothing can be mis-cropped on a narrow screen. */

/** A sheet torn from a ledger: deckle edge, faint rules, a red margin. */
export function ledgerSheet({ w = 640, h = 420, lines = 14, cls = '' } = {}) {
  const rule = [];
  for (let i = 0; i < lines; i++) {
    const y = 74 + i * ((h - 108) / lines);
    rule.push(`<line x1="46" y1="${y.toFixed(1)}" x2="${w - 34}" y2="${y.toFixed(1)}"/>`);
  }
  return `<svg class="ledger ${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">
    <defs>
      <linearGradient id="led-p" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#f4e9cd"/><stop offset=".55" stop-color="#eadcba"/>
        <stop offset="1" stop-color="#dccaa2"/>
      </linearGradient>
      <filter id="led-n" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="11"/>
        <feColorMatrix type="saturate" values="0"/>
        <feComponentTransfer><feFuncA type="linear" slope=".07"/></feComponentTransfer>
      </filter>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#led-p)"/>
    <rect width="${w}" height="${h}" filter="url(#led-n)" opacity=".55"/>
    <g stroke="#8a6a3c" stroke-width=".7" opacity=".30">${rule.join('')}</g>
    <line x1="34" y1="0" x2="34" y2="${h}" stroke="#a33a2c" stroke-width="1" opacity=".42"/>
    <line x1="40" y1="0" x2="40" y2="${h}" stroke="#a33a2c" stroke-width=".5" opacity=".22"/>
    <line x1="0" y1="56" x2="${w}" y2="56" stroke="#8a6a3c" stroke-width=".8" opacity=".34"/>
  </svg>`;
}

/** The red seal used by the archive drawers and, later, by the potion card. */
export function archiveSeal({ size = 84, label = 'M', cls = '' } = {}) {
  return `<svg class="arc-seal ${cls}" viewBox="0 0 120 120" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <radialGradient id="arc-w" cx="36%" cy="28%" r="80%">
        <stop offset="0" stop-color="#c34a35"/><stop offset=".5" stop-color="#8f2119"/>
        <stop offset="1" stop-color="#4c0b08"/>
      </radialGradient>
    </defs>
    <path d="M60 6 c10 5 15 2 24 6 9 4 11 11 18 16 7 5 5 13 7 21 2 8 -3 14 -2 22 1 8 -7 12 -12 18 -5 6 -11 8 -19 10 -8 2 -12 8 -20 8 -9 0 -13 -6 -21 -8 -8 -2 -14 -5 -19 -11 -5 -6 -13 -10 -12 -18 1 -8 -4 -14 -2 -22 2 -8 0 -16 7 -21 7 -5 9 -12 18 -16 9 -4 14 -1 24 -5 Z"
          fill="url(#arc-w)"/>
    <circle cx="60" cy="60" r="34" fill="none" stroke="#4a0d09" stroke-width="1.4" opacity=".55"/>
    <circle cx="60" cy="60" r="30" fill="none" stroke="#f0bfae" stroke-width=".7" opacity=".28"/>
    <text x="60" y="60" text-anchor="middle" dominant-baseline="central"
          font-family="Cinzel, serif" font-size="30" fill="#3f0a07" opacity=".72"
          letter-spacing="1">${label}</text>
  </svg>`;
}

/** A folded corner + fold shadow, drawn over the top-right of a sheet. */
export const foldedCorner = `<svg class="fold" viewBox="0 0 60 60" aria-hidden="true">
  <path d="M60 0 L60 44 C42 40 20 34 0 0 Z" fill="#cfbb93" opacity=".92"/>
  <path d="M60 44 C42 40 20 34 0 0" fill="none" stroke="#8a6a3c" stroke-width=".8" opacity=".5"/>
  <path d="M60 0 L0 0 L60 44 Z" fill="#fff6dd" opacity=".35"/>
</svg>`;

/** The quill: a barbs silhouette with a split rachis, used while "writing". */
export function featherQuill({ width = 120, cls = '' } = {}) {
  return `<svg class="quill ${cls}" viewBox="0 0 60 200" width="${width}" height="${width * 200 / 60}" aria-hidden="true">
    <defs>
      <linearGradient id="q-g" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#fbf3de"/><stop offset=".5" stop-color="#e6d6b2"/>
        <stop offset="1" stop-color="#b9a377"/>
      </linearGradient>
    </defs>
    <path d="M30 6 C 44 34 52 66 50 104 C 48 140 40 168 32 186 L 28 186 C 20 168 12 140 10 104 C 8 66 16 34 30 6 Z"
          fill="url(#q-g)" stroke="#8a7448" stroke-width=".7"/>
    <path d="M30 10 L30 188" stroke="#8a7448" stroke-width="1.1" opacity=".75"/>
    <g stroke="#9c8660" stroke-width=".5" opacity=".45">
      <path d="M30 34 L46 44 M30 56 L48 68 M30 78 L49 92 M30 100 L48 116 M30 122 L45 140 M30 144 L40 162"/>
      <path d="M30 34 L14 44 M30 56 L12 68 M30 78 L11 92 M30 100 L12 116 M30 122 L15 140 M30 144 L20 162"/>
    </g>
    <path d="M30 188 L27 198 L33 198 Z" fill="#3a2a16"/>
  </svg>`;
}

/** An apothecary jar, used as a silhouette while ingredients fly in. */
export function apothecaryJar({ size = 54, cls = '' } = {}) {
  return `<svg class="jar ${cls}" viewBox="0 0 60 84" width="${size}" height="${size * 84 / 60}" aria-hidden="true">
    <path d="M22 4 h16 v8 h-16 Z" fill="#6d5533"/>
    <path d="M18 12 h24 v6 c10 6 14 16 14 34 0 18 -6 26 -26 26 S4 70 4 52 c0 -18 4 -28 14 -34 Z"
          fill="rgba(200,230,255,.10)" stroke="#b7c6cf" stroke-width="1.1" opacity=".8"/>
    <path d="M8 48 c8 -4 16 4 22 0 s14 -6 22 -2 v14 c0 12 -6 20 -22 20 S8 74 8 62 Z"
          fill="currentColor" opacity=".55"/>
  </svg>`;
}
