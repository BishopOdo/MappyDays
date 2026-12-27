import { useMemo } from 'react';

interface CelebrationBurstProps {
  id: number;
  xPercent: number;
  yPercent: number;
}

const COLORS = ['#F4C44E', '#76C198', '#E98D84', '#9A88D6', '#72B4DE', '#F5A97F', '#EA98C0'];

export function CelebrationBurst({ id, xPercent, yPercent }: CelebrationBurstProps) {
  const particles = useMemo(() => {
    return Array.from({ length: 24 }, (_, idx) => {
      const angle = (idx / 24) * Math.PI * 2 + (idx % 3) * 0.14;
      const dist = 54 + (idx % 4) * 26;
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist - 16;
      const rot = (idx % 2 === 0 ? 1 : -1) * (120 + (idx % 5) * 55);
      const isStar = idx % 3 === 0;
      const size = isStar ? 13 : 8 + (idx % 3) * 2;
      const color = COLORS[idx % COLORS.length];
      return { idx, dx, dy, rot, isStar, size, color, delay: (idx % 4) * 18 };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  return (
    <div
      key={id}
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      aria-hidden="true"
    >
      <div
        className="absolute"
        style={{
          left: `${Math.min(88, Math.max(12, xPercent))}%`,
          top: `${Math.min(82, Math.max(14, yPercent))}%`,
        }}
      >
        {/* Expanding ring */}
        <span className="animate-burst-ring absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-[#F4C44E]" />

        {/* Perfect! floating banner */}
        <div className="animate-perfect-pop absolute -top-12 left-1/2 -translate-x-1/2 rounded-full border border-[#F2DB96] bg-[#FFF9E6]/95 px-3.5 py-1 text-xs font-extrabold tracking-wide whitespace-nowrap text-[#9C7316] shadow-md">
          ★ 1000 PERFECT!
        </div>

        {/* Confetti ribbons & stars */}
        {particles.map((p) => (
          <span
            key={p.idx}
            className="animate-confetti absolute -translate-x-1/2 -translate-y-1/2"
            style={
              {
                '--dx': `${p.dx.toFixed(1)}px`,
                '--dy': `${p.dy.toFixed(1)}px`,
                '--rot': `${p.rot}deg`,
                animationDelay: `${p.delay}ms`,
                color: p.color,
              } as React.CSSProperties
            }
          >
            {p.isStar ? (
              <svg width={p.size} height={p.size} viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2l2.9 6.26L22 9.27l-5 4.87L18.18 21 12 17.77 5.82 21 7 14.14l-5-4.87 7.1-1.01z" />
              </svg>
            ) : (
              <span
                className="block rounded-[3px]"
                style={{
                  width: `${p.size}px`,
                  height: `${Math.round(p.size * 0.58)}px`,
                  backgroundColor: p.color,
                }}
              />
            )}
          </span>
        ))}
      </div>
    </div>
  );
}
