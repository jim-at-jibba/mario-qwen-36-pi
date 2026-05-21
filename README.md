# Mushroom Kingdom Side-Scroller — Qwen 3.6 (Opencode Go)

A browser-based Mario-style 2D platformer built in Phaser 3, produced as one run in
a multi-model benchmark. Every run implements the same spec (`prd.md`): a single
polished, procedurally-generated level with running, jumping, enemy stomps, coins
and power-ups.

## This run

| | |
|---|---|
| **Model** | Qwen 3.6 (Opencode Go) |
| **Harness** | Pi |
| **Notes** | Janus Orchestrator |
| **Live demo** | https://mario-qwen-36-pi.netlify.app/ |

## Develop

```sh
npm install
npm run dev      # local dev server (Vite)
npm run build    # production build → dist/
```

## Layout

- `prd.md` — shared product spec every benchmark run is built against.
- `src/` — game source: Phaser 3 scenes, entities, level config (TypeScript).
- `kenney_new-platformer-pack-1.1/` — CC0 art assets (Kenney).
- `run.json` — benchmark metadata consumed by the gallery site.
