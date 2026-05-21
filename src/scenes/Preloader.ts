import Phaser from 'phaser';

export default class Preloader extends Phaser.Scene {
  constructor() {
    super('Preloader');
  }

  preload(): void {
    // --- Load tile atlas ---
    this.load.atlasXML(
      'tiles',
      'assets/tiles/atlas.png',
      'assets/tiles/atlas.xml'
    );

    // --- Load character atlas ---
    this.load.atlasXML(
      'characters',
      'assets/characters/atlas.png',
      'assets/characters/atlas.xml'
    );

    // --- Load enemy atlas ---
    this.load.atlasXML(
      'enemies',
      'assets/enemies/atlas.png',
      'assets/enemies/atlas.xml'
    );

    // --- Load background atlas ---
    this.load.atlasXML(
      'backgrounds',
      'assets/backgrounds/atlas.png',
      'assets/backgrounds/atlas.xml'
    );

    // --- Load audio ---
    this.load.audio('sfx_bump', 'assets/audio/sfx_bump.ogg');
    this.load.audio('sfx_coin', 'assets/audio/sfx_coin.ogg');
    this.load.audio('sfx_disappear', 'assets/audio/sfx_disappear.ogg');
    this.load.audio('sfx_gem', 'assets/audio/sfx_gem.ogg');
    this.load.audio('sfx_hurt', 'assets/audio/sfx_hurt.ogg');
    this.load.audio('sfx_jump-high', 'assets/audio/sfx_jump-high.ogg');
    this.load.audio('sfx_jump', 'assets/audio/sfx_jump.ogg');
    this.load.audio('sfx_magic', 'assets/audio/sfx_magic.ogg');
    this.load.audio('sfx_select', 'assets/audio/sfx_select.ogg');
    this.load.audio('sfx_throw', 'assets/audio/sfx_throw.ogg');
  }

  create(): void {
    // --- Create player animations ---
    this.anims.create({
      key: 'player-idle',
      frames: [{ key: 'characters', frame: 'character_green_idle' }],
      frameRate: 1,
    });

    this.anims.create({
      key: 'player-walk',
      frames: [
        { key: 'characters', frame: 'character_green_walk_a' },
        { key: 'characters', frame: 'character_green_walk_b' },
      ],
      frameRate: 10,
      repeat: -1,
    });

    this.anims.create({
      key: 'player-jump',
      frames: [{ key: 'characters', frame: 'character_green_jump' }],
      frameRate: 1,
    });

    this.anims.create({
      key: 'player-hit',
      frames: [{ key: 'characters', frame: 'character_green_hit' }],
      frameRate: 1,
    });

    // --- Create enemy (slime/goomba) animations ---
    this.anims.create({
      key: 'goomba-walk',
      frames: [
        { key: 'enemies', frame: 'slime_normal_walk_a' },
        { key: 'enemies', frame: 'slime_normal_walk_b' },
      ],
      frameRate: 6,
      repeat: -1,
    });

    this.anims.create({
      key: 'goomba-squash',
      frames: [{ key: 'enemies', frame: 'slime_normal_flat' }],
      frameRate: 1,
    });

    // Start the Game scene
    this.scene.start('Game');
  }
}
