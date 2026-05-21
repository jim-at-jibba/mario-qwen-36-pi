/**
 * Procedural Level Generator for Mushroom Kingdom platformer.
 * Generates a solvable, left-to-right level from configuration parameters.
 * Pure function — no Phaser dependencies.
 */

// ============================================================
// Constants
// ============================================================

export const TILE_SIZE = 64;
export const GROUND_ROW = 8; // row index for ground surface (y = 512px top, 544px center)
export const WORLD_WIDTH_TILES = 60;
export const WORLD_WIDTH_PX = WORLD_WIDTH_TILES * TILE_SIZE;

// Physics constants (copied from Player for validation)
const MOVE_SPEED = 200;
const JUMP_VELOCITY = -550;
const GRAVITY = 1000;

// Max horizontal distance player can cover in one jump
// Time in air = 2 * |JUMP_VELOCITY| / GRAVITY = 1.1s
// Distance = MOVE_SPEED * 1.1 = 220px = 3.44 tiles → max jumpable gap = 3 tiles
const MAX_JUMPABLE_GAP_TILES = 3;

// ============================================================
// Seeded PRNG (Mulberry32)
// ============================================================

function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================
// Types
// ============================================================

export interface LevelConfig {
  seed: number | null;
  widthTiles: number;
  gapFrequency: number;
  platformDensity: number;
  enemyDensity: number;
  powerUpRate: number;
}

export interface LevelData {
  ground: Array<{ col: number; row: number }>;
  platforms: Array<{ col: number; row: number; width: number }>;
  pipes: Array<{ col: number; height: number }>;
  questionBlocks: Array<{
    col: number;
    row: number;
    content: 'mushroom' | 'fire_flower' | 'coin' | 'one_up';
  }>;
  brickBlocks: Array<{ col: number; row: number }>;
  coins: Array<{ col: number; row: number }>;
  enemies: Array<{ col: number; row: number; direction: 1 | -1 }>;
  flag: { col: number };
}

// ============================================================
// Public API
// ============================================================

const MAX_REGENERATION_ATTEMPTS = 20;

/**
 * Generate a procedural level from configuration.
 * Validates the output and regenerates with a new seed if validation fails.
 */
export function generateLevel(config: LevelConfig): LevelData {
  const baseSeed = config.seed ?? Math.floor(Math.random() * 2147483647);

  for (let attempt = 0; attempt < MAX_REGENERATION_ATTEMPTS; attempt++) {
    const seed = baseSeed + attempt;
    const levelData = _generateFromSeed(seed, config);

    if (_validateLevel(levelData, config)) {
      return levelData;
    }
  }

  // If all attempts fail, return the last generated level anyway
  // (should be extremely rare with reasonable config)
  return _generateFromSeed(baseSeed + MAX_REGENERATION_ATTEMPTS, config);
}

// ============================================================
// Core generation (from a fixed seed)
// ============================================================

