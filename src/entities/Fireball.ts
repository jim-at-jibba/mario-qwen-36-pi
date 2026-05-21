import Phaser from 'phaser';

export type FireballDestroyCallback = () => void;

/**
 * Fireball projectile entity.
 * Spawned by the player in fire state, travels horizontally,
 * kills enemies on hit, destroyed on tile/world-bounds contact.
 * Auto-destroys after 3 seconds.
 */
export default class Fireball extends Phaser.Physics.Arcade.Sprite {
  static readonly SPEED = 400; // px/s
  static readonly LIFETIME = 3000; // ms
  static readonly RADIUS = 8; // px

  private _onDestroy?: FireballDestroyCallback;
  private _isDestroying = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    direction: 1 | -1,
    onDestroy?: FireballDestroyCallback
  ) {
    super(scene, x, y, 'tiles', 'fireball');

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this._onDestroy = onDestroy;

    this._setupBody();
    this._launch(direction);
    this._setupLifetime();
  }

  private _setupBody(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(Fireball.RADIUS);
    body.setAllowGravity(false);
    body.setCollideWorldBounds(true);
    body.onWorldBounds = true; // Enable world bounds events
  }

  private _launch(direction: 1 | -1): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(direction * Fireball.SPEED);
    // Small upward bias so fireball arcs slightly (classic Mario feel)
    body.setVelocityY(100);
  }

  private _setupLifetime(): void {
    this.scene.time.delayedCall(Fireball.LIFETIME, () => {
      this._destroy();
    });
  }

  /**
   * Called from Game scene on world bounds collision.
   */
  onWorldBoundsHit(): void {
    this._destroy();
  }

  /**
   * Called from Game scene when fireball hits a tile/ground.
   */
  onTileHit(): void {
    this._destroy();
  }

  /**
   * Called from Game scene when fireball hits a goomba.
   */
  onEnemyHit(): void {
    this._destroy();
  }

  private _destroy(): void {
    if (!this.active || this._isDestroying) return;
    this._isDestroying = true;

    // Small puff effect: brief scale-up and fade
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.5,
      scaleY: 1.5,
      alpha: 0,
      duration: 150,
      ease: 'Power2',
      onComplete: () => {
        this.setActive(false);
        this.setVisible(false);
        this.destroy();
        this._onDestroy?.();
      },
    });
  }
}
