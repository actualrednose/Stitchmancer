/**
 * PreloadScene — loads all game assets upfront with a progress bar.
 *
 * Before this scene existed, GameScene.create() did `await
 * RoomTemplateLoader.loadAllTemplates()` (network) plus Phaser's async
 * asset load, all on a black screen with no feedback. Now PreloadScene
 * loads everything once, then transitions to MenuScene.
 *
 * GameScene and EditorScene no longer need their own preload() methods
 * for the shared sprites/tilesets — they're already in the texture cache.
 */

import Phaser from 'phaser';
import { CONFIG } from '../config.js';
import RoomTemplateLoader from '../systems/RoomTemplateLoader.js';

const FLOOR_THEMES = CONFIG.FLOOR_THEMES;
const MAX_TILESETS_PER_FLOOR = 5;

export default class PreloadScene extends Phaser.Scene {
  constructor() { super('PreloadScene'); }

  preload() {
    const { GAME_WIDTH: W, GAME_HEIGHT: H } = CONFIG;
    const bp = (typeof window !== 'undefined' && window.location.origin) ? window.location.origin : '';

    // --- Progress bar ---
    const barW = 400, barH = 24;
    const barX = (W - barW) / 2, barY = H / 2;
    const bg = this.add.rectangle(W / 2, barY, barW + 8, barH + 8, 0x27272a);
    bg.setStrokeStyle(2, 0x52525b);
    const fill = this.add.rectangle(barX, barY, 0, barH, 0xa78bfa).setOrigin(0, 0.5);

    const title = this.add.text(W / 2, barY - 60, 'STITCHMANCER', {
      fontFamily: 'Courier New, monospace', fontSize: '48px',
      color: CONFIG.COLORS.ACCENT, fontStyle: 'bold', stroke: '#000', strokeThickness: 4,
    }).setOrigin(0.5);

    const status = this.add.text(W / 2, barY + 40, 'Loading…', {
      fontFamily: 'Courier New, monospace', fontSize: '14px', color: '#a1a1aa',
    }).setOrigin(0.5);

    this.load.on('progress', (val) => {
      fill.width = barW * val;
      status.setText(`${Math.round(val * 100)}%`);
    });
    this.load.on('complete', () => {
      status.setText('Loaded');
    });

    // --- Player sprites ---
    this.load.image('player-torso', `${bp}/sprites/player/default-torso.png`);
    this.load.image('player-head', `${bp}/sprites/player/default-head.png`);
    this.load.image('player-arm', `${bp}/sprites/player/default-arm.png`);
    this.load.image('player-leg', `${bp}/sprites/player/default-leg.png`);

    // --- Enemy sprites ---
    this.load.image('shambler', `${bp}/sprites/enemies/shambler.png`);
    this.load.image('gaolman', `${bp}/Enemy%20Sprites/Gaolman.png`);
    this.load.image('gaolman_bone', `${bp}/Enemy%20Sprites/Gaolman_Bone.png`);
    this.load.image('rotrat', `${bp}/Enemy%20Sprites/RotRat.png`);
    this.load.image('tormentor', `${bp}/Enemy%20Sprites/Tormentor.png`);
    this.load.image('maiden', `${bp}/Enemy%20Sprites/Maiden.png`);
    this.load.image('maiden_flail', `${bp}/Enemy%20Sprites/Maiden_Flail.png`);

    // --- Graft sprites (Shambler parts) ---
    this.load.image('shambler_arm', `${bp}/sprites/player/Gaol/shambler_arm.png`);
    this.load.image('shambler_leg', `${bp}/sprites/player/Gaol/shambler_leg.png`);
    this.load.image('shambler_head', `${bp}/sprites/player/Gaol/shambler_head.png`);
    // --- Graft sprites (RotRat parts) ---
    this.load.image('rotrat_arm', `${bp}/sprites/player/Gaol/RotRat_arm.png`);
    this.load.image('rotrat_leg', `${bp}/sprites/player/Gaol/RotRat_leg.png`);
    this.load.image('rotrat_head', `${bp}/sprites/player/Gaol/RotRat_head.png`);
    // --- Graft sprites (Gaolman parts) ---
    this.load.image('gaolman_arm', `${bp}/sprites/player/Gaol/Gaolman_arm.png`);
    this.load.image('gaolman_leg', `${bp}/sprites/player/Gaol/Gaolman_leg.png`);
    this.load.image('gaolman_head', `${bp}/sprites/player/Gaol/Gaolman_head.png`);
    // --- Graft sprites (Maiden parts) ---
    this.load.image('maiden_head', `${bp}/sprites/player/Gaol/Maiden_head.png`);
    this.load.image('maiden_leg', `${bp}/sprites/player/Gaol/Maiden_leg.png`);
    // Note: Maiden Arm has no custom sprite — the mace is rendered dynamically
    // --- Graft sprites (Tormentor parts) ---
    this.load.image('tormentor_head', `${bp}/Enemy%20Sprites/Tormentor_head.png`);
    this.load.image('tormentor_arm', `${bp}/Enemy%20Sprites/Tormentor_arm.png`);
    this.load.image('tormentor_leg', `${bp}/Enemy%20Sprites/Tormentor_leg.png`);

    // --- Tilesets for all floor themes ---
    // Note: only tileset_gaol_1.png exists; _2 through _5 will 404 but
    // Phaser handles missing assets gracefully (they just won't be in the
    // texture cache). This keeps the loader forward-compatible with
    // future tilesets.
    for (const theme of FLOOR_THEMES) {
      const t = theme.toLowerCase();
      for (let n = 1; n <= MAX_TILESETS_PER_FLOOR; n++) {
        this.load.image(`tileset_${t}_${n}`, `${bp}/tilesets/tileset_${t}_${n}.png`);
      }
    }
  }

  async create() {
    // Load room templates (network fetch for the manifest + template JSONs)
    await RoomTemplateLoader.loadAllTemplates();

    // Brief pause so the user sees "Loaded" before transitioning
    this.time.delayedCall(150, () => {
      this.scene.start('MenuScene');
    });
  }
}
