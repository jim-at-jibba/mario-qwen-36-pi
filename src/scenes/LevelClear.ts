import Phaser from 'phaser';

export default class LevelClear extends Phaser.Scene {
  constructor() {
    super('LevelClear');
  }

  init(data: { score: number; coins: number; time: number }): void {
    this._score = data.score ?? 0;
    this._coins = data.coins ?? 0;
    this._time = data.time ?? 0;
  }

  private _score = 0;
  private _coins = 0;
  private _time = 0;
  private _restartText!: Phaser.GameObjects.Text;

  create(): void {
    // Stop HUD overlay
    this.scene.stop('HUD');

    // Bright gold-tinted background
    this.add.rectangle(400, 300, 800, 600, 0x1a1a2e, 0.92).setDepth(0);

    // Fade in
    this.cameras.main.fadeIn(500, 0, 0, 0);

    // Play level clear sound
    this.sound.play('sfx_gem', { volume: 0.5 });

    // "LEVEL CLEAR!" title
    this.add
      .text(400, 100, 'LEVEL CLEAR!', {
        fontSize: '56px',
        color: '#ffd700',
        fontFamily: 'monospace',
        stroke: '#000000',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(1);

    // Score breakdown
    const coinBonus = this._coins * 10;
    const timeBonus = this._time * 10;
    const totalScore = this._score + coinBonus + timeBonus;

    const breakdownStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontSize: '20px',
      color: '#ffffff',
      fontFamily: 'monospace',
      stroke: '#000000',
      strokeThickness: 3,
    };

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      ...breakdownStyle,
      color: '#cccccc',
    };

    // Base score
    this.add
      .text(250, 200, 'Base Score:', labelStyle)
      .setOrigin(0.5, 0.5)
      .setDepth(1);
    this.add
      .text(550, 200, String(this._score).padStart(6, '0'), breakdownStyle)
      .setOrigin(0.5, 0.5)
      .setDepth(1);

    // Coin bonus
    this.add
      .text(250, 240, `Coin Bonus (x${this._coins}):`, labelStyle)
      .setOrigin(0.5, 0.5)
      .setDepth(1);
    this.add
      .text(550, 240, `+${String(coinBonus).padStart(6, '0')}`, breakdownStyle)
      .setOrigin(0.5, 0.5)
      .setDepth(1);

    // Time bonus
    this.add
      .text(250, 280, `Time Bonus (${this._time}s):`, labelStyle)
      .setOrigin(0.5, 0.5)
      .setDepth(1);
    this.add
      .text(550, 280, `+${String(timeBonus).padStart(6, '0')}`, breakdownStyle)
      .setOrigin(0.5, 0.5)
      .setDepth(1);

    // Separator line
    this.add
      .line(400, 320, 300, 0, 300, 0, 0xffd700)
      .setDepth(1)
      .setLineWidth(2);

    // Total
    this.add
      .text(250, 350, 'TOTAL:', {
        ...breakdownStyle,
        fontSize: '24px',
        color: '#ffd700',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(1);
    this.add
      .text(550, 350, String(totalScore).padStart(6, '0'), {
        ...breakdownStyle,
        fontSize: '24px',
        color: '#ffd700',
      })
      .setOrigin(0.5, 0.5)
      .setDepth(1);

    // Celebration particles (confetti)
    this._createConfetti();

    // Restart prompt
    this._restartText = this.add
      .text(400, 460, 'PRESS SPACE TO PLAY AGAIN', {
        fontSize: '20px',
        color: '#aaaaaa',
        fontFamily: 'monospace',
        stroke: '#000000',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(1)
      .setInteractive({ useHandCursor: true });

    // Blink animation for restart text
    this.tweens.add({
      targets: this._restartText,
      alpha: 0.3,
      duration: 600,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });

    // Restart on space or click
    this.input.keyboard!.on('keydown-SPACE', () => this._restart());
    this._restartText.on('pointerdown', () => this._restart());
  }

  private _createConfetti(): void {
    const colors = [0xff4444, 0x44ff44, 0x4444ff, 0xffff44, 0xff44ff, 0x44ffff, 0xffd700];

    for (let i = 0; i < 50; i++) {
      const x = Phaser.Math.Between(0, 800);
      const y = Phaser.Math.Between(-100, -20);
      const color = colors[Phaser.Math.Between(0, colors.length - 1)];

      const particle = this.add.rectangle(x, y, 6, 6, color).setDepth(2);

      this.tweens.add({
        targets: particle,
        y: 700,
        x: x + Phaser.Math.Between(-100, 100),
        rotation: Phaser.Math.FloatBetween(-6, 6),
        duration: Phaser.Math.Between(1500, 3000),
        delay: Phaser.Math.Between(0, 1000),
        ease: 'Sine.easeIn',
      });
    }
  }

  private _restart(): void {
    this.scene.start('Game');
  }
}
