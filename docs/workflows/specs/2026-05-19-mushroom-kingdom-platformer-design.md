# Design Spec – Mushroom Kingdom Side-Scroller

**Date:** 2026-05-19  
**Status:** Draft  
**Source:** `prd.md`  
**Engine:** Phaser 3.80+ · **Bundler:** Vite 6 · **Language:** TypeScript  
**Assets:** Kenney New Platformer Pack 1.1 (CC0)

---

## Goal

Build a playable single-level Mario-style 2D platformer in the browser. The player runs, jumps, stomps enemies, collects coins and power-ups (mushroom + fire flower), and reaches a flag-pole finish. Deploy as a static site on Netlify.

---

## Context

### Current State
- **Greenfield project.** Only `prd.md` and the Kenney asset pack directory exist.
- No `package.json`, no source code, no build tooling.

### Asset Inventory (Kenney New Platformer Pack 1.1)

**Spritesheets (Starling XML atlas format):**

| Atlas | Tile Size | Key Frames for This Game |
|---|---|---|
| `spritesheet-tiles-default` | 64×64 | `terrain_grass_block*` (ground), `block_exclamation` (? block), `block_exclamation_active` (hit ?), `brick_brown` (breakable), `coin_gold` / `coin_gold_side` (collectible), `mushroom_red` (power-up), `mushroom_brown` (1-up), `fireball` (projectile), `star` (fire flower fallback), `flag_red_a`/`flag_red_b` (finish), pipe variants |
| `spritesheet-characters-default` | 128×128 | `character_green_*` (player: idle, walk_a/b, jump, hit), 5 color variants available |
| `spritesheet-enemies-default` | 64×64 | `slime_normal_*` (Goomba: walk_a/b, rest, flat) |
| `spritesheet-backgrounds-default` | varies | Parallax sky/scenery layers |

**Audio (`Sounds/`):**
`sfx_jump.ogg`, `sfx_bump.ogg`, `sfx_coin.ogg`, `sfx_magic.ogg`, `sfx_hurt.ogg`, `sfx_disappear.ogg`, `sfx_gem.ogg`, `sfx_select.ogg`, `sfx_throw.ogg`, `sfx_jump-high.ogg`

**Missing from asset pack:** Background music (BGM) — skipped for v1. `fire_flower` tile: may use `star` or `gem` as fallback.

### Resolved Decisions (from PRD)
- Assets: Kenney New Platformer Pack (CC0)
- Level: Procedural generation via TS config (no Tiled)
- Phaser: 3.80+ (latest stable)
- Deployment: Netlify, static site
- Physics: Arcade Physics (no Matter.js)

---

## Requirements

### Functional
1. **Player movement:** Left/right, jump, run (shift). Arrow keys + WASD + Space.
2. **Jump feel:** Weighty arc, coyote time (~100ms), jump buffering (~80ms), variable-height jump.
3. **Enemy (Goomba/slime_normal):** Patrol walk, reverse on wall/edge. Stomp from above = kill (+100pts). Side collision = player damage.
4. **Power-ups:** Coin (+10pts, jingle), Super Mushroom (? block → Super state, one hit buffer), Fire Flower (? block in Super state → Fire state, fireball throw), 1-Up Mushroom (hidden brick).
5. **Player states:** Small → Super → Fire → Dead. Hit while Fire → drop to Super. Hit while Super → shrink to Small. Hit while Small → lose life.
6. **Fireball:** Fire state + press fire key → launch fireball. Max 2 on screen. Kills Goomba on hit.
7. **Level:** Procedurally generated ~60 tiles wide, linear left-to-right. 4 zones with escalating difficulty.
8. **Camera:** Follow player, no left-scroll. Parallax 2-layer background (0.2×, 0.5×).
9. **HUD:** Score, coins, lives, timer (400 countdown). Fixed overlay scene.
10. **Game Over:** 0 lives → restart screen.
11. **Level Clear:** Flag touch → final score tally screen.

### Non-Functional
1. 60 FPS on mid-range laptop.
2. No soft-locks; every gap jumpable; every section reachable.
3. Shareable URL (static deploy).
4. No install required.

---

## Constraints

