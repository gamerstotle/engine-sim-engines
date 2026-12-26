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

## Universe mode

`universe.html` is one galaxy you can zoom through, from the whole spiral to the surface of a planet, about 40 million times in all. Open it from the playground's menu.

| Level | What you see |
| --- | --- |
| Galaxy | 100,000 clusters laid out along a Julia set, turning on the GPU |
| Cluster | 220 stars along another Julia set, chosen by the cluster's place in the galaxy |
| Star | A Multibrot star inside a halo of ice shaped like the same set |
| System | Two to six Julia planets under real gravity. You can add, fling and remove things |

Nothing below the galaxy level is stored. Each cluster and system is built from the galaxy's seed when you get close, so it is the same every time. Systems you change are saved on the phone (the latest 60).

Simplified: the galaxy's turning is an animation, not gravity, and it stops as you zoom in. Its arms wind up and relax, because true winding would erase the fractal. Systems run while you can see them, and for four minutes after you change them or something arrives.

Objects that escape a system keep flying, bend toward the stars they pass, and join any system they fall into. Time speeds up for them with distance from the nearest star, which shortens the wait without changing the path. Pop-ups announce departures and arrivals; tap a name in one to go there. Strays pause while you look at the whole galaxy, and stray objects do not collide with each other between stars.

## Run it

- **iPhone:** open the hosted page in Safari, then Share, Add to Home Screen. After one online launch it works offline.
- **Computer:** double-click `Gravity.html` or `Universe-app.html`, each a whole app in one file. Rebuild them with `python3 build-single.py`.

## What is simplified

Planets, stars and cores all pull on each other. Galaxy stars and debris feel stars and cores, but not each other. Galaxies also get a drag force when they overlap, standing in for dark matter, so that they merge.
