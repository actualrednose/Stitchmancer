import { CONFIG } from './config.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';
import UIScene from './scenes/UIScene.js';
import EditorScene from './scenes/EditorScene.js';

export function createGame(parent) {
  const Phaser = (typeof window !== 'undefined') ? window.Phaser : null;
  if (!Phaser) throw new Error('Phaser global not loaded.');
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, backgroundColor: CONFIG.BACKGROUND_COLOR, pixelArt: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: CONFIG.GAME_WIDTH, height: CONFIG.GAME_HEIGHT, parent },
    physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
    scene: [MenuScene, GameScene, UIScene, EditorScene],
  });
  if (typeof window !== 'undefined') window.game = game;
  return game;
}
