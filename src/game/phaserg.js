const Phaser = (typeof window !== 'undefined') ? window.Phaser : null;
if (typeof window !== 'undefined' && !window.Phaser) {
  console.warn('[Stitchmancer] window.Phaser is not set. Did the CDN script tag fail to load?');
}
export default Phaser;
