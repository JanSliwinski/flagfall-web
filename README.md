# Flagfall — Travel Map

A browser-based sibling of the physical [Flagfall](.) project: a wall-mounted,
LED-lit map where visited cities get a magnetic flag over a glowing WS2812B
pixel, wired to an ESP32 that can also replay your trips in order as a
pulsing, color-shifting "journey."

This web app carries the same idea to any browser, at country scale:

- **Plant a flag** — click any country on the map (or search by name) to mark
  it as visited. A glowing pin drops on it and it lights up against the rest
  of the world.
- **Highlighted against the unvisited** — visited countries glow (gold halo);
  everywhere you haven't been stays a flat, dim charcoal, so your footprint
  reads at a glance.
- **Replay journey** — plays your visited countries back in the order you
  planted them, pulsing each one in turn. The color shifts across thirds of
  the trip — purple → pink → light blue — the same palette used in the
  firmware's `playJourney()` sequence on the physical prototype.
- **Persistent** — your flags are saved to `localStorage`, so they survive a
  reload. Nothing is sent to a server; there is no backend.

## Stack

Static HTML/CSS/JS, no build step. Map rendering uses [D3](https://d3js.org/)
(`d3-geo`) against a world countries GeoJSON (`data/countries.geo.json`,
Natural Earth boundaries, ISO-3166 alpha-3 ids).

## Run locally

Any static file server works, e.g.:

```bash
npx serve .
# or
python -m http.server 8080
```

Then open the printed local URL.

## Deploy

Zero-config static deploy on [Vercel](https://vercel.com):

```bash
npx vercel        # preview
npx vercel --prod # production
```

## Credits

Inspired by the Flagfall hardware prototype: an ESP32-driven, WS2812B-lit
acrylic map with magnetic transparent flags marking visited cities.
