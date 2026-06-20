import Phaser from '../phaserg.js';
import { CONFIG } from '../config.js';
import audio from '../AudioManager.js';

export default class MenuScene extends Phaser.Scene {
  constructor() { super('MenuScene'); }
  create() {
    const { width, height } = this.scale;
    this.cameras.main.setBackgroundColor(CONFIG.BACKGROUND_COLOR);
    this.add.text(width / 2, height * 0.28, 'STITCHMANCER', { fontFamily: 'Courier New, monospace', fontSize: '72px', color: CONFIG.COLORS.ACCENT, fontStyle: 'bold', stroke: '#000', strokeThickness: 6 }).setOrigin(0.5);
    this.add.text(width / 2, height * 0.28 + 60, 'graft what you kill', { fontFamily: 'Courier New, monospace', fontSize: '24px', color: CONFIG.COLORS.TEXT }).setOrigin(0.5);
    const btnW = 220, btnH = 56, btnX = width / 2, btnY = height * 0.55;
    const btnBg = this.add.graphics(); btnBg.fillStyle(0x27272a, 1); btnBg.fillRect(btnX - btnW / 2, btnY - btnH / 2, btnW, btnH); btnBg.lineStyle(2, 0xa78bfa, 1); btnBg.strokeRect(btnX - btnW / 2, btnY - btnH / 2, btnW, btnH);
    const btnText = this.add.text(btnX, btnY, 'BEGIN', { fontFamily: 'Courier New, monospace', fontSize: '22px', color: CONFIG.COLORS.TEXT, fontStyle: 'bold' }).setOrigin(0.5);
    const hitArea = this.add.zone(btnX, btnY, btnW, btnH).setInteractive({ useHandCursor: true });
    hitArea.on('pointerdown', () => this.startRun()); hitArea.on('pointerover', () => { btnBg.alpha = 0.7; btnText.alpha = 0.7; }); hitArea.on('pointerout', () => { btnBg.alpha = 1; btnText.alpha = 1; });
    const controls = ['WASD — move     |     Mouse — aim     |     Q — left arm     |     E — right arm', 'G — graft to slot     |     F — graft to other arm     |     Esc — pause', 'Arms: fireballs & web shots. Legs: speed & HP. Heads: damage & defense.', 'Kill enemies to claim their body parts. Grafts show on your body.', 'Enemy rooms lock until cleared. Treasure rooms contain health potions.', 'Find the boss room (red door frame) and defeat The Maw to complete the floor.'];
    this.add.text(width / 2, height * 0.78, controls, { fontFamily: 'Courier New, monospace', fontSize: '18px', color: '#a1a1aa', align: 'center', lineSpacing: 8 }).setOrigin(0.5);
    const prompt = this.add.text(width / 2, height * 0.65, '[ press SPACE or click BEGIN ]', { fontFamily: 'Courier New, monospace', fontSize: '20px', color: CONFIG.COLORS.TEXT }).setOrigin(0.5);
    this.tweens.add({ targets: prompt, alpha: { from: 0.3, to: 1 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.input.keyboard.once('keydown-SPACE', () => this.startRun());
    const eW = 160, eH = 40, eX = width / 2, eY = btnY + 80;
    const eBg = this.add.graphics(); eBg.fillStyle(0x27272a, 1); eBg.fillRect(eX - eW / 2, eY - eH / 2, eW, eH); eBg.lineStyle(2, 0x52525b, 1); eBg.strokeRect(eX - eW / 2, eY - eH / 2, eW, eH);
    const eText = this.add.text(eX, eY, 'ROOM EDITOR', { fontFamily: 'Courier New, monospace', fontSize: '14px', color: CONFIG.COLORS.TEXT }).setOrigin(0.5);
    const eHit = this.add.zone(eX, eY, eW, eH).setInteractive({ useHandCursor: true });
    eHit.on('pointerdown', () => this.scene.start('EditorScene')); eHit.on('pointerover', () => { eBg.alpha = 0.7; eText.alpha = 0.7; }); eHit.on('pointerout', () => { eBg.alpha = 1; eText.alpha = 1; });
  }
  startRun() { audio.init(); this.scene.start('GameScene'); this.scene.launch('UIScene'); }
}
