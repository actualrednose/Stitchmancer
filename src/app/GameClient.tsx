'use client';

import { useEffect, useRef, useState } from 'react';

/**
 * GameClient — client-only wrapper that mounts the Phaser game.
 *
 * This component is loaded via next/dynamic with ssr:false in page.tsx,
 * so Phaser (a browser-only library) is never imported during SSR.
 */
export default function GameClient() {
  const containerRef = useRef<HTMLDivElement>(null);
  // Phaser.Game has a destroy(boolean, boolean?) signature; we just need
  // to call destroy(true) on cleanup, so a loose type is fine here.
  const gameRef = useRef<{ destroy: (...args: unknown[]) => void } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    import('@/game/main')
      .then((mod) => {
        if (cancelled || !containerRef.current || gameRef.current) return;
        gameRef.current = mod.createGame(containerRef.current) as { destroy: (...args: unknown[]) => void };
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
        Failed to start game: {error}
      </div>
    );
  }

  return (
    <div ref={containerRef} style={{
      position: 'fixed', inset: 0, background: '#0a0a0c', overflow: 'hidden',
    }} />
  );
}
