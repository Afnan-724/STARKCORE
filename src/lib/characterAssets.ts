export type CharacterSlotId =
  | 'tower'
  | 'ironman'
  | 'captain'
  | 'hulk'
  | 'strange'
  | 'widow'
  | 'panther'
  | 'hawkeye'
  | 'thor';

export interface CharacterAssetSlot {
  id: CharacterSlotId;
  characterName: string;
  divisionName: string;
  defaultImageUrl: string | null;
  accentHex: string;
  secondaryHex: string;
  gradientClass: string;
  badgeTextClass: string;
  borderAccentClass: string;
}

export const TOWER_BACKDROP_URL = '/src/assets/images/avengers_tower_skyline_1797586618941.jpg';

export const CHARACTER_ASSET_SLOTS: Record<CharacterSlotId, CharacterAssetSlot> = {
  tower: {
    id: 'tower',
    characterName: 'Avengers Tower',
    divisionName: 'Command Deck',
    defaultImageUrl: '/src/assets/images/avengers_tower_skyline_1797586618941.jpg',
    accentHex: '#F59E0B',
    secondaryHex: '#38BDF8',
    gradientClass: 'from-amber-500/20 via-sky-500/10 to-slate-950',
    badgeTextClass: 'text-amber-400',
    borderAccentClass: 'border-amber-500/30',
  },
  ironman: {
    id: 'ironman',
    characterName: 'Iron Man',
    divisionName: 'Stark AI & Industries',
    defaultImageUrl: null,
    accentHex: '#E11D48',
    secondaryHex: '#F59E0B',
    gradientClass: 'from-rose-600/25 via-amber-500/15 to-slate-950',
    badgeTextClass: 'text-amber-400',
    borderAccentClass: 'border-rose-500/30',
  },
  captain: {
    id: 'captain',
    characterName: 'Captain America',
    divisionName: 'Discipline Centre',
    defaultImageUrl: null,
    accentHex: '#3B82F6',
    secondaryHex: '#EF4444',
    gradientClass: 'from-blue-600/25 via-slate-900 to-rose-950/30',
    badgeTextClass: 'text-blue-400',
    borderAccentClass: 'border-blue-500/30',
  },
  hulk: {
    id: 'hulk',
    characterName: 'Hulk',
    divisionName: 'Gamma Fitness Lab',
    defaultImageUrl: '/src/assets/images/hero_hulk_gamma_1797586619590.jpg',
    accentHex: '#10B981',
    secondaryHex: '#059669',
    gradientClass: 'from-emerald-600/25 via-slate-900 to-slate-950',
    badgeTextClass: 'text-emerald-400',
    borderAccentClass: 'border-emerald-500/30',
  },
  strange: {
    id: 'strange',
    characterName: 'Doctor Strange',
    divisionName: 'Time Management',
    defaultImageUrl: '/src/assets/images/hero_mystic_sorcerer_1797586619192.jpg',
    accentHex: '#F59E0B',
    secondaryHex: '#8B5CF6',
    gradientClass: 'from-amber-500/20 via-violet-600/15 to-slate-950',
    badgeTextClass: 'text-amber-400',
    borderAccentClass: 'border-amber-500/30',
  },
  widow: {
    id: 'widow',
    characterName: 'Black Widow',
    divisionName: 'Intelligence Centre',
    defaultImageUrl: null,
    accentHex: '#EF4444',
    secondaryHex: '#1E293B',
    gradientClass: 'from-red-600/25 via-zinc-900 to-slate-950',
    badgeTextClass: 'text-red-400',
    borderAccentClass: 'border-red-500/30',
  },
  panther: {
    id: 'panther',
    characterName: 'Black Panther',
    divisionName: 'Knowledge Centre',
    defaultImageUrl: null,
    accentHex: '#A855F7',
    secondaryHex: '#6366F1',
    gradientClass: 'from-purple-600/25 via-slate-900 to-indigo-950/40',
    badgeTextClass: 'text-purple-400',
    borderAccentClass: 'border-purple-500/30',
  },
  hawkeye: {
    id: 'hawkeye',
    characterName: 'Hawkeye',
    divisionName: 'Focus Centre',
    defaultImageUrl: null,
    accentHex: '#A855F7',
    secondaryHex: '#FBBF24',
    gradientClass: 'from-purple-500/20 via-amber-500/10 to-slate-950',
    badgeTextClass: 'text-purple-300',
    borderAccentClass: 'border-purple-400/30',
  },
  thor: {
    id: 'thor',
    characterName: 'Thor',
    divisionName: 'Alert & Energy Grid',
    defaultImageUrl: null,
    accentHex: '#38BDF8',
    secondaryHex: '#F59E0B',
    gradientClass: 'from-sky-500/25 via-amber-500/10 to-slate-950',
    badgeTextClass: 'text-sky-400',
    borderAccentClass: 'border-sky-500/30',
  },
};

export function resolveCharacterImage(
  slotId: CharacterSlotId,
  overrides?: Record<string, string>,
): string | null {
  if (overrides && overrides[slotId]) {
    return overrides[slotId];
  }
  return CHARACTER_ASSET_SLOTS[slotId].defaultImageUrl;
}
