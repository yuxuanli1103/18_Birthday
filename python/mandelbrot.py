#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
PROJECT 18.0 — CHAPTER 01, the companion piece.

The browser chapter renders the same idea on a GPU. This file is the
"math first" version asked for in the brief: the Mandelbrot set is computed
with NumPy on a **complex matrix**, one iteration at a time — no per-pixel
Python loop — and the iteration count is mapped onto a gradient palette.

Then the view zooms toward the origin. Each level multiplies the scale by a
constant (the classic dive into the seahorse valley), and after exactly 18
levels the image freezes and a cloud of tiny particles assembles the numeral
18 in the centre.

Frames are written straight from NumPy arrays with Pillow, so the only
dependencies are numpy and pillow. Matplotlib is deliberately not used: it
turns every frame into an order of magnitude more work and nothing here
needs axes.

    python3 mandelbrot.py                  # 18 levels → python/frames/*.png
    python3 mandelbrot.py --gif            # …and python/frames/mandelbrot.gif
    python3 mandelbrot.py --still          # a single frame, no animation
    python3 mandelbrot.py --levels 6 --size 480x300   # a quick test run

The maths, in three lines:

    C = X + iY               (a complex matrix covering the viewport)
    Z₀ = 0,  Zₙ₊₁ = Zₙ² + C  (escape when |Z| > 2)
    colour = palette(n)      (n = iteration count at escape)

