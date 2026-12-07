import React, { useMemo } from 'react';

interface Flake {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  opacity: number;
  drift: number;
}

export const ChristmasSnowfall: React.FC = () => {
  const flakes = useMemo<Flake[]>(() => {
    // Deterministic values so re-renders never jump snowflakes
    return Array.from({ length: 26 }, (_, i) => {
      const seed = (i * 37 + 13) % 100;
      return {
        id: i,
        left: (i * 3.9 + (seed % 7)) % 100,
        size: 2.5 + (seed % 4),
        duration: 11 + (seed % 9),
        delay: -((seed % 14) + i * 0.4),
        opacity: 0.28 + ((seed % 5) * 0.1),
        drift: (i % 2 === 0 ? 1 : -1) * (14 + (seed % 20)),
      };
    });
  }, []);

  return (
    <div
      aria-hidden="true"
      className="christmas-snowfall fixed inset-0 z-30 pointer-events-none overflow-hidden select-none"
    >
      {flakes.map((flake) => (
        <span
          key={flake.id}
          className="christmas-snowflake"
          style={
            {
              left: `${flake.left}%`,
              width: `${flake.size}px`,
              height: `${flake.size}px`,
              opacity: flake.opacity,
              animationDuration: `${flake.duration}s`,
              animationDelay: `${flake.delay}s`,
              '--snow-drift': `${flake.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
};
