import Phaser from 'phaser';
import Player from './Player';

/**
 * Goomba enemy that patrols horizontally, reverses on walls/edges,
 * and handles stomp vs damage collision with the player.
 */
export default class Goomba extends Phaser.Physics.Arcade.Sprite {
  private _direction: number = 1; // 1 = right, -1 = left
  private _speed = 50; // px/s
  private _isStomped = false;
  private _isDestroyed = false;

  constructor(scene: Phaser.Scene, x: number, y: number, direction: 1 | -1 = -1) {
    super(scene, x, y, 'enemies', 'slime_normal_rest');

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this._direction = direction;

    this._setupBody();
    this._setupAnimations();
    this._startMoving();
  }

  private _setupBody(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(48, 48);
    body.setOffset(8, 16); // Center the hitbox within 64x64 sprite
    body.setCollideWorldBounds(true);
    body.setBounce(0);
    body.setDragX(0);
  }

  private _setupAnimations(): void {
    this.play('goomba-walk', true);
  }

  private _startMoving(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(this._direction * this._speed);
    // Face the initial movement direction
    this.setFlipX(this._direction === -1);
  }

  /**
   * Called from the scene's update loop.
   * Handles wall/edge reversal and stomp detection.
   */
  update(_time: number, _delta: number): void {
    if (this._isStomped || this._isDestroyed) return;

    const body = this.body as Phaser.Physics.Arcade.Body;

    // Reverse on wall collision
    if (body.blocked.left || body.blocked.right) {
      this.reverseDirection();
    }
  }

  reverseDirection(): void {
    this._direction *= -1;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(this._direction * this._speed);
    // Flip sprite to face movement direction
    this.setFlipX(this._direction === -1);
  }

  /**
   * Check if there's ground ahead. Called by the scene to handle edge detection.
   * Returns true if ground is detected within range.
   */
  hasGroundAhead(groundTiles: Phaser.Physics.Arcade.StaticGroup): boolean {
    if (this._isStomped || this._isDestroyed) return true;

    const sensorX = this.x + this._direction * 32; // 32px ahead
    const sensorY = this.y + 32; // 32px below center (at feet level)

    // Check tile overlap at the sensor point (world coordinates)
    const checkX = sensorX;
    const checkY = sensorY;

    // Check if there's ground at the sensor position using overlap test
    const children = groundTiles.getChildren();
    for (const child of children) {
      const tile = child as Phaser.GameObjects.GameObject;
      if (!tile.getBounds) continue;
      const bounds = tile.getBounds();
      if (checkX >= bounds.left && checkX <= bounds.right &&
          checkY >= bounds.top && checkY <= bounds.bottom) {
        return true;
      }
    }

    return false;
  }

  /**
   * Handle overlap with the player. Determines if it's a stomp or damage.
   */
  handlePlayerOverlap(player: Player): void {
    if (this._isStomped || this._isDestroyed) return;
    if (player.isDead || player.isInvincible) return;

    const playerBody = (player.body as Phaser.Physics.Arcade.Body);
    const goombaBody = (this.body as Phaser.Physics.Arcade.Body);

    // Stomp detection: player falling and player center is above goomba center
    // (meaning the player is coming from above, landing on the goomba)
    const isStomping = playerBody.velocity.y > 0 &&
      playerBody.center.y < goombaBody.center.y;

    if (isStomping) {
      this._stomp(player);
    } else {
      player.takeDamage();
    }
  }

  private _stomp(player: Player): void {
    this._isStomped = true;

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(0);
    body.setAllowGravity(false);

    // Play squash animation
    this.play('goomba-squash', true);

    // Flatten the body to match squash visual
    body.setSize(48, 16);
    body.setOffset(8, 48);

    // Award points
    player.addScore(100);

    // Play stomp sound
    this.scene.sound.play('sfx_disappear', { volume: 0.5 });

    // Bounce player upward slightly
    const playerBody = (player.body as Phaser.Physics.Arcade.Body);
    playerBody.setVelocityY(-300);

    // Destroy after 300ms
    this.scene.time.delayedCall(300, () => {
      this._destroy();
    });
  }

  private _destroy(): void {
    this._isDestroyed = true;
    this.destroy();
  }

  /**
   * Kill the goomba externally (e.g., by fireball).
   * Plays squash animation and schedules destruction.
   */
  kill(): void {
    if (this._isStomped || this._isDestroyed) return;
    this._isStomped = true;

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityX(0);
    body.setAllowGravity(false);
    this.play('goomba-squash', true);
    body.setSize(48, 16);
    body.setOffset(8, 48);

    this.scene.time.delayedCall(300, () => {
      this._destroy();
    });
  }
}
