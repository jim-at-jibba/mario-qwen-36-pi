import Phaser from 'phaser';
import Player from './Player';

export type PowerUpType = 'mushroom' | 'fire_flower' | 'one_up';

/**
 * Power-up entity that spawns from ? blocks.
 * Types: mushroom (grow), fire_flower (fire state), one_up (extra life).
 * Pops upward when spawned, then falls with gravity.
 */
export default class PowerUp extends Phaser.Physics.Arcade.Sprite {
  static readonly POP_VELOCITY = -200;
  static readonly MOVE_SPEED = 60; // horizontal slide speed

  private _type: PowerUpType;
  private _isCollected = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    type: PowerUpType
  ) {
    const frameMap: Record<PowerUpType, string> = {
      mushroom: 'mushroom_red',
      fire_flower: 'star', // fallback since fire_flower doesn't exist
      one_up: 'mushroom_brown',
    };

    super(scene, x, y, 'tiles', frameMap[type]);

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this._type = type;

    this._setupBody();
    this._popUp();
  }

  private _setupBody(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(40, 40);
    body.setOffset(12, 12);
    // Initially no gravity — we'll enable it after pop
    body.setAllowGravity(false);
    body.setCollideWorldBounds(true);
  }

  /**
   * Initial upward pop, then gravity kicks in.
   */
  private _popUp(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityY(PowerUp.POP_VELOCITY);

    // After 400ms, enable gravity and start horizontal movement
    this.scene.time.delayedCall(400, () => {
      body.setAllowGravity(true);
      body.setVelocityX(PowerUp.MOVE_SPEED);
    });
  }

  get type(): PowerUpType {
    return this._type;
  }

  /**
   * Handle overlap with the player. Applies the power-up effect.
   * Returns true if collected (for score/coin tracking).
   */
  collect(player: Player): boolean {
    if (this._isCollected || !this.active) return false;
    this._isCollected = true;

    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setVelocity(0, 0);

    switch (this._type) {
      case 'mushroom':
        this._applyMushroom(player);
        break;
      case 'fire_flower':
        this._applyFireFlower(player);
        break;
      case 'one_up':
        this._applyOneUp(player);
        break;
    }

    // Animate collection
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scaleY: 0.1,
      duration: 200,
      ease: 'Power2',
      onComplete: () => {
        this.setActive(false);
        this.setVisible(false);
        this.destroy();
      },
    });

    return true;
  }

  private _applyMushroom(player: Player): void {
    if (player.playerState === 'small') {
      player.powerUp('super');
      this.scene.sound.play('sfx_magic', { volume: 0.5 });
    } else {
      // Already super or fire — just award points
      player.addScore(1000);
      this.scene.sound.play('sfx_coin', { volume: 0.5 });
    }
  }

  private _applyFireFlower(player: Player): void {
    if (player.playerState === 'super') {
      player.powerUp('fire');
      this.scene.sound.play('sfx_magic', { volume: 0.5 });
    } else {
      // Already fire or small — treat as coin
      player.addScore(10);
      this.scene.sound.play('sfx_coin', { volume: 0.5 });
    }
  }

  private _applyOneUp(player: Player): void {
    // Award +1 life
    this.scene.events.emit('life-added', 1);
    this.scene.sound.play('sfx_magic', { volume: 0.5 });
  }
}
