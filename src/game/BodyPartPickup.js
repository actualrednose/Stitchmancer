/**
 * BodyPartPickup.js — glowing pickup that drops when an enemy dies.
 *
 * Walking within PICKUP_RADIUS shows a graft prompt:
 *   Arm parts:  [G] left arm   [F] right arm
 *   Leg parts:  [G] left leg   [F] right leg
 *   Head parts: [G] equip
 *
 * When grafting into an occupied slot, the old part drops to the floor
 * at the player's position (limb-swap-drop).
 */

import { CONFIG, hexToInt } from './config.js';
import { SLOT } from './systems/GraftManager.js';
import audio from './AudioManager.js';
import { spawnBurst } from './ParticleBurst.js';

export default class BodyPartPickup {
  constructor(scene, x, y, part) {
    this.scene = scene;
    this.part = part;
    this.collected = false;

    const size = CONFIG.GRAFT.PICKUP_SIZE;
    const color = hexToInt(part.color || CONFIG.COLORS.PICKUP);

    // Diamond shape (rotated square)
    this.sprite = scene.add.rectangle(x, y, size, size, color);
    this.sprite.setRotation(Math.PI / 4);
    this.sprite.setStrokeStyle(2, 0x0a0a0c);
    scene.physics.add.existing(this.sprite);
    this.sprite.body.setCircle(size / 1.4, -size / 2.8, -size / 2.8);

    // Name label above the pickup
    this.label = scene.add.text(x, y - size - 8, part.name, {
      fontFamily: 'Courier New, monospace', fontSize: '11px',
      color: CONFIG.COLORS.TEXT, fontStyle: 'bold',
    }).setOrigin(0.5);

    // Pulsing glow
    scene.tweens.add({
      targets: this.sprite,
      scale: { from: 1, to: 1.15 },
      duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut',
    });

    // Prompt text (hidden until player is in range)
    this.prompt = scene.add.text(x, y + size, '', {
      fontFamily: 'Courier New, monospace', fontSize: '12px',
      color: CONFIG.COLORS.ACCENT, fontStyle: 'bold',
    }).setOrigin(0.5);
    this.prompt.setVisible(false);

    // Key listeners for G (left) and F (right)
    this._gHandler = () => this._collect('left');
    this._fHandler = () => this._collect('right');
    scene.input.keyboard.on('keydown-G', this._gHandler);
    scene.input.keyboard.on('keydown-F', this._fHandler);
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  update(player) {
    if (this.collected || !player) return;
    const dist = Math.hypot(this.sprite.x - player.sprite.x, this.sprite.y - player.sprite.y);
    const inRange = dist <= CONFIG.GRAFT.PICKUP_RADIUS;
    this.prompt.setVisible(inRange);
    if (inRange) {
      // Show appropriate prompt based on slot type
      const slot = this.part.slot;
      // Check if player has Shambler Head (consume ability)
      const head = player.grafts.getPart('HEAD');
      const canConsume = head && head.consume && player.hp < player.maxHp;
      let consumeText = canConsume ? '  [H] consume' : '';

      if (slot === SLOT.ARM_LEFT || slot === SLOT.ARM_RIGHT) {
        this.prompt.setText(`[G] left arm   [F] right arm${consumeText}`);
      } else if (slot === SLOT.LEG_LEFT || slot === SLOT.LEG_RIGHT) {
        this.prompt.setText(`[G] left leg   [F] right leg${consumeText}`);
      } else {
        this.prompt.setText(`[G] equip${consumeText}`);
      }
    }
  }

  _collect(which) {
    if (this.collected) return;
    if (this.scene.paused) return;
    const player = this.scene.player;
    if (!player) return;
    const dist = Math.hypot(this.sprite.x - player.sprite.x, this.sprite.y - player.sprite.y);
    if (dist > CONFIG.GRAFT.PICKUP_RADIUS) return;

    const room = this.scene.currentRoom;

    // Determine target slot based on part type + player's choice (G/F)
    const partSlot = this.part.slot;
    let targetSlot;
    if (partSlot === SLOT.ARM_LEFT || partSlot === SLOT.ARM_RIGHT) {
      targetSlot = which === 'left' ? SLOT.ARM_LEFT : SLOT.ARM_RIGHT;
    } else if (partSlot === SLOT.LEG_LEFT || partSlot === SLOT.LEG_RIGHT) {
      targetSlot = which === 'left' ? SLOT.LEG_LEFT : SLOT.LEG_RIGHT;
    } else {
      targetSlot = partSlot; // head goes to its designated slot
    }

    const partForSlot = { ...this.part, slot: targetSlot };
    const prev = player.equipGraft(partForSlot);

    this.collected = true;
    if (this.scene.stats) this.scene.stats.graftsCollected++;

    // Juice: particles + SFX
    spawnBurst(this.scene, this.sprite.x, this.sprite.y, {
      color: this.part.color || CONFIG.COLORS.PICKUP,
      ...CONFIG.JUICE.PARTICLES.GRAFT_PICKUP,
    });
    audio.play('graftPickup');

    // Show the graft pickup notification (title + description)
    if (this.scene._showGraftNotification) {
      this.scene._showGraftNotification(this.part);
    }

    // Limb-swap-drop: if there was a previously equipped part, drop it
    if (prev) {
      const droppedPickup = new BodyPartPickup(this.scene, player.sprite.x, player.sprite.y, prev);
      this.scene.pickups.push(droppedPickup);
      if (room && room.droppedPickups) {
        room.droppedPickups.push({ kind: 'part', x: player.sprite.x, y: player.sprite.y, part: prev });
      }
    }

    // Remove this pickup from the room's persistent list
    if (room && room.droppedPickups) {
      const idx = room.droppedPickups.findIndex(s => s.x === this.sprite.x && s.y === this.sprite.y);
      if (idx >= 0) room.droppedPickups.splice(idx, 1);
    }

    // Remove from scene's live pickups array
    const li = this.scene.pickups.indexOf(this);
    if (li >= 0) this.scene.pickups.splice(li, 1);
    this.destroy();
  }

  destroy() {
    // Remove keyboard listeners to prevent stale references
    this.scene.input.keyboard.off('keydown-G', this._gHandler);
    this.scene.input.keyboard.off('keydown-F', this._fHandler);
    if (this.sprite && this.sprite.active) this.sprite.destroy();
    if (this.label && this.label.active) this.label.destroy();
    if (this.prompt && this.prompt.active) this.prompt.destroy();
  }
}