Everything else is presentation.
"""

from __future__ import annotations

import argparse
import math
import os
import sys

import numpy as np
from PIL import Image

# --------------------------------------------------------------------------
# Palette
# --------------------------------------------------------------------------

# A gradient is a short list of anchor colours; iteration counts map linearly
# onto it with a cosine ease so the bands never step. The same five anchors
# drive css/ch1.css, so the Python still and the browser's first frame read
# as the same object.
GRADIENT = [
    (4, 8, 28),        # deep space
    (18, 46, 96),      # midnight blue
    (46, 120, 168),    # cold cyan
    (198, 168, 96),    # old gold
    (255, 246, 214),   # bone white
]


def palette(t):
    """Map t ∈ [0, 1] (any shape) onto the gradient → uint8 RGB (…, 3)."""
    t = np.clip(np.asarray(t, dtype=np.float32), 0.0, 1.0)
    n = len(GRADIENT) - 1
    pos = t * n
    i = np.minimum(pos.astype(np.int32), n - 1)
    f = pos - i                              # 0..1 within the segment
    f = 0.5 - 0.5 * np.cos(f * math.pi)      # eased, so no visible bands

    anchors = np.array(GRADIENT, dtype=np.float32)
    lo = anchors[i]
    hi = anchors[i + 1]
    rgb = lo + (hi - lo) * f[..., None]
    return np.clip(rgb, 0, 255).astype(np.uint8)


# --------------------------------------------------------------------------
# The fractal
# --------------------------------------------------------------------------

def mandelbrot(width, height, centre=0j, scale=3.2, max_iter=320, bailout=4.0):
    """Escape-time field for the viewport, as smooth iteration counts.

    `scale` is the viewport's width in the complex plane: 3.2 fits the whole
    set, and each zoom level multiplies it by ~0.42.

    The result is *smooth*: n + 1 - log2(log|Z|). Plain integer escape counts
    produce visible concentric banding; this removes it.
    """
    # ---- the complex matrix -------------------------------------------
    # One broadcast builds C = X + iY for every pixel at once. This is the
    # part the brief asks for — the iteration is a matrix operation, not a
    # Python loop over pixels.
    aspect = width / height
    x = np.linspace(-scale * aspect / 2, scale * aspect / 2, width)
    y = np.linspace(-scale / 2, scale / 2, height)
    C = (x[None, :] + centre.real) + 1j * (y[:, None] + centre.imag)
    # complex128, not complex64: after ~14 zoom levels the viewport is only
    # ~1e-7 wide, which is the mantissa of a single-precision float.
    C = C.astype(np.complex128)

    Z = np.zeros_like(C)
    alive = np.ones(C.shape, dtype=bool)      # still inside the bailout radius
    smooth = np.zeros(C.shape, dtype=np.float32)
    log2 = math.log(2.0)

    for n in range(max_iter):
        # iterate only where it still matters — the interior would double
        # the work for a colour it already has
        idx = np.nonzero(alive)
        z = Z[idx]
        z = z * z + C[idx]
        Z[idx] = z

        mag2 = z.real * z.real + z.imag * z.imag
        escaped = mag2 > bailout
        if escaped.any():
            j = (idx[0][escaped], idx[1][escaped])
            mag = np.sqrt(mag2[escaped])
            smooth[j] = n + 1 - np.log(np.log(np.maximum(mag, 1.0001))) / log2
            alive[j] = False

        if not alive.any():
            break

    smooth[alive] = max_iter        # inside the set
    return smooth


def render(width, height, centre, scale, max_iter, hue_shift=0.0, sky=None,
           bands=2.4):
    """Escape field → RGB frame (uint8, H×W×3).

    `hue_shift` slides the palette at every zoom level. The brief asks that
    the pattern keeps changing colour while it dives; since the colour is a
    position on a gradient, moving the position is enough.

    Two things matter for the colour to be usable:

    * A linear map n / max_iter is useless in practice — nearly every pixel
      outside the set escapes within a handful of steps, so the frame lands
      in the first few percent of the gradient and reads as black. The log
      map spreads those small counts across the palette.
    * The palette is then walked `bands` times back and forth (a triangle
      wave, so there is no seam where bone white would jump to deep space).
      One traversal of the gradient gives two or three visible contour rings
      per level; several give the layered, luminous look of the browser
      chapter and keep the detail legible as the frame empties out.
    """
    field = mandelbrot(width, height, centre, scale, max_iter)
    inside = field >= max_iter

    t = np.log1p(field) / np.log1p(max_iter)
    u = (t * bands + hue_shift) % 2.0
    t = np.where(u > 1.0, 2.0 - u, u)
    # the interior of the set is always deep space. Shifting it with the
    # palette would give every deep level a bright, washed-out background —
    # the filaments only glow when they sit on black.
    t = np.where(inside, 0.0, t)
    rgb = palette(t)

    if sky is not None:
        # screen the star field in. A multiply would have been the obvious
        # choice, but the sky is almost black almost everywhere, so it would
        # flatten the fractal to black along with it.
        f = rgb.astype(np.float32)
        s = sky.astype(np.float32)
        rgb = np.clip(255.0 - (255.0 - f) * (255.0 - s) / 255.0,
                      0, 255).astype(np.uint8)

    return rgb


# --------------------------------------------------------------------------
# Star field
# --------------------------------------------------------------------------

def starfield(width, height, seed=18):
    """A cheap night sky: a slow vertical fade plus scattered stars.

    The brief's reference photo is the Draco constellation, which is not in
    the repository, so this draws an equivalent sky procedurally — the same
    approach the browser chapter takes.
    """
    rng = np.random.default_rng(seed)
    y = np.linspace(0, 1, height, dtype=np.float32)[:, None]
    sky = np.zeros((height, width, 3), dtype=np.float32)
    sky[..., 0] = 5.1 + (1 - y) * 1.0
    sky[..., 1] = 6.1 + (1 - y) * 2.6
    sky[..., 2] = 13.3 + (1 - y) * 7.6

    count = max(400, width * height // 900)
    ix = rng.integers(0, width, count)
    iy = rng.integers(0, height, count)
    bright = (rng.random(count) ** 2.4) * 220
    for ch, k in enumerate((0.86, 0.93, 1.0)):
        np.add.at(sky[..., ch], (iy, ix), bright * k)

    return np.clip(sky, 0, 255).astype(np.uint8)


# --------------------------------------------------------------------------
# The numeral, assembled from particles
# --------------------------------------------------------------------------

def glyph_targets(width, height, count, seed=18):
    """Sample points from an analytic "18": a bar with a flag, then two rings.

    Analytic shapes rather than a hand-drawn mask, because they cannot go
    lopsided when the viewport changes aspect.
    """
    rng = np.random.default_rng(seed)
    h = height * 0.44
    bar_w = h * 0.20
    gap = h * 0.42

    # "1" — a vertical bar, a flag at the top-left, a foot at the bottom
    one_cx = width / 2 - gap / 2 - h * 0.20
    # "8" — two stacked rings
    eight_cx = width / 2 + gap / 2 + h * 0.10
    eight_cy = height / 2

    n1 = count // 2
    n8 = count - n1

    # --- the 1 ---
    bar = np.column_stack([
        one_cx + rng.uniform(-bar_w / 2, bar_w / 2, n1 // 2),
        rng.uniform(height / 2 - h / 2, height / 2 + h / 2, n1 // 2),
    ])
    flag_n = n1 // 4
    f_t = rng.uniform(0, 1, flag_n)
    flag = np.column_stack([
        one_cx + rng.uniform(-bar_w / 2, bar_w / 2, flag_n) - h * 0.13 * (1 - f_t),
        height / 2 - h / 2 + f_t * h * 0.30,
    ])
    foot_n = n1 - n1 // 2 - flag_n
    foot = np.column_stack([
        one_cx + rng.uniform(-h * 0.20, h * 0.20, foot_n),
        height / 2 + h / 2 - rng.uniform(0, h * 0.055, foot_n),
    ])
    one = np.vstack([bar, flag, foot])

    # --- the 8: two annuli, sampled on the ring with a little radial jitter ---
    r_out = h * 0.245
    r_in = h * 0.135
    upper = np.column_stack([
        eight_cx + rng.uniform(-1, 1, n8 // 2),
        eight_cy - h * 0.235 + rng.uniform(-1, 1, n8 // 2),
    ])
    lower = np.column_stack([
        eight_cx + rng.uniform(-1, 1, n8 - n8 // 2),
        eight_cy + h * 0.235 + rng.uniform(-1, 1, n8 - n8 // 2),
    ])
    eight = np.vstack([upper, lower])

    # project the square samples onto the ring interior: keep points that fall
    # between the two radii, resample the rest
    def to_ring(pts, cy):
        dx = pts[:, 0] - eight_cx
        dy = pts[:, 1] - cy
        d = np.hypot(dx, dy) + 1e-6
        rr = rng.uniform(r_in, r_out, len(pts))
        return np.column_stack([eight_cx + dx / d * rr, cy + dy / d * rr])

    half = n8 // 2
    eight = np.vstack([
        to_ring(eight[:half], eight_cy - h * 0.235),
        to_ring(eight[half:], eight_cy + h * 0.235),
    ])

    return np.vstack([one, eight]).astype(np.float32)


def burst_points(width, height, count, seed=25):
    """Where the particles start before they fly into place: a wide ring."""
    rng = np.random.default_rng(seed)
    a = rng.random(count) * math.tau
    r = max(width, height) * (0.55 + rng.random(count) * 0.55)
    x = width / 2 + np.cos(a) * r
    y = height / 2 + np.sin(a) * r * 0.72
    return np.stack([x, y], axis=1)


def splat(frame, points, color=(255, 236, 176), bloom=0.30):
    """Additively stamp particles (core + one-pixel halo) onto an RGB frame."""
    h, w = frame.shape[:2]
    img = frame.astype(np.float32)
    core = np.array(color, dtype=np.float32)

    px = np.clip(np.round(points[:, 0]).astype(np.int32), 0, w - 1)
    py = np.clip(np.round(points[:, 1]).astype(np.int32), 0, h - 1)
    for ch in range(3):
        np.add.at(img[..., ch], (py, px), core[ch] * 0.92)

    if bloom > 0:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1),
                       (1, 1), (-1, -1), (1, -1), (-1, 1)):
            bx = np.clip(px + dx, 0, w - 1)
            by = np.clip(py + dy, 0, h - 1)
            for ch in range(3):
                np.add.at(img[..., ch], (by, bx), core[ch] * bloom * 0.25)

    return np.clip(img, 0, 255).astype(np.uint8)


def darken(frame, amount=0.74, tint=(5, 6, 13)):
    """Push a frame toward deep space.

    The 18th level is by far the brightest frame in the sequence — at that
    depth the viewport sits full of gold filaments — and gold-on-gold makes
    the particle numeral unreadable. Dimming it also gives the freeze the
    feel of the lights going down for the last beat.
    """
    f = frame.astype(np.float32) * (1.0 - amount)
    f += np.array(tint, dtype=np.float32) * amount
    return np.clip(f, 0, 255).astype(np.uint8)


def vignette(frame, strength=0.55):
    """Darken the corners so the numeral owns the centre of the frame."""
    h, w = frame.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = (x - w / 2) / (w / 2)
    dy = (y - h / 2) / (h / 2)
    r = np.sqrt(dx * dx + dy * dy) / math.sqrt(2.0)
    mask = np.clip(1.0 - r * r * strength, 0.0, 1.0)[..., None]
    return np.clip(frame.astype(np.float32) * mask, 0, 255).astype(np.uint8)


def assemble(frame, count, t, seed=18):
    """One frame of the assembly. t: 0 = scattered, 1 = in place."""
    h, w = frame.shape[:2]
    target = glyph_targets(w, h, count, seed)
    start = burst_points(w, h, count, seed + 7)

    e = 1 - (1 - np.clip(t, 0, 1)) ** 3      # ease-out: fast in, soft landing
    pts = start + (target - start) * e

    # a small orbital curl on approach, so the flight is not a straight line
    curl = math.sin(e * math.pi) * (1 - e) * 70
    pts[:, 1] += np.sin(np.linspace(0, math.tau, count) + e * 3) * curl

    return splat(frame, pts, bloom=0.30 * e)


# --------------------------------------------------------------------------
# The zoom
# --------------------------------------------------------------------------

# The classic dive into the seahorse valley: the zoom centre sits on a
# self-similar filament of the set, so every level has new detail. The camera
# opens on the origin — the whole set, centred at 0+0i — and glides onto this
# point over the first few layers before it starts pure magnification.
DIVE_CENTRE = complex(-0.743643887037151, 0.131825904205330)
OPEN_SCALE = 3.2
ZOOM_RATIO = 0.42


def zoom_frames(width, height, levels=18, hold=3, assemble_frames=24,
                particles=2600, seed=18):
    """Yield (rgb, label) for the whole sequence.

    `levels` rendered frames, each repeated `hold` times, then
    `assemble_frames` frames of particles converging on the frozen last
    level, then the still "18".
    """
    sky = starfield(width, height, seed)

    frozen = None
    for level in range(levels):
        k = level / max(1, levels - 1)
        # the first three layers glide the camera from the origin onto the
        # dive point; after that it is a pure magnification
        e = min(1.0, level / 3.0)
        centre = complex(-0.5 + (DIVE_CENTRE.real + 0.5) * e,
                         DIVE_CENTRE.imag * e)
        # exponential dive: each level is a fixed *ratio* deeper, which is
        # what makes a zoom feel infinite instead of merely linear
        scale = OPEN_SCALE * (ZOOM_RATIO ** level)
        # more iterations per pixel as the detail gets finer
        max_iter = 200 + level * 120
        rgb = render(width, height, centre, scale, max_iter, level * 0.05,
                     sky)
        frozen = rgb
        for _ in range(hold):
            yield rgb, f"zoom {level + 1:02d}/{levels}"

    # ---- the freeze: the last zoom level holds, then the particles come --
    # `frozen` is the 18th level itself, dimmed and vignetted so the gold
    # numeral reads against it — no cut at the moment of the freeze, the
    # frame simply stops moving and the lights come down.
    stage = vignette(darken(frozen, 0.90), 0.75)
    for i in range(assemble_frames):
        yield assemble(stage, particles, (i + 1) / assemble_frames, seed), \
            "assembling 18"

    final = assemble(stage, particles, 1.0, seed)
    for _ in range(3):
        yield final, "18"



# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------

def parse_size(s):
    w, h = s.lower().split("x")
    return int(w), int(h)


def main(argv):
    ap = argparse.ArgumentParser(description="NumPy Mandelbrot zoom → 18")
    ap.add_argument("--levels", type=int, default=18,
                    help="number of zoom levels (the brief says 18)")
    ap.add_argument("--size", type=parse_size, default=(880, 550))
    ap.add_argument("--hold", type=int, default=3, help="frames per level")
    ap.add_argument("--particles", type=int, default=2600)
    ap.add_argument("--out", default=os.path.join("python", "frames"))
    ap.add_argument("--gif", action="store_true")
    ap.add_argument("--still", action="store_true", help="one frame, no animation")
    args = ap.parse_args(argv)

    w, h = args.size
    os.makedirs(args.out, exist_ok=True)

    if args.still:
        # the opening view: the whole set, centred on the origin
        img = render(w, h, 0j, OPEN_SCALE, 320, 0.0, starfield(w, h))
        path = os.path.join(args.out, "still.png")
        Image.fromarray(img).save(path)
        print(f"wrote {path}")
        return 0

    frames = []
    total = 0
    expected = args.levels * args.hold + 24 + 3   # levels + assemble + hold
    for rgb, label in zoom_frames(
        w, h, levels=args.levels, hold=args.hold,
        particles=args.particles,
    ):
        Image.fromarray(rgb).save(os.path.join(args.out, f"{total:04d}.png"))
        if args.gif:
            frames.append(Image.fromarray(rgb).convert("P", palette=Image.ADAPTIVE))
        total += 1
        print(f"\r{label:<18} frame {total}/{expected}",
              end="", flush=True)

    print(f"\nwrote {total} frames to {args.out}/")

    if args.gif and frames:
        gif = os.path.join(args.out, "mandelbrot.gif")
        frames[0].save(gif, save_all=True, append_images=frames[1:],
                       duration=60, loop=0, optimize=True)
        print(f"wrote {gif}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
