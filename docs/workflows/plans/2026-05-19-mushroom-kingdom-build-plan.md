# Build Plan – Mushroom Kingdom Side-Scroller

**Source spec:** `docs/workflows/specs/2026-05-19-mushroom-kingdom-platformer-design.md`

---

## Tasks

### Task 1: Project Scaffold
- `package.json` (phaser ^3.87.0, vite, @rollup/plugin-replace, typescript)
- `vite.config.ts` (tree-shaking replace plugin, manualChunks, base: './')
- `tsconfig.json` (strict, bundler moduleResolution, noEmit)
- `index.html` (game-container div, module script)
- `netlify.toml`
- `src/main.ts` (import + StartGame)
- `src/config/gameConfig.ts` (Phaser.GameConfig)
- `src/config/levelConfig.ts` (generation params)
- Verify: `npm install && npm run dev` opens blank Phaser game

### Task 2: Asset Pipeline
- Copy Kenney atlas PNG+XML pairs → `public/assets/{tiles,characters,enemies,backgrounds}/`
- Copy Kenney SFX .ogg → `public/assets/audio/`
- Verify: assets loadable via browser at `/assets/...` paths

### Task 3: Boot + Preloader Scenes
- `src/scenes/Boot.ts` → set bg color, transition to Preloader
- `src/scenes/Preloader.ts` → load all 4 atlases + 9 SFX via `load.atlasXML` + `load.audio`
- Create global animations in Preloader `create()`: player idle/walk/jump/hit, goomba walk/squash
- Add to `gameConfig.ts` scene array
- Verify: no console errors, atlases load, animations registered

### Task 4: Player Controller
- `src/entities/Player.ts` → extends Physics.Arcade.Sprite
- Movement: left/right with acceleration, friction, speed cap (200 normal / 320 run)
- Jump: velocity -550, coyote time 100ms, buffer 80ms, variable-height cutoff 0.35
- Hitbox: 32×48 within 128×128 sprite
- InputManager: handle keyboard state
- Verify: player moves, jumps, feels weighty, coyote/buffer work

### Task 5: Player State Machine
- States: small → super → fire → dead
- Mushroom: grow sprite, state change
- Fire Flower: state change, F/X key enables fireball
- Hit: state drops (fire→super→small→dead), invincibility frames with blink
- Death: trigger game over or restart
- Verify: all transitions work, visual feedback correct

### Task 6: Goomba Enemy
- `src/entities/Goomba.ts` → extends Physics.Arcade.Sprite
- Walk at 50 px/s, reverse on wall/edge
- Stomp detection: player velocity.y > 0 && player bottom > enemy top
- Side hit: damage player
- Squash animation on stomp (+100pts)
- Verify: patrol works, stomp kills, side hit damages

### Task 7: Fireball
- `src/entities/Fireball.ts` → extends Physics.Arcade.Sprite
- Spawn at player position, travel 400 px/s in facing direction
- Max 2 on screen
- Kill goomba on hit, destroy on tile hit
- SFX: sfx_throw.ogg
- Verify: throws, kills enemies, disappears on wall, max 2 limit

### Task 8: Power-ups + Coins
- `src/entities/PowerUp.ts` → mushroom + fire flower behavior
- `src/entities/Coin.ts` → floating collectible (+10pts, jingle)
- ? block bump from below → spawn item upward
- Hidden 1-up brick
- Verify: collect items, state changes, sounds play

### Task 9: Procedural Level Generator
- `src/systems/LevelGenerator.ts`
- Ground with gaps, floating platforms, pipes, ? blocks, bricks, coins, enemies, flag
- Zone-based difficulty (opening → mid → climax → end)
- Validation pass: all gaps jumpable, all platforms reachable, flag accessible
- Apply level to Game scene (create tiles, spawn entities)
- Verify: 20 seeds all produce solvable levels

### Task 10: Game Scene (Integration)
- `src/scenes/Game.ts`
- Launch HUD in parallel, call LevelGenerator, spawn player + entities
- Camera: follow player, clamp to world bounds, no left-scroll
- Parallax backgrounds (2 layers at 0.2× and 0.5×)
- Collision groups: player↔ground, player↔enemies, player↔powerups, fireball↔enemies, fireball↔tiles
- Fall death (below world bounds)
- Timer countdown (400→0)
- Verify: full playthrough possible, all systems wired

### Task 11: HUD Scene
- `src/scenes/HUD.ts`
- Fixed overlay: SCORE, COINS, LIVES, TIME, mute toggle
- Listen to Game scene events for updates
- Timer flash at 100, death at 0
- Verify: HUD updates correctly, mute works

### Task 12: Game Over + Level Clear
- `src/scenes/GameOver.ts` → 0 lives, final score, restart button
- `src/scenes/LevelClear.ts` → flag touch, score tally, final display
- Stop HUD scene before transitioning
- Verify: both flows reachable from gameplay

---

## Execution Strategy

Tasks 1–2 are prerequisites. Tasks 3–8 can proceed sequentially (each builds on the last). Task 9 depends on 1-2. Task 10 depends on 3-9. Tasks 11-12 depend on 10.

Recommended batching:
- **Batch 1:** Tasks 1–3 (scaffold, assets, boot/preloader)
- **Batch 2:** Tasks 4–6 (player, state machine, goomba)
- **Batch 3:** Tasks 7–8 (fireball, power-ups/coins)
- **Batch 4:** Tasks 9–10 (level gen, game scene integration)
- **Batch 5:** Tasks 11–12 (HUD, end screens)
