import Phaser from 'phaser';

export default class HUD extends Phaser.Scene {
  private scoreText!: Phaser.GameObjects.Text;
  private coinIcon!: Phaser.GameObjects.Image;
  private coinText!: Phaser.GameObjects.Text;
  private livesIcon!: Phaser.GameObjects.Image;
  private livesText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private muteButton!: Phaser.GameObjects.Text;

  private _muted = false;

  // Timer flash tween reference
  private _timerFlashTween: Phaser.Tweens.Tween | null = null;

  constructor() {
    super('HUD');
  }

  create(data: { score: number; coins: number; lives: number; time: number }): void {
    const textStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontSize: '18px',
      color: '#ffffff',
      fontFamily: 'monospace',
      stroke: '#000000',
      strokeThickness: 3,
    };

    // --- Score ---
    this.add.text(16, 16, 'SCORE: ', { ...textStyle }).setScrollFactor(0).setDepth(1000);
    this.scoreText = this.add
      .text(90, 16, String(data.score).padStart(6, '0'), textStyle)
      .setScrollFactor(0)
      .setDepth(1000);

    // --- Coins ---
    this.coinIcon = this.add
      .image(220, 24, 'tiles', 'hud_coin')
      .setScrollFactor(0)
      .setDepth(1000)
      .setScale(0.3);
    this.coinText = this.add
      .text(236, 16, `x${data.coins}`, textStyle)
      .setScrollFactor(0)
      .setDepth(1000);

    // --- Lives ---
    this.livesIcon = this.add
      .image(400, 24, 'tiles', 'hud_player_green')
      .setScrollFactor(0)
      .setDepth(1000)
      .setScale(0.3);
    this.livesText = this.add
      .text(416, 16, `x${data.lives}`, textStyle)
      .setScrollFactor(0)
      .setDepth(1000);

    // --- Timer ---
    this.timerText = this.add
      .text(560, 16, `TIME: ${data.time}`, textStyle)
      .setScrollFactor(0)
      .setDepth(1000);

    // --- Mute toggle ---
    this.muteButton = this.add
      .text(730, 16, this._muted ? '\u{1F507}' : '\u{1F50A}', {
        ...textStyle,
        fontSize: '20px',
      })
      .setScrollFactor(0)
      .setDepth(1000)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this._toggleMute());

    // --- Listen for updates from Game scene ---
    this.events.on('update', this._handleUpdate, this);
  }

  private _handleUpdate(data: {
    score?: number;
    coins?: number;
    lives?: number;
    time?: number;
  }): void {
    if (data.score !== undefined) {
      this.scoreText.setText(String(data.score).padStart(6, '0'));
    }

    if (data.coins !== undefined) {
      this.coinText.setText(`x${data.coins}`);
    }

    if (data.lives !== undefined) {
      this.livesText.setText(`x${data.lives}`);
    }

    if (data.time !== undefined) {
      this.timerText.setText(`TIME: ${data.time}`);

      // Timer flash red when <= 100
      if (data.time <= 100) {
        this._startTimerFlash();
      } else {
        this._stopTimerFlash();
        this.timerText.setColor('#ffffff');
      }
    }
  }

  private _startTimerFlash(): void {
    if (this._timerFlashTween) return;

    this._timerFlashTween = this.tweens.add({
      targets: this.timerText,
      color: { from: '#ffffff', to: '#ff4444' },
      duration: 400,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }

  private _stopTimerFlash(): void {
    if (this._timerFlashTween) {
      this._timerFlashTween.destroy();
      this._timerFlashTween = null;
    }
  }

  private _toggleMute(): void {
    this._muted = !this._muted;
    this.sound.mute = this._muted;
    this.muteButton.setText(this._muted ? '\u{1F507}' : '\u{1F50A}');
    this.events.emit('mute', this._muted);
  }
}
