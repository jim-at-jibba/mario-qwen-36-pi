import Phaser from 'phaser';

export type PlayerState = 'small' | 'super' | 'fire' | 'dead';

/**
 * Player Controller with state machine, coyote time, jump buffering,
 * acceleration-based movement, and variable-height jumping.
 */
export default class Player extends Phaser.Physics.Arcade.Sprite {
  // --- Movement constants ---
  static readonly MOVE_SPEED = 200;
  static readonly RUN_SPEED = 320;
  static readonly JUMP_VELOCITY = -550;
  static readonly COYOTE_TIME = 100; // ms
  static readonly JUMP_BUFFER = 80; // ms
  static readonly VAR_JUMP_CUTOFF = 0.35;
  static readonly GROUND_FRICTION = 0.85;
  static readonly AIR_FRICTION = 0.95;
  static readonly ACCELERATION = 1200;
  static readonly INVINCIBILITY_DURATION = 2000; // ms

  // --- State ---
  private _playerState: PlayerState = 'small';
  private _isInvincible = false;
  private _invincibilityTimer = 0;
  private _facingRight = true;

  // --- Lives & fireballs ---
  private _lives = 3;
  private _activeFireballs = 0;
  private _onFireballDestroyed!: () => void;
  static readonly MAX_FIREBALLS = 2;

  // --- Coyote time & jump buffer ---
  private _coyoteTimer = 0;
  private _jumpBufferTimer = 0;
  private _hasAppliedJumpCutoff = false;

  // --- Input ---
  private _cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private _keyA!: Phaser.Input.Keyboard.Key;
  private _keyD!: Phaser.Input.Keyboard.Key;
  private _keyShift!: Phaser.Input.Keyboard.Key;
  private _keyF!: Phaser.Input.Keyboard.Key;
  private _keyX!: Phaser.Input.Keyboard.Key;

  // --- Score ---
  private _score = 0;

  get playerState(): PlayerState {
    return this._playerState;
  }

  get score(): number {
    return this._score;
  }

  get isInvincible(): boolean {
    return this._isInvincible;
  }

  get isDead(): boolean {
    return this._playerState === 'dead';
  }

  get lives(): number {
    return this._lives;
  }

