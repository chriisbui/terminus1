import { useEffect, useState } from 'react';
import { CharacterDef } from '../game/types';

interface CharacterAvatarProps {
  character?: CharacterDef | null;
  speaker?: string;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'VA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function getAccentClasses(role?: string, name?: string): string {
  const key = (role || '').toLowerCase();
  if (key.includes('command') || key.includes('hq')) {
    return 'border-sky-500/60 bg-sky-950/70 text-sky-300';
  }
  if (key.includes('squad') || key.includes('ally') || key.includes('pilot')) {
    return 'border-emerald-500/60 bg-emerald-950/70 text-emerald-300';
  }
  if (key.includes('merc') || key.includes('hostile') || key.includes('enemy')) {
    return 'border-amber-500/60 bg-amber-950/70 text-amber-300';
  }
  if (key.includes('informant') || key.includes('scientist') || key.includes('contact')) {
    return 'border-violet-500/60 bg-violet-950/70 text-violet-300';
  }
  let hash = 0;
  const seed = name || 'VA';
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const palette = [
    'border-sky-500/60 bg-sky-950/70 text-sky-300',
    'border-teal-500/60 bg-teal-950/70 text-teal-300',
    'border-indigo-500/60 bg-indigo-950/70 text-indigo-300',
    'border-amber-500/60 bg-amber-950/70 text-amber-300',
  ];
  return palette[Math.abs(hash) % palette.length];
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-9 h-9 text-xs',
  md: 'w-14 h-14 text-base',
  lg: 'w-16 h-16 text-lg',
};

export function CharacterAvatar({ character, speaker, size = 'md' }: CharacterAvatarProps) {
  const [imgError, setImgError] = useState(false);
  const portraitUrl = character?.portraitUrl?.trim() || '';

  useEffect(() => {
    setImgError(false);
  }, [portraitUrl]);

  const displayName = character?.name || speaker || 'Tactical Ops';
  const sizeClass = SIZE_CLASSES[size];

  if (portraitUrl && !imgError) {
    return (
      <div
        className={`${sizeClass} shrink-0 rounded-lg border border-slate-600/80 bg-slate-900 overflow-hidden shadow-inner`}
      >
        <img
          src={portraitUrl}
          alt={displayName}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} shrink-0 rounded-lg border flex items-center justify-center font-display font-bold tracking-wider select-none shadow-inner ${getAccentClasses(
        character?.role,
        displayName
      )}`}
      aria-label={displayName}
    >
      {getInitials(displayName)}
    </div>
  );
}
