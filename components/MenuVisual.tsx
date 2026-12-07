'use client';

import React from 'react';
import {
  Coffee,
  UtensilsCrossed,
  Croissant,
  CupSoda,
  Flame,
  Milk,
} from 'lucide-react';
import { MenuItem } from '@/types/warkop';

interface MenuVisualProps {
  tone: MenuItem['imageTone'];
  available: boolean;
  size?: 'sm' | 'md';
  label?: string;
  imageUrl?: string;
}

export default function MenuVisual({
  tone,
  available,
  size = 'md',
  label,
  imageUrl,
}: MenuVisualProps) {
  const config: Record<
    MenuItem['imageTone'],
    {
      bg: string;
      iconColor: string;
      Icon: React.ComponentType<{ className?: string }>;
      subtitle: string;
    }
  > = {
    coffee: {
      bg: 'from-[#f4ebe1] via-[#ead9c7] to-[#dcc2a6]',
      iconColor: 'text-[#5c3a21]',
      Icon: Coffee,
      subtitle: 'Racikan Kopi',
    },
    noodle: {
      bg: 'from-[#fbf0df] via-[#f6dfc0] to-[#ecc899]',
      iconColor: 'text-[#8c4f12]',
      Icon: UtensilsCrossed,
      subtitle: 'Dapur Hangat',
    },
    toast: {
      bg: 'from-[#f8eee3] via-[#f0dec8] to-[#e4c7a4]',
      iconColor: 'text-[#734109]',
      Icon: Croissant,
      subtitle: 'Camilan Gurih',
    },
    tea: {
      bg: 'from-[#f4ebe1] via-[#eadbc8] to-[#dec5a8]',
      iconColor: 'text-[#6c4423]',
      Icon: CupSoda,
      subtitle: 'Segar Dingin',
    },
    ginger: {
      bg: 'from-[#f7ece0] via-[#edd8c2] to-[#dfbe9b]',
      iconColor: 'text-[#7a3f18]',
      Icon: Flame,
      subtitle: 'Wedang Hangat',
    },
    bottle: {
      bg: 'from-[#f1e6da] via-[#e4d2be] to-[#d4ba9e]',
      iconColor: 'text-[#4a2d18]',
      Icon: Milk,
      subtitle: 'Kemasan Botol',
    },
  };

  const current = config[tone] || config.coffee;
  const IconComp = current.Icon;

  if (size === 'sm') {
    return (
      <div
        className={`w-12 h-12 rounded-lg bg-gradient-to-br ${current.bg} flex items-center justify-center shrink-0 overflow-hidden ${
          !available ? 'grayscale opacity-60' : ''
        }`}
      >
        {imageUrl ? (
          <img
            src={imageUrl}
            alt={label || current.subtitle}
            className="w-full h-full object-cover"
          />
        ) : (
          <IconComp className={`w-5 h-5 ${current.iconColor}`} />
        )}
      </div>
    );
  }

  return (
    <div
      className={`relative w-full h-28 rounded-lg bg-gradient-to-br ${current.bg} flex flex-col items-center justify-center overflow-hidden ${
        !available ? 'grayscale opacity-65' : ''
      }`}
    >
      {imageUrl ? (
        <img
          src={imageUrl}
          alt={label || current.subtitle}
          className="w-full h-full object-cover"
        />
      ) : (
        <>
          <div className="w-12 h-12 rounded-full bg-white/85 backdrop-blur-xs flex items-center justify-center shadow-xs">
            <IconComp className={`w-6 h-6 ${current.iconColor}`} />
          </div>
          <span className="mt-1.5 text-[11px] font-medium text-on-surface-variant/85">
            {label || current.subtitle}
          </span>
        </>
      )}
    </div>
  );
}