function _generateFromSeed(seed: number, config: LevelConfig): LevelData {
  const rand = mulberry32(seed);
  const randInt = (min: number, max: number): number =>
    Math.floor(rand() * (max - min + 1)) + min;
  const randFloat = (): number => rand();

  const widthTiles = config.widthTiles;

  // --- 1. Ground layer with gaps ---
  const ground: LevelData['ground'] = [];
  const gapColumns: Set<number> = new Set();
  const MIN_FLAT_BETWEEN_GAPS = 4;
  let lastGapEnd = -MIN_FLAT_BETWEEN_GAPS; // allow gap at col 0

  let col = 0;
  while (col < widthTiles) {
    const canPlaceGap =
      col - lastGapEnd >= MIN_FLAT_BETWEEN_GAPS &&
      col < widthTiles - MIN_FLAT_BETWEEN_GAPS && // leave safe zone at end
      col >= MIN_FLAT_BETWEEN_GAPS; // leave safe zone at start

    if (canPlaceGap && randFloat() < config.gapFrequency) {
      const gapWidth = randInt(1, MAX_JUMPABLE_GAP_TILES);
      for (let g = 0; g < gapWidth && col + g < widthTiles; g++) {
        gapColumns.add(col + g);
      }
      lastGapEnd = col + gapWidth;
      col += gapWidth;
    } else {
      if (!gapColumns.has(col)) {
        ground.push({ col, row: GROUND_ROW });
        ground.push({ col, row: GROUND_ROW + 1 }); // second layer for depth
      }
      col++;
    }
  }

  // --- 2. Pipes (2-3 pipes, placed before platforms to avoid overlap) ---
  const pipes: LevelData['pipes'] = [];
  const pipeCols = new Set<number>();
  const numPipes = randInt(2, 3);
  const MIN_PIPE_SPACING = 8;

  for (let p = 0; p < numPipes; p++) {
    const minHeight = 2;
    const maxHeight = 3;
    const pipeHeight = randInt(minHeight, maxHeight);

    // Find a valid column for this pipe
    let pipeCol = -1;
    const minPipeCol = p === 0 ? 5 : pipes[p - 1].col + MIN_PIPE_SPACING;
    const maxPipeCol = widthTiles - 10; // leave room for flag

    for (let c = minPipeCol; c <= maxPipeCol; c++) {
      if (!gapColumns.has(c) && !gapColumns.has(c + 1)) {
        // Pipe needs solid ground underneath (at least 2 tiles wide)
        pipeCol = c;
        break;
      }
    }

    if (pipeCol >= 0) {
      pipes.push({ col: pipeCol, height: pipeHeight });
      pipeCols.add(pipeCol);
    }
  }

  // --- 3. Platforms ---
  const platforms: LevelData['platforms'] = [];
  const platformOccupied = new Set<number>(); // columns occupied by platforms

  for (let c = 0; c < widthTiles; c++) {
    // Skip if this column is a gap, pipe, or already occupied
    if (
      gapColumns.has(c) ||
      pipeCols.has(c) ||
      platformOccupied.has(c)
    ) {
      continue;
    }

    if (randFloat() < config.platformDensity) {
      const width = randInt(1, 4);
      const heightAboveGround = randInt(2, 4); // 2-4 tiles above ground
      const row = GROUND_ROW - heightAboveGround;

      // Check this platform doesn't overlap with a gap below it
      // Platforms can bridge gaps (that's fine) but shouldn't float over nothing
      // if they're meant to be landed on from below
      let valid = true;
      for (let w = 0; w < width && c + w < widthTiles; w++) {
        if (platformOccupied.has(c + w)) {
          valid = false;
          break;
        }
      }

      if (valid) {
        platforms.push({ col: c, row, width });
        for (let w = 0; w < width; w++) {
          platformOccupied.add(c + w);
        }
      }
    }
  }

  // --- 4. Question blocks ---
  const questionBlocks: LevelData['questionBlocks'] = [];
  const occupiedPositions = new Set<string>();

  const markOccupied = (col: number, row: number) =>
    occupiedPositions.add(`${col},${row}`);
  const isOccupied = (col: number, row: number) =>
    occupiedPositions.has(`${col},${row}`);

  // Mark ground, pipe, platform positions as occupied
  for (const g of ground) markOccupied(g.col, g.row);
  for (const g of ground) markOccupied(g.col, g.row + 1);
  for (const p of pipes) {
    for (let h = 0; h < p.height; h++) {
      markOccupied(p.col, GROUND_ROW - 1 - h);
    }
  }
  for (const plat of platforms) {
    for (let w = 0; w < plat.width; w++) {
      markOccupied(plat.col + w, plat.row);
    }
  }

  // Place ? blocks above ground or platforms
  const numQuestionBlocks = randInt(5, 10);
  const questionBlockPositions = new Set<number>();

  for (let i = 0; i < numQuestionBlocks; i++) {
    // Find a valid column
    const candidates: number[] = [];
    for (let c = 3; c < widthTiles - 5; c++) {
      if (
        !gapColumns.has(c) &&
        !pipeCols.has(c) &&
        !questionBlockPositions.has(c)
      ) {
        candidates.push(c);
      }
    }
    if (candidates.length === 0) break;

    const qbCol = candidates[randInt(0, candidates.length - 1)];
    questionBlockPositions.add(qbCol);

    // Determine row: above ground or above a platform
    let qbRow: number;

    // Check if there's a platform at this column
    const platformAbove = platforms.find(
      (p) => qbCol >= p.col && qbCol < p.col + p.width
    );

    if (platformAbove && randFloat() < 0.4) {
      // Place above platform
      qbRow = platformAbove.row - 2;
    } else {
      // Place above ground
      qbRow = GROUND_ROW - 3;
    }

    // Clamp row to reasonable range
    qbRow = Math.max(2, Math.min(qbRow, GROUND_ROW - 2));

    // Determine content based on powerUpRate
    let content: LevelData['questionBlocks'][number]['content'];
    const roll = randFloat();
    if (i === numQuestionBlocks - 1 && randFloat() < 0.3) {
      // Last block has chance to be 1-up
      content = 'one_up';
    } else if (roll < config.powerUpRate * 0.6) {
      content = 'mushroom';
    } else if (roll < config.powerUpRate) {
      content = 'fire_flower';
    } else {
      content = 'coin';
    }

    questionBlocks.push({ col: qbCol, row: qbRow, content });
    markOccupied(qbCol, qbRow);
  }

  // --- 5. Brick blocks ---
  const brickBlocks: LevelData['brickBlocks'] = [];
  const numBricks = randInt(8, 15);

  for (let i = 0; i < numBricks; i++) {
    const candidates: number[] = [];
    for (let c = 2; c < widthTiles - 5; c++) {
      if (
        !gapColumns.has(c) &&
        !pipeCols.has(c) &&
        !questionBlockPositions.has(c) &&
        !isOccupied(c, GROUND_ROW - 2) &&
        !isOccupied(c, GROUND_ROW - 3)
      ) {
        // Check if there's ground or platform below
        const hasSupport =
          ground.some((g) => g.col === c && g.row === GROUND_ROW) ||
          platforms.some(
            (p) => c >= p.col && c < p.col + p.width
          );
        if (hasSupport) {
          candidates.push(c);
        }
      }
    }
    if (candidates.length === 0) break;

    const brickCol = candidates[randInt(0, candidates.length - 1)];

    // Place above ground or on platform
    const platAtCol = platforms.find(
      (p) => brickCol >= p.col && brickCol < p.col + p.width
    );
    const brickRow = platAtCol
      ? platAtCol.row - 1
      : GROUND_ROW - 2;

    if (!isOccupied(brickCol, brickRow)) {
      brickBlocks.push({ col: brickCol, row: brickRow });
      markOccupied(brickCol, brickRow);
    }
  }

  // --- 6. Floating coins ---
  const coins: LevelData['coins'] = [];
  const numCoins = randInt(10, 20);

  for (let i = 0; i < numCoins; i++) {
    const coinCol = randInt(2, widthTiles - 5);
    if (gapColumns.has(coinCol)) continue;

    // Place at various heights
    const coinRow = randInt(3, GROUND_ROW - 2);

    if (!isOccupied(coinCol, coinRow)) {
      coins.push({ col: coinCol, row: coinRow });
      markOccupied(coinCol, coinRow);
    }
  }

  // --- 7. Enemies (zone-based density) ---
  const enemies: LevelData['enemies'] = [];

  // Define zones
  const zones = [
    { start: 0, end: 10, densityMult: 0 }, // Zone 1: very easy
    { start: 10, end: 40, densityMult: 0.5 }, // Zone 2: medium
    { start: 40, end: 55, densityMult: 1.5 }, // Zone 3: hard
    { start: 55, end: 60, densityMult: 0 }, // Zone 4: safe approach to flag
  ];

  for (const zone of zones) {
    const effectiveDensity = config.enemyDensity * zone.densityMult;
    if (effectiveDensity <= 0) continue;

    for (let c = zone.start; c < zone.end; c++) {
      if (gapColumns.has(c)) continue;
      if (pipeCols.has(c)) continue;

      if (randFloat() < effectiveDensity) {
        // Check there's ground below for the enemy to walk on
        const hasGround = ground.some(
          (g) => g.col === c && g.row === GROUND_ROW
        );
        if (!hasGround) continue;

        const direction: 1 | -1 = randFloat() < 0.5 ? 1 : -1;
        // Enemy spawns one row above ground (standing on it)
        enemies.push({ col: c, row: GROUND_ROW - 1, direction });
      }
    }
  }

  // --- 8. Flag ---
  const flagCol = widthTiles - 2; // tile 58

  return {
    ground,
    platforms,
    pipes,
    questionBlocks,
    brickBlocks,
    coins,
    enemies,
    flag: { col: flagCol },
  };
}

