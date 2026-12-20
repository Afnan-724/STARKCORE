import React, { useState } from 'react';
import {
  CHARACTER_ASSET_SLOTS,
  resolveCharacterImage,
  type CharacterSlotId,
} from '../lib/characterAssets';

interface CharacterVisualProps {
  slotId: CharacterSlotId;
  overrides?: Record<string, string>;
  className?: string;
  compact?: boolean;
}

function CrestSvg({ slotId, accentHex, secondaryHex }: { slotId: CharacterSlotId; accentHex: string; secondaryHex: string }) {
  switch (slotId) {
    case 'ironman':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full">
          <circle cx="60" cy="60" r="46" stroke={secondaryHex} strokeWidth="2.5" strokeDasharray="10 6" fill="none" opacity="0.7" />
          <circle cx="60" cy="60" r="34" stroke={accentHex} strokeWidth="3.5" fill="none" />
          <polygon points="60,34 84,76 36,76" stroke="#38BDF8" strokeWidth="3.5" fill="rgba(56,189,248,0.14)" strokeLinejoin="round" />
          <circle cx="60" cy="60" r="7" fill="#38BDF8" />
        </svg>
      );
    case 'captain':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full">
          <circle cx="60" cy="60" r="46" stroke="#EF4444" strokeWidth="6" fill="none" />
          <circle cx="60" cy="60" r="35" stroke="#E2E8F0" strokeWidth="5" fill="none" />
          <circle cx="60" cy="60" r="24" stroke="#EF4444" strokeWidth="5" fill="#1D4ED8" fillOpacity="0.45" />
          <polygon points="60,44 64.5,55 76,55 67,62 70,73 60,66.5 50,73 53,62 44,55 55.5,55" fill="#F8FAFC" />
        </svg>
      );
    case 'widow':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full">
          <circle cx="60" cy="60" r="44" stroke={accentHex} strokeWidth="2.5" fill="none" opacity="0.6" />
          <polygon points="40,34 80,34 64,60 80,86 40,86 56,60" fill={accentHex} fillOpacity="0.85" />
        </svg>
      );
    case 'panther':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full">
          <polygon points="60,18 96,42 84,92 36,92 24,42" stroke={accentHex} strokeWidth="3" fill="rgba(168,85,247,0.12)" />
          <path d="M40 50 L54 60 L40 70 M80 50 L66 60 L80 70" stroke="#E9D5FF" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M48 84 L60 72 L72 84" stroke={accentHex} strokeWidth="3" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'hawkeye':
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full">
          <circle cx="60" cy="60" r="42" stroke={accentHex} strokeWidth="2.5" fill="none" opacity="0.7" />
          <circle cx="60" cy="60" r="24" stroke={secondaryHex} strokeWidth="2.5" fill="none" />
          <line x1="60" y1="14" x2="60" y2="106" stroke="#E2E8F0" strokeWidth="2" opacity="0.5" />
          <line x1="14" y1="60" x2="106" y2="60" stroke="#E2E8F0" strokeWidth="2" opacity="0.5" />
          <circle cx="60" cy="60" r="6" fill={secondaryHex} />
        </svg>
      );
    case 'thor':
    default:
      return (
        <svg viewBox="0 0 120 120" className="w-full h-full">
          <circle cx="60" cy="60" r="44" stroke={accentHex} strokeWidth="2.5" fill="none" opacity="0.7" />
          <polygon points="65,24 42,64 58,64 53,96 78,54 62,54" fill={accentHex} />
        </svg>
      );
  }
}

export const CharacterVisual: React.FC<CharacterVisualProps> = ({
  slotId,
  overrides,
  className = '',
  compact = false,
}) => {
  const slot = CHARACTER_ASSET_SLOTS[slotId];
  const imageUrl = resolveCharacterImage(slotId, overrides);
  const [imgFailed, setImgFailed] = useState(false);

  if (imageUrl && !imgFailed) {
    return (
      <div className={`relative overflow-hidden bg-slate-950 ${className}`}>
        <img
          src={imageUrl}
          alt={`${slot.characterName} — ${slot.divisionName}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
      </div>
    );
  }

  return (
    <div
      className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br ${slot.gradientClass} ${className}`}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'radial-gradient(circle at 50% 45%, rgba(255,255,255,0.22), transparent 65%)',
        }}
      />
      <div className={compact ? 'w-10 h-10' : 'w-20 h-20'}>
        <CrestSvg slotId={slotId} accentHex={slot.accentHex} secondaryHex={slot.secondaryHex} />
      </div>
    </div>
  );
};