1. **Starling XML atlas trim bug** (Phaser issue #7245): Kenney's XML atlases may have trimmed frames. If `frameX`/`frameY` offsets are present, `setOrigin()` will produce wrong pivot points. **Mitigation:** Use untrimmed frames (Kenney's default resolution sprites appear to be full-frame, but verify at implementation time). If trimmed frames exist, use JSON atlas or manual frame offset corrections.
2. **Vite asset resolution:** Atlas PNG+XML pairs must live in `public/` directory, not `src/`, because the XML references the PNG by string name. Vite's bundler won't resolve cross-references in `src/`.
3. **No background music in Kenney pack:** BGM skipped for v1.
4. **Character sprites are 128×128**, tiles are 64×64. Game viewport and camera scale need to account for this size mismatch.

---

## Proposed Approach

### 1. Project Scaffold

```
mario-qwen36-pi/
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── netlify.toml
├── public/
│   └── assets/
│       ├── tiles/           → spritesheet-tiles-default.png + .xml
│       ├── characters/      → spritesheet-characters-default.png + .xml
│       ├── enemies/         → spritesheet-enemies-default.png + .xml
│       ├── backgrounds/     → spritesheet-backgrounds-default.png + .xml
│       └── audio/           → all .ogg files from Sounds/
├── src/
│   ├── main.ts              → DOM bootstrap, calls createGame()
│   ├── config/
│   │   ├── gameConfig.ts    → Phaser.Game config object
│   │   └── levelConfig.ts   → procedural level generation params
│   ├── scenes/
│   │   ├── Boot.ts          → preload a loading-screen bg, transition
│   │   ├── Preloader.ts     → load all atlases + audio, create anims
│   │   ├── Game.ts          → main gameplay: level gen, entities, camera
│   │   ├── HUD.ts           → parallel overlay: score, coins, lives, timer
│   │   ├── GameOver.ts      → 0 lives → restart button
│   │   └── LevelClear.ts    → flag touch → final score
│   ├── entities/
│   │   ├── Player.ts        → extends Phaser.Physics.Arcade.Sprite
│   │   ├── Goomba.ts        → extends Phaser.Physics.Arcade.Sprite
│   │   ├── Fireball.ts      → extends Phaser.Physics.Arcade.Sprite
│   │   ├── PowerUp.ts       → extends Phaser.Physics.Arcade.Sprite
│   │   └── Coin.ts          → extends Phaser.Physics.Arcade.Sprite
│   └── systems/
│       ├── LevelGenerator.ts → procedural level placement logic
│       ├── InputManager.ts   → keyboard state, coyote/jump buffer timers
│       └── AudioManager.ts   → SFX play queue, mute toggle
└── dist/                     → vite build output
```

**Key decisions:**
- **TypeScript:** User preference. Use `tsconfig.json` with strict mode, Phaser's built-in types (bundled with the `phaser` npm package). Vite handles TS transpilation natively — no separate `tsc` step needed.
- **Vite config:** Use `@rollup/plugin-replace` for Phaser tree-shaking. Split phaser into `manualChunks`.
- **No Boot scene preloader needed for real assets:** Kenney pack is small enough to preload in a single Preloader scene. Keep Boot minimal (just a background color).

### 2. Asset Pipeline

Copy from Kenney pack to `public/assets/`:

```bash
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-tiles-default.png     public/assets/tiles/atlas.png
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-tiles-default.xml      public/assets/tiles/atlas.xml
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-characters-default.png public/assets/characters/atlas.png
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-characters-default.xml public/assets/characters/atlas.xml
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-enemies-default.png    public/assets/enemies/atlas.png
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-enemies-default.xml    public/assets/enemies/atlas.xml
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-backgrounds-default.png public/assets/backgrounds/atlas.png
cp kenney_new-platformer-pack-1.1/Spritesheets/spritesheet-backgrounds-default.xml public/assets/backgrounds/atlas.xml
cp kenney_new-platformer-pack-1.1/Sounds/*.ogg                                     public/assets/audio/
```

Rename to shorter names to avoid URL encoding issues with spaces and long names.

### 3. Game Configuration

```ts
// src/config/gameConfig.ts
export const GAME_CONFIG: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: 800,           // viewport width in pixels
  height: 600,          // viewport height in pixels
  parent: 'game-container',
  backgroundColor: '#5c94fc',  // classic Mario sky blue
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  physics: {
    default: 'arcade',
    arcade: {
      gravity: { x: 0, y: 1000 },
      debug: false,
    },
  },
  scene: ['Boot', 'Preloader', 'Game', 'GameOver', 'LevelClear'],
};
```

**Viewport reasoning:** 800×600 gives ~12.5 tiles width at 64px/tile, good for a side-scroller. Camera follows player within this viewport.

### 4. Player Controller (`src/entities/Player.ts`)

Extends `Phaser.Physics.Arcade.Sprite`. Key behaviors:

| Constant | Value | Purpose |
|---|---|---|
| `MOVE_SPEED` | 200 | Max horizontal velocity (px/s) |
| `RUN_SPEED` | 320 | Max horizontal velocity with shift |
| `JUMP_VELOCITY` | -550 | Initial upward velocity |
| `GRAVITY_SCALE` | 1.8 | Multiplier on gravity during fall for weighty feel |
| `COYOTE_TIME` | 100ms | Jump grace after leaving platform edge |
| `JUMP_BUFFER` | 80ms | Pre-landing jump input acceptance |
| `VAR_JUMP_CUTOFF` | 0.35 | Velocity multiplier on early jump release |
| `MAX_FIREBALLS` | 2 | Concurrent fireballs on screen |

**Hitbox:** Sprite is 128×128 but physical body should be smaller. Set body to ~32×48, centered on sprite feet.

**States:** `small`, `super`, `fire`, `dead`. State machine with transitions:
- `small` + mushroom → `super`
- `super` + fire flower → `fire`
- `fire` + enemy hit → `super` (brief invincibility frames)
- `super` + enemy hit → `small` (brief invincibility frames)
- `small` + enemy hit → `dead`

**Fireball:** Press `F` key (or `X`) in `fire` state → spawn `Fireball` entity traveling in facing direction.

**Animations (from Kenney `character_green_*` frames):**
- `idle`: `character_green_idle` (single frame)
- `walk`: `character_green_walk_a` → `character_green_walk_b` (loop, 8fps)
- `jump`: `character_green_jump` (single frame)
- `hit`: `character_green_hit` (single frame, brief display)

### 5. Enemy Controller (`src/entities/Goomba.ts`)

Uses Kenney `slime_normal_*` frames (closest Goomba equivalent):

| Frame | Usage |
|---|---|
| `slime_normal_rest` | Standing idle |
| `slime_normal_walk_a` / `slime_normal_walk_b` | Walk animation (6fps loop) |
| `slime_normal_flat` | Squashed after stomp |

**Behavior:**
- Move horizontally at 50 px/s.
- Reverse direction on wall collision (Arcade `body.blocked.left/right`).
- Reverse direction when ground ends ahead (raycast or overlap check with tilemap ground).
- On player overlap: if player velocity.y > 0 and player bottom > enemy top → stomp. Else → damage player.

### 5b. Fireball (`src/entities/Fireball.ts`)

- Extends `Phaser.Physics.Arcade.Sprite`, uses `fireball` frame from tiles atlas.
- Spawned at player position, travels horizontally in facing direction at 400 px/s.
- Destroyed on enemy hit (kills Goomba, +100pts) or tile hit.
- Max 2 fireballs on screen at once.
- SFX: `sfx_throw.ogg`.
- Circular hitbox, ~16px diameter.

### 6. Procedural Level Generator (`src/systems/LevelGenerator.ts`)

Takes `levelConfig.ts` parameters and produces:

1. **Ground layer:** 64×64 `terrain_grass_block_top` tiles across full width, with gaps (1–3 tiles wide) at `gapFrequency` probability.
2. **Platforms:** Floating `terrain_grass_block_top` groups, 1–4 tiles wide, at heights 2–4 tiles above ground. Placed at `platformDensity`.
3. **Pipes:** `block_green` or pipe tiles, height 2–3 tiles, min 8-tile spacing.
4. **? Blocks:** `block_exclamation` tiles above ground/platforms. Contents depend on player state at collection time:
   - Small state → mushroom
   - Super state → fire flower
   - Fire state → coin (fallback)
5. **Brick Blocks:** `brick_brown` tiles scattered on platforms.
6. **Coins:** `coin_gold` or `coin_gold_side` floating pickups.
7. **Enemies:** `slime_normal` spawn positions in zones with `enemyDensity`.
8. **Flag:** `flag_red_a` at tile ~58 for level end.
9. **Validation pass:** After generation, verify every gap is crossable with max jump, every platform is reachable, flag is accessible.

**Tile-to-pixel math:** 64px per tile, 60 tiles wide = 3840px world width.

### 7. Scene Flow

```
Boot (create) → Preloader (preload all assets, create global anims)
  → Game (launch HUD in parallel, generate level, spawn entities)
    → on player death with lives remaining → restart Game scene
    → on 0 lives → GameOver scene (stop HUD first)
    → on flag touch → LevelClear scene (stop HUD first)
```

**Scene data passing:**
- `Game → HUD`: via `this.scene.launch('HUD', { score, coins, lives, time })`
- `Game → GameOver`: via `this.scene.start('GameOver', { finalScore })`
- `Game → LevelClear`: via `this.scene.start('LevelClear', { score, coins, time })`
- `Game → HUD updates`: via `this.scene.get('HUD').events.emit('score', value)`

### 8. HUD Scene

Fixed overlay with `setScrollFactor(0)` on all text objects:
```
SCORE: 003200   COINS: x14   LIVES: x3   TIME: 312   [🔇]
```

- Score: 6-digit zero-padded number.
- Coins: counter with Kenney `hud_coin` icon.
- Lives: counter with Kenney `hud_player_green` icon.
- Timer: countdown from 400. At 100, flash red. At 0 → player death.
- Mute toggle: click 🔇 icon → mute all audio → toggle to 🔊.

### 9. Audio System (`src/systems/AudioManager.ts`)

Simple SFX player wrapping `this.sound.play()`:

| Event | Kenney File | Notes |
|---|---|---|
| Jump | `sfx_jump.ogg` | |
| Block bump | `sfx_bump.ogg` | Hit brick from below |
| Coin | `sfx_coin.ogg` | |
| Power-up | `sfx_magic.ogg` | Mushroom / fire flower collect |
| Fireball throw | `sfx_throw.ogg` | Fire state only |
| Hurt | `sfx_hurt.ogg` | Player damage |
| Stomp | `sfx_disappear.ogg` | Enemy squashed |
| Level clear | `sfx_gem.ogg` | |

### 10. Deployment

**`vite.config.ts`:**
```ts
import { defineConfig } from 'vite';
import replace from '@rollup/plugin-replace';

export default defineConfig({
  base: './',
  plugins: [
    replace({
      'typeof CANVAS_RENDERER': JSON.stringify(true),
      'typeof WEBGL_RENDERER': JSON.stringify(true),
      preventAssignment: true,
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks: { phaser: ['phaser'] },
      },
    },
  },
  server: { port: 5173 },
});
```

**`tsconfig.json`:**
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "noEmit": true,
    "outDir": "dist"
  },
  "include": ["src/**/*.ts"]
}
```

**`netlify.toml`:**
```toml
[build]
  command = "npm run build"
  publish = "dist"