// ============================================================
// Validation
// ============================================================

function _validateLevel(level: LevelData, _config: LevelConfig): boolean {
  // --- Check 1: No gap wider than max jumpable ---
  const groundCols = new Set(level.ground.filter((g) => g.row === GROUND_ROW).map((g) => g.col));
  let currentGap = 0;
  for (let c = 0; c < WORLD_WIDTH_TILES; c++) {
    if (!groundCols.has(c)) {
      currentGap++;
      if (currentGap > MAX_JUMPABLE_GAP_TILES) {
        return false; // gap too wide
      }
    } else {
      currentGap = 0;
    }
  }

  // --- Check 2: Flag is on solid ground ---
  if (!groundCols.has(level.flag.col)) {
    return false;
  }

  // --- Check 3: First few tiles are solid ground (spawn area safe) ---
  for (let c = 0; c < 5; c++) {
    if (!groundCols.has(c)) {
      return false; // player would spawn into a gap
    }
  }

  // --- Check 4: Every platform is reachable from ground ---
  // A platform at (row, col) is reachable if it's within jump distance
  // from ground or from another reachable platform.
  const reachablePlatforms = new Set<number>();

  // Ground-level platforms (row >= GROUND_ROW - 1) are trivially reachable
  for (let i = 0; i < level.platforms.length; i++) {
    if (level.platforms[i].row >= GROUND_ROW - 1) {
      reachablePlatforms.add(i);
    }
  }

  // For each platform, check if it's reachable from ground or another platform
  // using BFS-like approach
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < level.platforms.length; i++) {
      if (reachablePlatforms.has(i)) continue;
      const plat = level.platforms[i];

      // Check if reachable from ground
      for (let w = 0; w < plat.width; w++) {
        const checkCol = plat.col + w;
        const distFromGround = GROUND_ROW - plat.row;
        // Can jump up to 4 tiles vertically
        if (distFromGround <= 4) {
          // Check horizontal: is there ground within jump range?
          for (let dc = 1; dc <= MAX_JUMPABLE_GAP_TILES + 2; dc++) {
            if (groundCols.has(checkCol - dc) || groundCols.has(checkCol + dc)) {
              reachablePlatforms.add(i);
              changed = true;
              break;
            }
          }
        }
        if (reachablePlatforms.has(i)) break;
      }

      // Check if reachable from another reachable platform
      if (!reachablePlatforms.has(i)) {
        for (const j of reachablePlatforms) {
          const other = level.platforms[j];
          const horizontalDist = Math.max(
            plat.col - (other.col + other.width),
            other.col - (plat.col + plat.width)
          );
          const verticalDist = Math.abs(plat.row - other.row);

          // Can jump if both horizontal and vertical distances are reasonable
          if (horizontalDist <= MAX_JUMPABLE_GAP_TILES + 2 && verticalDist <= 3) {
            reachablePlatforms.add(i);
            changed = true;
            break;
          }
        }
      }
    }
  }

  if (reachablePlatforms.size < level.platforms.length) {
    // Some platforms unreachable — but this might be okay for variety
    // Only fail if >50% of platforms are unreachable
    if (reachablePlatforms.size < level.platforms.length * 0.5) {
      return false;
    }
  }

  // --- Check 5: Flag is accessible (path from spawn) ---
  // Simple check: there's a continuous ground path or jumpable gaps
  // from col 0 to flag col
  let flagAccessible = true;
  let lastGroundCol = -1;
  for (let c = 0; c <= level.flag.col; c++) {
    if (groundCols.has(c)) {
      if (lastGroundCol >= 0) {
        const gapSize = c - lastGroundCol - 1;
        if (gapSize > MAX_JUMPABLE_GAP_TILES) {
          flagAccessible = false;
          break;
        }
      }
      lastGroundCol = c;
    }
  }

  return flagAccessible;
}
