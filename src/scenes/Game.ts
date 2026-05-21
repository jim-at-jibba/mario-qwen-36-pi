import Phaser from 'phaser';
import Player from '../entities/Player';
import Goomba from '../entities/Goomba';
import Fireball from '../entities/Fireball';
import Coin from '../entities/Coin';
import PowerUp, { PowerUpType } from '../entities/PowerUp';
import { LEVEL_CONFIG } from '../config/levelConfig';
import { generateLevel, LevelData, TILE_SIZE, GROUND_ROW } from '../systems/LevelGenerator';

interface QuestionBlockData {
  sprite: Phaser.Physics.Arcade.Sprite;
  content: PowerUpType | 'coin';
  hit: boolean;
}

export default class Game extends Phaser.Scene {
  private player!: Player;
  private goombas: Goomba[] = [];
  private fireballs: Fireball[] = [];
  private coins: Coin[] = [];
  private powerUps: PowerUp[] = [];

  // Static physics groups
  private groundTiles!: Phaser.Physics.Arcade.StaticGroup;
  private platformTiles!: Phaser.Physics.Arcade.StaticGroup;
  private pipeTiles!: Phaser.Physics.Arcade.StaticGroup;
  private brickGroup!: Phaser.Physics.Arcade.StaticGroup;

  // Question blocks (dynamic sprites for bump detection)
  private questionBlocks: QuestionBlockData[] = [];

  // Flag
  private flagSprite!: Phaser.Physics.Arcade.Sprite;

  // Parallax backgrounds
  private bgLayer1!: Phaser.GameObjects.TileSprite;
  private bgLayer2!: Phaser.GameObjects.TileSprite;

  // Game state
  private _score = 0;
  private _coinCount = 0;
  private _lives = 3;
  private _timer = 400;
  private _timerRunning = false;

  constructor() {
    super('Game');
  }

  create(): void {
    // --- Generate level ---
    const levelData = generateLevel(LEVEL_CONFIG);

    // --- Parallax backgrounds ---
    this._createParallaxBackgrounds(levelData);

    // --- Create static groups ---
    this.groundTiles = this.physics.add.staticGroup();
    this.platformTiles = this.physics.add.staticGroup();
    this.pipeTiles = this.physics.add.staticGroup();
    this.brickGroup = this.physics.add.staticGroup();

    // --- Build level from generated data ---
    this._buildLevel(levelData);

    // --- Create player ---
    this.player = new Player(this, 100, 300);
    this.player.setLives(this._lives);

    // --- Spawn goombas ---
    for (const enemy of levelData.enemies) {
      const x = enemy.col * TILE_SIZE + TILE_SIZE / 2;
      const y = enemy.row * TILE_SIZE + TILE_SIZE / 2;
      const goomba = new Goomba(this, x, y, enemy.direction);
      this.goombas.push(goomba);
    }

    // --- Collisions ---
    this._setupColliders(levelData);

    // --- Camera ---
    this.cameras.main.setBounds(0, 0, levelData.flag.col * TILE_SIZE + TILE_SIZE * 3, 600);
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);
    this.physics.world.setBounds(0, 0, levelData.flag.col * TILE_SIZE + TILE_SIZE * 3, 600);

    // --- HUD scene ---
    this._launchHUD();

    // --- Timer ---
    this._startTimer();

    // --- Event listeners ---
    this._setupEventListeners();

    // --- Listen for fireball spawn events from player ---
    this.events.on('player-fire', (data: { x: number; y: number; direction: number }) => {
      this._spawnFireball(data.x, data.y, data.direction as 1 | -1);
    });