```

---

## Risks

| Risk | Severity | Mitigation |
|---|---|---|
| **AtlasXML trim bug** (Phaser #7245) | Medium | Kenney default-res sprites appear full-frame. Verify at load time. If trimmed, switch to JSON atlas format or apply frame offset corrections. |
| **Procedural level not always solvable** | High | Post-generation validation pass. Reject and regenerate if any gap exceeds max jump distance (calculated from physics constants). |
| **Performance on low-end devices** | Medium | Use `Phaser.Scale.FIT` with moderate viewport (800×600). Limit active sprites. Use static groups for tiles. |
| **No BGM in asset pack** | Low | Skipped for v1. |
| **Phaser 3.80+ version compatibility** | Low | Pin to latest 3.x in package.json (`"phaser": "^3.87.0"`). Test XML atlas loading on first run. |
| **Character 128×128 vs tile 64×64 size mismatch** | Medium | Scale character sprite or adjust world scale. The character is 2× tile size visually — this is intentional (Mario-style). Set body hitbox to ~32×48 within the 128px sprite. |
| **Fire Flower tile may not exist in Kenney atlas** | Low | Fall back to `star` or `gem` frame from tiles atlas. |

---

## Validation

Before declaring v1 complete:

1. **Playthrough test:** Complete the level from start to flag without soft-lock.
2. **Edge cases:** Walk off ledge (coyote time), press jump before landing (buffer), hit enemy from side vs top, hit ? block from below, fall into gap (respawn/death).
3. **Power-up chain:** Small → mushroom → Super → fire flower → Fire → enemy hit → Super → enemy hit → Small → enemy hit → death. Verify all transitions.
4. **Fireball:** Throw in Fire state, hits enemy (kill), hits wall (destroy), max 2 on screen.
5. **Performance:** Run at 60 FPS in Chrome on a mid-range laptop. Check via Phaser debug stats or browser devtools.
6. **Audio:** All SFX trigger on correct events. Mute toggle works.
7. **HUD:** Score, coins, lives, timer all update correctly. Timer reaches 0 triggers death.
8. **Game Over / Level Clear:** Both flows reachable, restart works.
9. **Procedural generation:** Run 20 seeds, verify all produce solvable levels.

---

## Unresolved Questions

1. ~~JavaScript or TypeScript?~~ **Resolved: TypeScript.**
2. ~~Character color choice?~~ **Resolved: Implementer's choice.** Kenney has 5 colors (beige/green/pink/purple/yellow).
3. ~~BGM for v1?~~ **Resolved: Skip.**
4. ~~Enemy variety for v1?~~ **Resolved: Goomba only.** Koopa deferred to v1.1.
5. ~~Fire Flower included or deferred?~~ **Resolved: Include in v1.**