  get activeFireballs(): number {
    return this._activeFireballs;
  }

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'characters', 'character_green_idle');

    scene.add.existing(this);
    scene.physics.add.existing(this);

    this._setupInput();
    this._setupBody();
    this._setupFireballTracking();

    // Clean up fireball listener on destruction
    this.once('destroy', () => {
      this.scene.events.off('fireball-destroyed', this._onFireballDestroyed);
    });
  }

  private _setupInput(): void {
    const keyboard = this.scene.input.keyboard as Phaser.Input.Keyboard.KeyboardPlugin;
    this._cursors = keyboard.createCursorKeys();
    this._keyA = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this._keyD = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this._keyShift = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);
    this._keyF = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this._keyX = keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.X);
  }

  private _setupBody(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setSize(32, 48);
    body.setOffset(48, 80); // Centered horizontally, bottom-aligned for 128x128 sprite
    body.setCollideWorldBounds(true);
    body.setBounce(0);
    body.setDragX(0); // We handle friction manually
  }

  private _setupFireballTracking(): void {
    this._onFireballDestroyed = () => {
      if (this._activeFireballs > 0) {
        this._activeFireballs--;
      }
    };
    this.scene.events.on('fireball-destroyed', this._onFireballDestroyed);
  }

  /**
   * Main update loop called from the scene's update.
   */
  update(_time: number, delta: number): void {
    if (this._playerState === 'dead') {
      this._updateDead(delta);
      return;
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    const onGround = body.blocked.down;

    // --- Coyote time management ---
    if (onGround) {
      this._coyoteTimer = Player.COYOTE_TIME;
      this._hasAppliedJumpCutoff = false; // Reset on landing
    } else {
      this._coyoteTimer -= delta;
    }

    // --- Jump buffer management ---
    // Detect just-pressed for jump buffer
    const jumpKeyDown =
      this._cursors.up.isDown ||
      this._cursors.space.isDown;

    if (Phaser.Input.Keyboard.JustDown(this._cursors.up) ||
        Phaser.Input.Keyboard.JustDown(this._cursors.space)) {
      this._jumpBufferTimer = Player.JUMP_BUFFER;
    } else {
      this._jumpBufferTimer -= delta;
    }

    // --- Horizontal movement (acceleration-based) ---
    this._handleHorizontalMovement();

    // --- Jump logic ---
    const canJump = this._coyoteTimer > 0;
    const jumpRequested = this._jumpBufferTimer > 0;

    if (canJump && jumpRequested) {
      body.setVelocityY(Player.JUMP_VELOCITY);
      this._coyoteTimer = 0;
      this._jumpBufferTimer = 0;
      this._hasAppliedJumpCutoff = false;
      this.scene.sound.play('sfx_jump', { volume: 0.5 });
    }

    // --- Variable height jump: apply cutoff once on early release ---
    if (!jumpKeyDown && body.velocity.y < 0 && !this._hasAppliedJumpCutoff) {
      body.setVelocityY(body.velocity.y * Player.VAR_JUMP_CUTOFF);
      this._hasAppliedJumpCutoff = true;
    }

    // --- Friction ---
    if (!onGround) {
      // Air friction
      body.setVelocityX(body.velocity.x * Player.AIR_FRICTION);
    } else {
      // Ground friction when no input
      const noHorizontalInput =
        !this._cursors.left.isDown &&
        !this._cursors.right.isDown &&
        !this._keyA.isDown &&
        !this._keyD.isDown;
      if (noHorizontalInput) {
        let vx = body.velocity.x * Player.GROUND_FRICTION;
        // Snap to zero when very slow
        if (Math.abs(vx) < 1) vx = 0;
        body.setVelocityX(vx);
      }
    }

    // --- Invincibility ---
    this._updateInvincibility(delta);

    // --- Animation ---
    this._updateAnimation(onGround);

    // --- Fire ability ---
    if (this._playerState === 'fire') {
      this._handleFireInput();
    }
  }

  /**
   * Set lives count. Use at scene start or after respawn.
   */
  setLives(count: number): void {
    this._lives = Math.max(0, count);
    this.scene.events.emit('lives-updated', this._lives);
  }

  private _handleHorizontalMovement(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const maxSpeed = this._keyShift.isDown ? Player.RUN_SPEED : Player.MOVE_SPEED;

    let inputDir = 0;

    if (this._cursors.left.isDown || this._keyA.isDown) {
      inputDir = -1;
    } else if (this._cursors.right.isDown || this._keyD.isDown) {
      inputDir = 1;
    }

    if (inputDir !== 0) {
      const targetSpeed = inputDir * maxSpeed;
      // Accelerate towards target speed
      const currentVel = body.velocity.x;
      const diff = targetSpeed - currentVel;
      const accel = Math.sign(diff) * Math.min(Math.abs(diff), Player.ACCELERATION * 0.016);
      body.setVelocityX(currentVel + accel);
    }

    // Clamp to max speed
    if (body.velocity.x > maxSpeed) {
      body.setVelocityX(maxSpeed);
    } else if (body.velocity.x < -maxSpeed) {
      body.setVelocityX(-maxSpeed);
    }

    // Update facing direction
    if (inputDir > 0) {
      this._facingRight = true;
    } else if (inputDir < 0) {
      this._facingRight = false;
    }
  }

  private _updateInvincibility(delta: number): void {
    if (!this._isInvincible) return;

    this._invincibilityTimer -= delta;

    // Blink effect
    this.setVisible(Math.floor(this._invincibilityTimer / 80) % 2 === 0);

    if (this._invincibilityTimer <= 0) {
      this._isInvincible = false;
      this.setVisible(true);
    }
  }

  private _updateAnimation(onGround: boolean): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const absVelX = Math.abs(body.velocity.x);
    const isMoving = absVelX > 10;

    if (!onGround) {
      if (this.anims.currentAnim?.key !== 'player-jump') {
        this.play('player-jump', true);
      }
    } else if (isMoving) {
      if (this.anims.currentAnim?.key !== 'player-walk') {
        this.play('player-walk', true);
      }
    } else {
      if (this.anims.currentAnim?.key !== 'player-idle') {
        this.play('player-idle', true);
      }
    }

    // Flip sprite based on facing direction
    this.setFlipX(!this._facingRight);
  }

  private _updateDead(_delta: number): void {
    // Death animation: play hit briefly then velocity upward + fall
    const body = this.body as Phaser.Physics.Arcade.Body;
    if (body.velocity.y >= 0 && this.anims.currentAnim?.key !== 'player-hit') {
      this.play('player-hit', true);
    }
    // body will fall due to gravity naturally
  }

  /**
   * Take damage from an enemy. Transitions state down the chain.
   */
  takeDamage(): void {
    if (this._isInvincible || this._playerState === 'dead') return;

    switch (this._playerState) {
      case 'fire':
        this._playerState = 'super';
        this._startInvincibility();
        this.scene.sound.play('sfx_hurt', { volume: 0.5 });
        break;

      case 'super':
        this._playerState = 'small';
        this._startInvincibility();
        this.scene.sound.play('sfx_hurt', { volume: 0.5 });
        break;

      case 'small':
        this._die();
        break;
    }
  }

  /**
   * Upgrade state: small → super or super → fire.
   */
  powerUp(newState: 'super' | 'fire'): void {
    if (this._playerState === 'dead') return;

    if (newState === 'super' && this._playerState === 'small') {
      this._playerState = 'super';
      this._startInvincibility(); // Brief flash to show transition
      this.scene.sound.play('sfx_magic', { volume: 0.5 });
    } else if (newState === 'fire' && this._playerState === 'super') {
      this._playerState = 'fire';
      this._startInvincibility();
      this.scene.sound.play('sfx_magic', { volume: 0.5 });
    } else if (newState === 'super' && this._playerState === 'super') {
      // Already super — could be redundant, ignore
    } else if (newState === 'fire' && this._playerState === 'small') {
      // Skip straight to fire if somehow got fire flower at small
      this._playerState = 'fire';
      this._startInvincibility();
      this.scene.sound.play('sfx_magic', { volume: 0.5 });
    }
  }

  /**
   * Award score.
   */
  addScore(points: number): void {
    this._score += points;
    this.scene.events.emit('score-updated', this._score);
  }

  /**
   * Reset coyote timer. Useful when spawning or respawning.
   */
  resetGroundState(): void {
    this._coyoteTimer = Player.COYOTE_TIME;
  }

  private _startInvincibility(): void {
    this._isInvincible = true;
    this._invincibilityTimer = Player.INVINCIBILITY_DURATION;
  }

  private _die(): void {
    this._playerState = 'dead';
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocityY(Player.JUMP_VELOCITY * 0.8); // Small upward pop then fall
    body.setVelocityX(0);
    this.play('player-hit', true);
    this.scene.sound.play('sfx_hurt', { volume: 0.5 });

    // Disable collision after death so player falls through
    setTimeout(() => {
      body.setCollisionCategory(0);
      body.setCollidesWith([]);
    }, 500);

    // Notify scene after falling off screen
    this.scene.events.emit('player-dead');
  }

  private _handleFireInput(): void {
    if (Phaser.Input.Keyboard.JustDown(this._keyF) ||
        Phaser.Input.Keyboard.JustDown(this._keyX)) {
      this.fire();
    }
  }

  /**
   * Launch a fireball in the player's facing direction.
   * Emits 'player-fire' event for the Game scene to spawn the Fireball entity.
   * Respects MAX_FIREBALLS limit.
   */
  fire(): void {
    if (this._activeFireballs >= Player.MAX_FIREBALLS) return;

    this._activeFireballs++;
    this.scene.sound.play('sfx_throw', { volume: 0.3 });
    this.scene.events.emit('player-fire', {
      x: this.x,
      y: this.y,
      direction: this._facingRight ? 1 : -1,
    });
  }
}
