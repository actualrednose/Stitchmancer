'use client';

import { useEffect, useRef, useState } from 'react';

const PHASER_CDN = 'https://cdn.jsdelivr.net/npm/phaser@3.80.1/dist/phaser.min.js';

function loadPhaser(): Promise<void> {
  if ((window as unknown as { Phaser?: unknown }).Phaser) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = PHASER_CDN;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Failed to load Phaser from CDN'));
    document.head.appendChild(s);
  });
}

export default function Home() {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<{ destroy: (removeCanvas?: boolean) => void } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    loadPhaser()
      .then(() => import('@/game/main'))
      .then((mod) => {
        if (cancelled || !containerRef.current || gameRef.current) return;
        gameRef.current = mod.createGame(containerRef.current);
      })
      .catch((err) => { if (!cancelled) setError(String(err?.message || err)); });

    return () => {
      cancelled = true;
      if (gameRef.current) {
        try { gameRef.current.destroy(true); } catch {}
        gameRef.current = null;
      }
    };
  }, []);

  if (error) {
    return (
      <div style={{
        position: 'fixed', inset: 0, background: '#0a0a0c', color: '#f87171',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: 'monospace', fontSize: 14, padding: 24, textAlign: 'center',
      }}>
        Failed to load Phaser: {error}
      </div>
    );
  }

  return (
    <div ref={containerRef} style={{
      position: 'fixed', inset: 0, background: '#0a0a0c', overflow: 'hidden',
    }} />
  );
}
