'use client';

import dynamic from 'next/dynamic';

// Load the game client-side only. Phaser is a browser-only library
// (touches `window`, `document`, `requestAnimationFrame` at import time),
// so we must never SSR it. next/dynamic with ssr:false keeps the entire
// game module graph out of the server bundle.
const GameClient = dynamic(() => import('./GameClient'), {
  ssr: false,
  loading: () => (
    <div style={{
      position: 'fixed', inset: 0, background: '#0a0a0c', color: '#a78bfa',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: 'monospace', fontSize: 16,
    }}>
      Loading Stitchmancer…
    </div>
  ),
});

export default function Home() {
  return <GameClient />;
}
