import React from 'react';
import type { SignType } from '../types';

interface SignIconProps {
  type: SignType;
  size?: number;
}

export function SignIcon({ type, size = 48 }: SignIconProps) {
  if (type === 'cardinal') {
    const imgSize = Math.round(size * 1.18);
    return (
      <img
        src="/images/cardinal-sign.jpg"
        alt="Red Northern Cardinal"
        className="cardinal-sign-img"
        style={{
          width: `${imgSize}px`,
          height: `${imgSize}px`,
        }}
      />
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
