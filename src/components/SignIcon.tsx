import React from 'react';
import type { SignType } from '../types';

interface SignIconProps {
  type: SignType;
  size?: number;
  decorative?: boolean;
}

const SIGN_ART: Record<SignType, { src: string; alt: string }> = {
  whale: {
    src: '/images/whale-sign.jpg',
    alt: 'Watercolor illustration of a gentle blue whale',
  },
  teddy_bear: {
    src: '/images/teddy-bear-sign.jpg',
    alt: 'Watercolor illustration of a soft cream teddy bear',
  },
  cardinal: {
    src: '/images/cardinal-sign.jpg',
    alt: 'Watercolor illustration of a red northern cardinal',
  },
  rainbow: {
    src: '/images/rainbow-sign.jpg',
    alt: 'Watercolor illustration of a pastel rainbow with clouds',
  },
  fox: {
    src: '/images/fox-sign.jpg',
    alt: 'Watercolor illustration of a gentle curled red fox',
  },
};

export function SignIcon({ type, size = 48, decorative = false }: SignIconProps) {
  const art = SIGN_ART[type];
  const imgSize = Math.round(size * 1.24);
  return (
    <img
      src={art.src}
      alt={decorative ? '' : art.alt}
      aria-hidden={decorative ? true : undefined}
      className="sign-watercolor-img"
      style={{
        width: `${imgSize}px`,
        height: `${imgSize}px`,
      }}
    />
  );
}
