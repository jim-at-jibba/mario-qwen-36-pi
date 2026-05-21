import Phaser from 'phaser';

export default class GameOver extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  init(data: { finalScore: number; coins: number }): void {
    this._finalScore = data.finalScore ?? 0;
    this._coins = data.coins ?? 0;
  }

  private _finalScore = 0;
  private _coins = 0;
  private _restartText!: Phaser.GameObjects.Text;

  create(): void {
    // Stop HUD overlay
    this.scene.stop('HUD');

    // Dark background
    this.add.rectangle(400, 300, 800, 600, 0x000000, 0.85).setDepth(0);

    // Fade in
    this.cameras.main.fadeIn(500, 0, 0, 0);

    // "GAME OVER" title
    this.add
      .text(400, 180, 'GAME OVER', {
        fontSize: '64px',
        color: '#ff4444',
        fontFamily: 'monospace',
        stroke: '#000000',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setDepth(1);

    // Final stats
    const statsStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontSize: '24px',
      color: '#ffffff',
      fontFamily: 'monospace',
      stroke: '#000000',
      strokeThickness: 3,
    };

    this.add
      .text(400, 280, `SCORE: ${String(this._finalScore).padStart(6, '0')}`, statsStyle)
      .setOrigin(0.5)
      .setDepth(1);

    this.add
      .text(400, 320, `COINS: ${this._coins}`, statsStyle)
      .setOrigin(0.5)
      .setDepth(1);

    // Restart prompt
    this._restartText = this.add
      .text(400, 440, 'PRESS SPACE TO RESTART', {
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

  private _restart(): void {
    this.scene.start('Game');
  }
}
