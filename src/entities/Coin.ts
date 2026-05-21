import Phaser from 'phaser';

/**
 * Coin collectible entity.
 * Floating coin with bob animation. On player overlap:
 * destroy, +10 points, play sfx_coin.ogg.
 */
export default class Coin extends Phaser.Physics.Arcade.Sprite {
  private _isCollected = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    frameName: string = 'coin_gold_side'
  ) {
    super(scene, x, y, 'tiles', frameName);

    scene.add.existing(this);
    scene.physics.add.existing(this, true); // static body

    this._setupBody();
    this._startBobAnimation();
  }

  private _setupBody(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(32, 48);
    body.setOffset(16, 8);
  }

  private _startBobAnimation(): void {
    // Gentle bob up and down
    this.scene.tweens.add({
      targets: this,
      y: this.y - 5,
      duration: 800,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });

    // Slight rotation for visual flair
    this.scene.tweens.add({
      targets: this,
      angle: 5,
      duration: 1200,
      ease: 'Sine.easeInOut',
      yoyo: true,
      repeat: -1,
    });
  }

  /**
   * Handle overlap with the player.
   */
  collect(): void {
    if (this._isCollected || !this.active) return;
    this._isCollected = true;

    // Play coin sound
    this.scene.sound.play('sfx_coin', { volume: 0.5 });

    // Animate collection: pop up and fade
    this.scene.tweens.add({
      targets: this,
      y: this.y - 30,
      alpha: 0,
      duration: 300,
      ease: 'Power2',
      onComplete: () => {
        this.setActive(false);
        this.setVisible(false);
        this.destroy();
      },
    });
  }
}