    // --- World bounds: fireball destruction ---
    this.physics.world.on('worldbounds', (body: Phaser.Physics.Arcade.Body) => {
      const obj = body.gameObject;
      if (obj instanceof Fireball && obj.active) {
        obj.onWorldBoundsHit();
      }
    });
  }

  update(time: number, delta: number): void {
    this.player.update(time, delta);

    // Update goombas
    for (const goomba of this.goombas) {
      if (!goomba.active) continue;
      goomba.update(time, delta);

      // Edge detection
      const hasGround =
        goomba.hasGroundAhead(this.groundTiles) ||
        goomba.hasGroundAhead(this.platformTiles);
      if (!hasGround) {
        const body = goomba.body as Phaser.Physics.Arcade.Body;
        if (body.blocked.down) {
          goomba.reverseDirection();
        }
      }
    }

    // Clean up destroyed fireballs
    this.fireballs = this.fireballs.filter((fb) => fb.active);

    // Fall death: if player falls below world
    if (this.player.y > 700 && this.player.playerState !== 'dead') {
      this.player.takeDamage();
    }

    // Parallax scroll
    this._updateParallax();
  }

  // ============================================================
  // Parallax Backgrounds
  // ============================================================

  private _createParallaxBackgrounds(levelData: LevelData): void {
    const worldWidth = levelData.flag.col * TILE_SIZE + TILE_SIZE * 3;

    // Layer 1: clouds (far, slow)
    this.bgLayer1 = this.add.tileSprite(
      worldWidth / 2,
      300,
      worldWidth,
      600,
      'backgrounds',
      'background_clouds'
    );
    this.bgLayer1.setScrollFactor(0);
    this.bgLayer1.setDepth(0);
    this.bgLayer1.setAlpha(0.7);

    // Layer 2: hills (mid, medium speed)
    this.bgLayer2 = this.add.tileSprite(
      worldWidth / 2,
      400,
      worldWidth,
      600,
      'backgrounds',
      'background_color_hills'
    );
    this.bgLayer2.setScrollFactor(0);
    this.bgLayer2.setDepth(0);
    this.bgLayer2.setAlpha(0.6);
  }

  private _updateParallax(): void {
    const camX = this.cameras.main.scrollX;

    // Layer 1 scrolls at 0.2x camera speed
    this.bgLayer1.setTilePosition(camX * 0.2, 0);

    // Layer 2 scrolls at 0.5x camera speed
    this.bgLayer2.setTilePosition(camX * 0.5, 0);
  }

  // ============================================================
  // Level Building from LevelData
  // ============================================================

  private _buildLevel(levelData: LevelData): void {
    this._createGround(levelData);
    this._createPlatforms(levelData);
    this._createPipes(levelData);
    this._createQuestionBlocks(levelData);
    this._createBrickBlocks(levelData);
    this._createCoins(levelData);
    this._createFlag(levelData);
  }

  private _createGround(levelData: LevelData): void {
    const groundTilesSet = new Set<string>();

    for (const tile of levelData.ground) {
      const key = `${tile.col},${tile.row}`;
      if (groundTilesSet.has(key)) continue;
      groundTilesSet.add(key);

      const x = tile.col * TILE_SIZE + TILE_SIZE / 2;
      const y = tile.row * TILE_SIZE + TILE_SIZE / 2;

      if (tile.row === GROUND_ROW) {
        // Top layer — grass surface
        this.groundTiles.create(x, y, 'tiles', 'terrain_grass_block_top');
      } else {
        // Bottom layer — dirt
        this.groundTiles.create(x, y, 'tiles', 'terrain_grass_block');
      }
    }
  }

  private _createPlatforms(levelData: LevelData): void {
    for (const platform of levelData.platforms) {
      for (let i = 0; i < platform.width; i++) {
        const tileX = (platform.col + i) * TILE_SIZE + TILE_SIZE / 2;
        const tileY = platform.row * TILE_SIZE + TILE_SIZE / 2;
        this.platformTiles.create(tileX, tileY, 'tiles', 'terrain_grass_block_top');
      }
    }
  }

  private _createPipes(levelData: LevelData): void {
    for (const pipe of levelData.pipes) {
      for (let h = 0; h < pipe.height; h++) {
        const tileX = pipe.col * TILE_SIZE + TILE_SIZE / 2;
        const tileY = (GROUND_ROW - 1 - h) * TILE_SIZE + TILE_SIZE / 2;
        this.pipeTiles.create(tileX, tileY, 'tiles', 'block_green');
      }
    }
  }

  private _createQuestionBlocks(levelData: LevelData): void {
    const contentMap: Record<string, PowerUpType | 'coin'> = {
      mushroom: 'mushroom',
      fire_flower: 'fire_flower',
      one_up: 'one_up',
      coin: 'coin',
    };

    for (const qb of levelData.questionBlocks) {
      const x = qb.col * TILE_SIZE + TILE_SIZE / 2;
      const y = qb.row * TILE_SIZE + TILE_SIZE / 2;

      const sprite = this.physics.add.staticSprite(x, y, 'tiles', 'block_exclamation');
      this.questionBlocks.push({
        sprite,
        content: contentMap[qb.content],
        hit: false,
      });
    }
  }

  private _createBrickBlocks(levelData: LevelData): void {
    for (const brick of levelData.brickBlocks) {
      const x = brick.col * TILE_SIZE + TILE_SIZE / 2;
      const y = brick.row * TILE_SIZE + TILE_SIZE / 2;
      this.brickGroup.create(x, y, 'tiles', 'brick_brown');
    }
  }

  private _createCoins(levelData: LevelData): void {
    const frames = ['coin_gold_side', 'coin_gold'];

    for (const coinData of levelData.coins) {
      const x = coinData.col * TILE_SIZE + TILE_SIZE / 2;
      const y = coinData.row * TILE_SIZE + TILE_SIZE / 2;
      const frame = frames[Math.floor(Math.random() * frames.length)];
      const coin = new Coin(this, x, y, frame);
      this.coins.push(coin);
    }
  }

  private _createFlag(levelData: LevelData): void {
    const x = levelData.flag.col * TILE_SIZE + TILE_SIZE / 2;
    const y = GROUND_ROW * TILE_SIZE + TILE_SIZE / 2 - TILE_SIZE;

    this.flagSprite = this.physics.add.staticSprite(x, y, 'tiles', 'flag_red_a');
    this.flagSprite.setSize(16, 64);
  }

  // ============================================================
  // Collision Setup
  // ============================================================

  private _setupColliders(levelData: LevelData): void {
    // Player vs static tiles
    this.physics.add.collider(this.player, this.groundTiles);
    this.physics.add.collider(this.player, this.platformTiles);
    this.physics.add.collider(this.player, this.pipeTiles);
    this.physics.add.collider(this.player, this.brickGroup);

    // Question blocks: collision + bump detection
    this._setupQuestionBlockCollisions();

    // Goombas vs static tiles
    for (const goomba of this.goombas) {
      this.physics.add.collider(goomba, this.groundTiles);
      this.physics.add.collider(goomba, this.platformTiles);
      this.physics.add.collider(goomba, this.pipeTiles);
      this.physics.add.collider(goomba, this.brickGroup);
    }

    // Player vs goombas
    this._setupPlayerGoombaOverlaps();

    // Player vs coins
    this._setupPlayerCoinOverlaps();

    // Player vs power-ups
    this._setupPlayerPowerUpOverlaps();

    // Player vs flag
    this.physics.add.overlap(
      this.player,
      this.flagSprite,
      () => {
        this._onFlagTouch();
      },
      undefined,
      this
    );

    // Fireball vs tiles and goombas are set up per-fireball in _spawnFireball()
    // since fireballs are spawned dynamically.
  }

  // ============================================================
  // Question Block Bump Detection
  // ============================================================

  private _setupQuestionBlockCollisions(): void {
    for (const qb of this.questionBlocks) {
      this.physics.add.overlap(
        this.player,
        qb.sprite,
        () => {
          if (qb.hit) return;
          const playerBody = this.player.body as Phaser.Physics.Arcade.Body;
          // Player hitting from below
          if (playerBody.blocked.up || playerBody.touching.up) {
            this._hitQuestionBlock(qb);
          }
        },
        undefined,
        this
      );
    }
  }

  private _hitQuestionBlock(qbData: QuestionBlockData): void {
    qbData.hit = true;
    const block = qbData.sprite;

    // Bounce animation
    const originalY = block.y;
    this.tweens.add({
      targets: block,
      y: originalY - 8,
      duration: 80,
      ease: 'Quad.easeOut',
      yoyo: true,
      onComplete: () => {
        block.setY(originalY);
      },
    });

    // Change to hit state
    block.setTexture('tiles', 'block_exclamation_active');

    // Spawn item above block
    const itemX = block.x;
    const itemY = block.y - 64;

    if (qbData.content === 'coin') {
      const coin = new Coin(this, itemX, itemY, 'coin_gold');
      this.coins.push(coin);
      // Auto-collect with a pop animation (classic Mario coin-from-block)
      this.time.delayedCall(200, () => {
        this._collectCoin(coin);
      });
    } else {
      const powerUp = new PowerUp(this, itemX, itemY, qbData.content as PowerUpType);
      this.powerUps.push(powerUp);

      // Add physics and collisions for the power-up
      this.physics.add.collider(powerUp, this.groundTiles);
      this.physics.add.collider(powerUp, this.platformTiles);
      this.physics.add.collider(powerUp, this.pipeTiles);
      this.physics.add.collider(powerUp, this.brickGroup);
      this.physics.add.overlap(this.player, powerUp, () => {
        this._collectPowerUp(powerUp);
      });
    }

    this.sound.play('sfx_bump', { volume: 0.5 });
  }

  // ============================================================
  // Player-Entity Overlaps
  // ============================================================

  private _setupPlayerGoombaOverlaps(): void {
    for (const goomba of this.goombas) {
      this.physics.add.overlap(this.player, goomba, () => {
        goomba.handlePlayerOverlap(this.player);
      });
    }
  }

  private _setupPlayerCoinOverlaps(): void {
    for (const coin of this.coins) {
      this.physics.add.overlap(this.player, coin, () => {
        this._collectCoin(coin);
      });
    }
  }

  private _setupPlayerPowerUpOverlaps(): void {
    // Note: power-ups are spawned dynamically from ? blocks,
    // so we use the array directly
    // Overlaps are set up when power-ups are spawned in _hitQuestionBlock
    // But we also need to handle power-ups that might be pre-placed
  }

  private _collectCoin(coin: Coin): void {
    if (!coin.active) return;
    coin.collect();
    this.player.addScore(10);
    this._coinCount++;
    this._emitHUDUpdate();
  }

  private _collectPowerUp(powerUp: PowerUp): void {
    if (!powerUp.active) return;
    powerUp.collect(this.player);
  }

  // ============================================================
  // Fireball Logic
  // ============================================================

  private _spawnFireball(x: number, y: number, direction: 1 | -1): void {
    const fireball = new Fireball(this, x, y, direction, () => {
      this.events.emit('fireball-destroyed');
    });
    this.fireballs.push(fireball);

    // Re-setup fireball colliders for the new fireball
    this.physics.add.collider(fireball, this.groundTiles, () => {
      if (fireball.active) fireball.onTileHit();
    });
    this.physics.add.collider(fireball, this.platformTiles, () => {
      if (fireball.active) fireball.onTileHit();
    });
    this.physics.add.collider(fireball, this.pipeTiles, () => {
      if (fireball.active) fireball.onTileHit();
    });
    this.physics.add.collider(fireball, this.brickGroup, () => {
      if (fireball.active) fireball.onTileHit();
    });

    // Fireball vs goombas
    for (const goomba of this.goombas) {
      this.physics.add.overlap(fireball, goomba, () => {
        if (fireball.active && goomba.active) {
          this._fireballHitGoomba(fireball, goomba);
        }
      });
    }
  }

  private _fireballHitGoomba(fireball: Fireball, goomba: Goomba): void {
    if (!fireball.active || !goomba.active) return;

    // Award points
    this.player.addScore(100);
    this.sound.play('sfx_disappear', { volume: 0.5 });

    // Kill goomba with squash animation
    goomba.kill();

    // Destroy fireball
    fireball.onEnemyHit();
  }

  // ============================================================
  // Flag Touch — Level Clear
  // ============================================================

  private _onFlagTouch(): void {
    this.sound.play('sfx_gem', { volume: 0.5 });

    // Bonus for remaining time
    this.player.addScore(this._timer * 10);

    // Stop the timer
    this._timerRunning = false;

    // Transition to LevelClear
    this.time.delayedCall(500, () => {
      this.scene.stop('HUD');
      this.scene.start('LevelClear', {
        score: this._score,
        coins: this._coinCount,
        time: this._timer,
      });
    });
  }

  // ============================================================
  // HUD Scene Integration
  // ============================================================

  private _launchHUD(): void {
    this.scene.launch('HUD', {
      score: this._score,
      coins: this._coinCount,
      lives: this._lives,
      time: this._timer,
    });
  }

  private _emitHUDUpdate(): void {
    const hud = this.scene.get('HUD');
    if (hud && hud.scene.isActive()) {
      hud.events.emit('update', {
        score: this._score,
        coins: this._coinCount,
        lives: this._lives,
        time: this._timer,
      });
    }
  }

  // ============================================================
  // Timer
  // ============================================================

  private _startTimer(): void {
    this._timerRunning = true;

    // Decrease timer every second
    this.time.addEvent({
      delay: 1000,
      callback: () => {
        if (!this._timerRunning) return;

        this._timer--;
        this._emitHUDUpdate();

        if (this._timer <= 0) {
          this._timer = 0;
          this._timerRunning = false;
          // Timer ran out → player death
          if (this.player.playerState !== 'dead') {
            this.player.takeDamage();
          }
        }
      },
      loop: true,
    });
  }

  // ============================================================
  // Event Listeners
  // ============================================================

  private _setupEventListeners(): void {
    this.events.on('score-updated', (score: number) => {
      this._score = score;
      this._emitHUDUpdate();
    });

    this.events.on('lives-updated', (lives: number) => {
      this._lives = lives;
      this._emitHUDUpdate();
    });

    this.events.on('life-added', (count: number) => {
      this._lives += count;
      this.events.emit('lives-updated', this._lives);
    });

    this.events.on('player-dead', () => {
      this._lives--;
      this.events.emit('lives-updated', this._lives);
      if (this._lives <= 0) {
        this.time.delayedCall(1500, () => {
          this.scene.stop('HUD');
          this.scene.start('GameOver', {
            finalScore: this._score,
            coins: this._coinCount,
          });
        });
      } else {
        this.time.delayedCall(1000, () => {
          this._respawnPlayer();
        });
      }
    });
  }

  // ============================================================
  // Respawn
  // ============================================================

  private _respawnPlayer(): void {
    this.player.destroy();

    this.player = new Player(this, 100, 300);
    this.player.setLives(this._lives);

    // Re-add all colliders for the new player
    this.physics.add.collider(this.player, this.groundTiles);
    this.physics.add.collider(this.player, this.platformTiles);
    this.physics.add.collider(this.player, this.pipeTiles);
    this.physics.add.collider(this.player, this.brickGroup);

    this._setupQuestionBlockCollisions();
    this._setupPlayerGoombaOverlaps();
    this._setupPlayerCoinOverlaps();

    // Player vs flag
    this.physics.add.overlap(
      this.player,
      this.flagSprite,
      () => {
        this._onFlagTouch();
      },
      undefined,
      this
    );

    // Re-add camera follow
    this.cameras.main.stopFollow();
    this.cameras.main.startFollow(this.player, true, 0.08, 0.08);

    // Re-add fire events (remove old listeners first)
    this.events.removeAllListeners('player-fire');
    this.events.on('player-fire', (data: { x: number; y: number; direction: number }) => {
      this._spawnFireball(data.x, data.y, data.direction as 1 | -1);
    });
  }
}
