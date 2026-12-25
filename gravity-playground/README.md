# Fractal gravity

A touch-first gravity playground for iPhone (iOS 15 or later) where everything in space is generated from a fractal. Plain HTML and JavaScript, with no build step and no dependencies.

| Object | Fractal |
| --- | --- |
| Planet | A Julia set, wrapped round a globe by stereographic projection |
| Star | A Multibrot set, zⁿ + c. Heavier stars get a higher power n, and have n − 1 points |
| Galaxy | Thousands of stars laid out along a Julia set |
| Galaxy core | A black hole in the shape of the Mandelbrot set |

The Mandelbrot set is also a hidden map: a planet's position in space picks its Julia set, so its surface changes as it orbits. Merged planets and galaxies blend their patterns.

## Controls

- **Tap** empty space to add an object in orbit. **Drag** to fling one; the dots show where it will go.
- **Tap an object** to see its fractal and follow it.
- **Two fingers** move and zoom. While following an object they only zoom; drag with Look, or close its card, to break away.
- **Re-form** snaps galaxies back to their fractal shape.

## Run it

- **iPhone:** open the hosted page in Safari, then Share, Add to Home Screen. After one online launch it works offline.
- **Computer:** double-click `Gravity.html`, the whole app in one file. Rebuild it with `python3 build-single.py`.

## What is simplified

Planets, stars and cores all pull on each other. Galaxy stars and debris feel stars and cores, but not each other. Galaxies also get a drag force when they overlap, standing in for dark matter, so that they merge.
