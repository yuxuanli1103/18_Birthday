/* crest.js — the Ministry crest, drawn as inline SVG so it scales to any size
   and can be stroked on (drawn) rather than faded in.
   The mark: a shield, an hourglass — the Ministry's own glyph for time turned
   upside down — and a ring of stars for the departments. */

export function ministryCrest({ size = 220, cls = '', stroke = '#c9a24a' } = {}) {
  const s = size;
  return `<svg class="crest ${cls}" viewBox="0 0 240 276" width="${s}" height="${s * 276 / 240}"
     fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
    <g class="crest-draw">
      <path d="M120 10 C 86 36 48 42 24 46 L24 132 C24 192 70 236 120 262
               C170 236 216 192 216 132 L216 46 C192 42 154 36 120 10 Z"
            stroke-width="1.8"/>
      <path d="M120 26 C 94 46 64 52 40 56 L40 133 C40 184 78 221 120 245
               C162 221 200 184 200 133 L200 56 C176 52 146 46 120 26 Z"
            stroke-width=".7" opacity=".55"/>
    </g>
    <g class="crest-mark" stroke-width="1.6">
      <path d="M92 86 L148 86 L120 132 Z"/>
      <path d="M92 182 L148 182 L120 136 Z"/>
      <path d="M120 86 L120 182" stroke-width=".8" opacity=".6"/>
      <path d="M104 100 L136 100 M104 168 L136 168" stroke-width=".7" opacity=".45"/>
      <circle cx="120" cy="134" r="4.4" fill="${stroke}" stroke="none"/>
      <circle cx="120" cy="134" r="9" stroke-width=".7" opacity=".5"/>
    </g>
    <g class="crest-stars" stroke="none" fill="${stroke}">
      <path d="M120 46 l2.4 6.2 6.2 2.4 -6.2 2.4 -2.4 6.2 -2.4 -6.2 -6.2 -2.4 6.2 -2.4 Z" opacity=".9"/>
      <path d="M60 120 l1.6 4.2 4.2 1.6 -4.2 1.6 -1.6 4.2 -1.6 -4.2 -4.2 -1.6 4.2 -1.6 Z" opacity=".55"/>
      <path d="M180 120 l1.6 4.2 4.2 1.6 -4.2 1.6 -1.6 4.2 -1.6 -4.2 -4.2 -1.6 4.2 -1.6 Z" opacity=".55"/>
      <path d="M120 226 l1.4 3.8 3.8 1.4 -3.8 1.4 -1.4 3.8 -1.4 -3.8 -3.8 -1.4 3.8 -1.4 Z" opacity=".5"/>
    </g>
  </svg>`;
}

/** the wax seal: a deep-red disc with the crest pressed into it */
export function waxSeal({ size = 132 } = {}) {
  return `<svg class="wax" viewBox="0 0 200 200" width="${size}" height="${size}" aria-hidden="true">
    <defs>
      <radialGradient id="waxG" cx="38%" cy="30%" r="78%">
        <stop offset="0" stop-color="#c0402c"/>
        <stop offset=".45" stop-color="#8f1d16"/>
        <stop offset=".82" stop-color="#5d0f0b"/>
        <stop offset="1" stop-color="#3a0805"/>
      </radialGradient>
      <filter id="waxN" x="-20%" y="-20%" width="140%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="3" seed="7" result="n"/>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/>
      </filter>
    </defs>
    <g filter="url(#waxN)">
      <path d="M100 12 c 14 8 20 2 33 7 12 5 16 14 27 20 11 7 8 18 13 28 5 10 -2 20 1 31 3 12 -8 20 -14 28 -6 9 -14 12 -25 15 -10 3 -16 12 -27 12 -12 0 -18 -8 -28 -11 -11 -3 -19 -7 -25 -15 -6 -9 -17 -16 -14 -28 3 -11 -4 -21 1 -31 5 -10 2 -21 13 -28 11 -6 15 -15 27 -20 13 -5 19 1 33 -7 Z"
            fill="url(#waxG)"/>
    </g>
    <!-- the stamp is pressed: the crest sits in a shallow well, dark below,
         catching the light above. Emboss = two offset copies, not a blur. -->
    <g opacity=".55">
      <path d="M100 46 c -9 9 -17 10 -23 11 l0 26 c 0 22 10 40 23 49 13 -9 23 -27 23 -49 l0 -26 c -6 -1 -14 -2 -23 -11 Z"
            fill="none" stroke="#2b0503" stroke-width="4.6" stroke-linejoin="round"
            transform="translate(1.1 1.4) scale(.80) translate(25 25)"/>
    </g>
    <g>
      <path d="M100 46 c -9 9 -17 10 -23 11 l0 26 c 0 22 10 40 23 49 13 -9 23 -27 23 -49 l0 -26 c -6 -1 -14 -2 -23 -11 Z"
            fill="none" stroke="#4a0d09" stroke-width="3.4" stroke-linejoin="round"
            transform="scale(.80) translate(25 25)"/>
      <path d="M100 46 c -9 9 -17 10 -23 11 l0 26 c 0 22 10 40 23 49 13 -9 23 -27 23 -49 l0 -26 c -6 -1 -14 -2 -23 -11 Z"
            fill="none" stroke="#f0bfae" stroke-width="1.5" stroke-linejoin="round" opacity=".5"
            transform="translate(-1 -.9) scale(.80) translate(25 25)"/>
      <g transform="scale(.80) translate(25 25)" fill="none" stroke="#4a0d09" stroke-width="2.6" stroke-linejoin="round" opacity=".9">
        <path d="M80 66 L120 66 L100 99 Z"/>
        <path d="M80 136 L120 136 L100 103 Z"/>
      </g>
      <circle cx="100" cy="44" r="4.2" fill="#f0bfae" opacity=".38"/>
    </g>
    <!-- light from the upper left: a specular arc, then a shadow crescent -->
    <path d="M100 20 a 84 84 0 0 1 54 22 a 88 88 0 0 0 -54 -16 a 80 80 0 0 0 -50 18 a 78 78 0 0 1 50 -24 Z"
          fill="#ffd9cb" opacity=".30"/>
    <path d="M24 108 a 82 82 0 0 0 52 74 a 96 96 0 0 1 -36 -74 Z" fill="#2b0503" opacity=".26"/>
    <circle cx="100" cy="100" r="66" fill="none" stroke="#3a0805" stroke-width="2" opacity=".45"/>
    <circle cx="100" cy="100" r="60" fill="none" stroke="#e0a395" stroke-width="1.1" opacity=".30"/>
  </svg>`;
}
