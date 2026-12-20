import React from 'react';

export const StarkLogo: React.FC<{ size?: number; showText?: boolean; compact?: boolean }> = ({
  size = 34,
  showText = true,
  compact = false,
}) => (
  <div className="inline-flex items-center gap-2.5 shrink-0 select-none">
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0 drop-shadow-[0_0_12px_rgba(34,211,238,0.35)]"
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="29" fill="#07090e" stroke="#f59e0b" strokeWidth="2.2" />
      <circle cx="32" cy="32" r="24" stroke="#dc2626" strokeWidth="2.2" strokeDasharray="10 4" />
      <circle cx="32" cy="32" r="18" stroke="#22d3ee" strokeWidth="1.8" strokeOpacity="0.85" />
      <polygon
        points="32,18 46,43 18,43"
        stroke="#fef3c7"
        strokeWidth="2.4"
        strokeLinejoin="round"
        fill="rgba(34,211,238,0.18)"
      />
      <circle cx="32" cy="34" r="5" fill="#22d3ee" />
    </svg>
    {showText && (
      <div className="leading-none">
        <div
          className={`font-display font-bold tracking-[0.16em] text-transparent bg-clip-text bg-gradient-to-r from-amber-200 via-amber-400 to-red-500 whitespace-nowrap ${
            compact ? 'text-base' : 'text-xl'
          }`}
        >
          STARKCORE
        </div>
        {!compact && (
          <div className="text-[10px] font-mono tracking-[0.18em] text-cyan-300/75 mt-0.5 whitespace-nowrap">
            STARK INDUSTRIES
          </div>
        )}
      </div>
    )}
  </div>
);

interface ArcReactorProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  state?: 'idle' | 'listening' | 'thinking' | 'active';
  interactive?: boolean;
  onClick?: () => void;
  label?: string;
}

export const ArcReactor: React.FC<ArcReactorProps> = ({
  size = 'md',
  state = 'idle',
  interactive = false,
  onClick,
  label,
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-12 h-12'
      : size === 'lg'
      ? 'w-32 h-32'
      : size === 'xl'
      ? 'w-44 h-44'
      : 'w-20 h-20';

  const coreColor =
    state === 'listening'
      ? 'from-red-300 via-red-500 to-amber-500 shadow-[0_0_38px_rgba(220,38,38,0.75)]'
      : state === 'thinking'
      ? 'from-amber-200 via-amber-400 to-cyan-400 shadow-[0_0_38px_rgba(245,158,11,0.7)]'
      : 'from-white via-cyan-300 to-sky-500 shadow-[0_0_38px_rgba(34,211,238,0.7)]';

  const ringBorder =
    state === 'listening'
      ? 'border-red-500/70'
      : state === 'thinking'
      ? 'border-amber-400/80'
      : 'border-cyan-400/60';

  const outerSpin = state === 'thinking' ? 'arc-spin-fast' : 'arc-spin-slow';
  const innerSpin = state === 'thinking' ? 'arc-spin-reverse-fast' : 'arc-spin-reverse';
  const pulse = state === 'listening' || state === 'thinking' ? 'arc-pulse-fast' : 'arc-pulse';

  const Wrapper = interactive ? 'button' : 'div';

  return (
    <Wrapper
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      aria-label={label || 'Arc Reactor Core'}
      className={`relative flex items-center justify-center rounded-full select-none ${sizeClass} ${
        interactive ? 'cursor-pointer transition-transform hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400' : ''
      }`}
    >
      {/* Ambient radial halo */}
      <div
        className={`absolute inset-0 rounded-full blur-xl opacity-45 ${
          state === 'listening'
            ? 'bg-red-600'
            : state === 'thinking'
            ? 'bg-amber-500'
            : 'bg-cyan-500'
        } ${pulse}`}
      />

      {/* Outer titanium bezel */}
      <div className="absolute inset-0 rounded-full border-2 border-amber-500/35 bg-[#06090f]/70 shadow-inner" />

      {/* Outer segmented energy ring */}
      <div
        className={`absolute inset-[6%] rounded-full border-2 border-dashed ${
          state === 'listening' ? 'border-red-400/70' : 'border-amber-400/60'
        } ${outerSpin}`}
      />

      {/* Inner cyan conduit ring */}
      <div className={`absolute inset-[16%] rounded-full border ${ringBorder} ${innerSpin}`}>
        <span className="absolute -top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-amber-300" />
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-cyan-300" />
      </div>

      {/* Triangular Mark-style core frame */}
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-[24%] w-[52%] h-[52%] drop-shadow-[0_0_12px_rgba(34,211,238,0.8)]"
        aria-hidden="true"
      >
        <polygon
          points="50,12 88,80 12,80"
          fill="rgba(14,165,233,0.14)"
          stroke={state === 'listening' ? '#f87171' : state === 'thinking' ? '#fbbf24' : '#67e8f9'}
          strokeWidth="5"
          strokeLinejoin="round"
        />
      </svg>

      {/* Luminous heart */}
      <div className={`relative z-10 w-[24%] h-[24%] rounded-full bg-gradient-to-br ${coreColor} ${pulse}`} />
    </Wrapper>
  );
};
