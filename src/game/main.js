import Phaser from 'phaser';
import { CONFIG } from './config.js';
import PreloadScene from './scenes/PreloadScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';
import UIScene from './scenes/UIScene.js';
import EditorScene from './scenes/EditorScene.js';

export function createGame(parent) {
  const game = new Phaser.Game({
    type: Phaser.AUTO, parent, backgroundColor: CONFIG.BACKGROUND_COLOR, pixelArt: true,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH, width: CONFIG.GAME_WIDTH, height: CONFIG.GAME_HEIGHT, parent },
    physics: { default: 'arcade', arcade: { gravity: { y: 0 }, debug: false } },
    scene: [PreloadScene, MenuScene, GameScene, UIScene, EditorScene],
  });
  return game;
}
