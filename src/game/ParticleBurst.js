import { hexToInt } from './config.js';
export function spawnBurst(scene, x, y, opts) {
  const { color = '#ffffff', count = 10, speed = 180, size = 6, duration = 400 } = opts || {};
  const colorInt = hexToInt(color);
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const v = speed * (0.5 + Math.random() * 0.5);
    const p = scene.add.rectangle(x, y, size, size, colorInt);
    p.setDepth(500);
    scene.tweens.add({ targets: p, x: x + Math.cos(angle) * v * (duration / 1000), y: y + Math.sin(angle) * v * (duration / 1000), alpha: 0, scale: 0.2, duration, ease: 'Quad.out', onComplete: () => p.destroy() });
  }
}
