import React from 'react';
import {
  Clapperboard,
  Cpu,
  Flame,
  Gamepad2,
  Home,
  Mic,
  Music2,
  Radio,
  Trophy,
} from 'lucide-react';
import type { CategorySlug } from '../types';

export interface CategoryOption {
  slug: CategorySlug;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const CATEGORIES: CategoryOption[] = [
  { slug: 'home', label: 'Trang chủ', icon: Home },
  { slug: 'trending', label: 'Xu hướng', icon: Flame },
  { slug: 'live', label: 'Trực tiếp', icon: Radio },
  { slug: 'movies', label: 'Phim', icon: Clapperboard },
  { slug: 'music', label: 'Âm nhạc', icon: Music2 },
  { slug: 'gaming', label: 'Trò chơi', icon: Gamepad2 },
  { slug: 'sports', label: 'Thể thao', icon: Trophy },
  { slug: 'tech', label: 'Công nghệ', icon: Cpu },
  { slug: 'podcast', label: 'Podcast', icon: Mic },
];

interface CategoryPillsProps {
  active: CategorySlug;
  onChange: (slug: CategorySlug) => void;
}

export const CategoryPills: React.FC<CategoryPillsProps> = ({ active, onChange }) => {
  return (
    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-2 px-4 -mx-4">
      {CATEGORIES.map((cat) => {
        const Icon = cat.icon;
        const isActive = active === cat.slug;
        return (
          <button
            key={cat.slug}
            onClick={() => onChange(cat.slug)}
            className={`shrink-0 flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13.5px] font-medium transition-all duration-200 cursor-pointer active:scale-95 ${
              isActive
                ? 'pill-active-blue text-white'
                : 'pill-glass text-[#e4e6ed] hover:text-white'
            }`}
          >
            <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-[#c2c6d4]'}`} />
            <span>{cat.label}</span>
          </button>
        );
      })}
    </div>
  );
};
