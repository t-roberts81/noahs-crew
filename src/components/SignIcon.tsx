import React from 'react';
import type { SignType } from '../types';

interface SignIconProps {
  type: SignType;
  size?: number;
}

export function SignIcon({ type, size = 48 }: SignIconProps) {
  if (type === 'cardinal') {
    return (
      <svg
        viewBox="0 0 64 64"
        width={size}
        height={size}
        role="img"
        aria-label="Red cardinal"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M12 44c5.5-12.5 16-19.5 30-17.5l9-12.5-1 17.5c5.2 7 2 16-6.2 20.2C33.5 56.8 20.5 52.8 12 44Z"
          fill="#c42b2b"
        />
        <path d="M27 26.5 39.5 9 38.5 28.5Z" fill="#9f1b20" />
        <path
          d="M39.5 28.5c3.2 0 5.5 1.8 6.5 4.2-2.2 1.8-5.1 2-7.5.7Z"
          fill="#1b1c1e"
        />
        <path d="m47.5 30.5 13 4.8-13 4Z" fill="#e69d28" />
        <circle cx="43" cy="30.6" r="2" fill="#171717" />
        <circle cx="43.6" cy="30" r="0.6" fill="#ffffff" />
        <path
          d="M23 49.5 20 57.5m12-8-1 8"
          stroke="#75492b"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  const emojiMap: Record<Exclude<SignType, 'cardinal'>, { char: string; label: string }> = {
    whale: { char: '🐋', label: 'Whale' },
    teddy_bear: { char: '🧸', label: 'Teddy bear' },
    rainbow: { char: '🌈', label: 'Rainbow' },
    fox: { char: '🦊', label: 'Fox' },
  };

  const item = emojiMap[type];
  return (
    <span
      role="img"
      aria-label={item.label}
      style={{ fontSize: `${Math.round(size * 0.86)}px`, lineHeight: 1 }}
    >
      {item.char}
    </span>
  );
}
