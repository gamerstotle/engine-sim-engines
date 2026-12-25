# Fractal explorer

A touch-first fractal viewer for iPhone (iOS 15 or later). Plain HTML and JavaScript, with no build step and no dependencies. All the maths runs on the phone's own GPU.

**Sets:** Mandelbrot, Julia, Burning Ship, Tricorn, Multibrot (z³), Celtic, Newton, Sierpinski triangle, Sierpinski carpet.

## Put it on your iPhone, working offline

iOS will not run a web app straight from the Files app, so it has to be loaded once from an https address:

1. On GitHub: Settings, Pages, Deploy from a branch. Pick the branch holding this folder, and `/ (root)`.
2. Open `https://<user>.github.io/<repo>/fractal-explorer/` in Safari.
3. Share, Add to Home Screen, and open it once from the icon while still online.

After that it is stored on the phone and runs in airplane mode.

To try it on a computer: `python3 -m http.server` in this folder, then open `http://localhost:8000`.

## Gestures

| Gesture | Does |
| --- | --- |
| Drag | Move |
| Pinch | Zoom |
| Double tap | Zoom in there |
| Double tap, hold, slide | Zoom with one thumb |
| Two-finger tap | Zoom out |
| Tap | Hide or show the controls |

## How it zooms so deep

GPU floats run out of digits at roughly 10⁴ to 10⁵ times magnification. Here the CPU works out one exact orbit using 160-bit BigInt numbers, and the GPU tracks each pixel's tiny difference from it (perturbation theory with rebasing). That carries every set to about 10³⁰ times.
