import React from 'react';
import {
  Clock,
  FolderPlus,
  Heart,
  History,
  Home,
  TvMinimalPlay,
  User,
} from 'lucide-react';
import type { MainTab } from '../types';
import { useApp } from '../store/AppContext';

const NAV_ITEMS: { id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Trang chủ', icon: Home },
  { id: 'subscriptions', label: 'Kênh đăng ký', icon: TvMinimalPlay },
  { id: 'playlists', label: 'Playlist', icon: FolderPlus },
  { id: 'profile', label: 'Tôi', icon: User },
];

/* Mobile Fixed Glass Bottom Dock matching screenshot */
export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab } = useApp();

  return (
    <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 glass-dock pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-lg mx-auto px-3 py-1.5 grid grid-cols-4 gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 px-2 rounded-2xl transition-all duration-200 cursor-pointer ${
                isActive ? 'nav-pill-active text-[#1d9bf0]' : 'text-[#a0a5b5] hover:text-white'
              }`}
            >
              <Icon
                className={`w-[22px] h-[22px] ${isActive ? 'text-[#1d9bf0]' : ''}`}
              />
              <span
                className={`text-[10.5px] mt-0.5 font-medium truncate max-w-full ${
                  isActive ? 'text-[#1d9bf0] font-semibold' : ''
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

/* Desktop Left Sidebar Navigation Rail */
export const DesktopSidebar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    subRoute,
    setSubRoute,
    subscriptions,
    openChannel,
    history,
    watchLater,
    likedVideos,
  } = useApp();

  return (
    <aside className="hidden lg:flex flex-col w-60 shrink-0 sticky top-14 h-[calc(100vh-3.5rem)] overflow-y-auto border-r border-white/[0.06] px-3 py-4 gap-5">
      <div className="space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id && !subRoute;
          return (
            <button
              key={item.id}
              onClick={() => setActiveTab(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[14px] font-medium transition cursor-pointer ${
                isActive
                  ? 'pill-active-blue text-white'
                  : 'text-[#c7cbd6] hover:bg-white/[0.06] hover:text-white'
              }`}
            >
              <Icon className="w-[19px] h-[19px]" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      <div className="border-t border-white/[0.06] pt-4 space-y-1">
        <p className="px-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#6e7382] mb-1.5">
          Thư viện của bạn
        </p>
        <button
          onClick={() => setSubRoute({ type: 'seeAll', section: 'history' })}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-[13.5px] text-[#c7cbd6] hover:bg-white/[0.06] hover:text-white transition cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <History className="w-4 h-4 text-[#1d9bf0]" />
            Video đã xem
          </span>
          <span className="text-xs text-[#6e7382]">{history.length}</span>
        </button>
        <button
          onClick={() => setSubRoute({ type: 'seeAll', section: 'watchLater' })}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-[13.5px] text-[#c7cbd6] hover:bg-white/[0.06] hover:text-white transition cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <Clock className="w-4 h-4 text-[#1d9bf0]" />
            Xem sau
          </span>
          <span className="text-xs text-[#6e7382]">{watchLater.length}</span>
        </button>
        <button
          onClick={() => setSubRoute({ type: 'seeAll', section: 'liked' })}
          className="w-full flex items-center justify-between px-3.5 py-2 rounded-xl text-[13.5px] text-[#c7cbd6] hover:bg-white/[0.06] hover:text-white transition cursor-pointer"
        >
          <span className="flex items-center gap-3">
            <Heart className="w-4 h-4 text-[#ee272b]" />
            Video đã thích
          </span>
          <span className="text-xs text-[#6e7382]">{likedVideos.length}</span>
        </button>
      </div>

      {subscriptions.length > 0 && (
        <div className="border-t border-white/[0.06] pt-4 space-y-1">
          <p className="px-3.5 text-[11px] font-semibold uppercase tracking-wider text-[#6e7382] mb-1.5">
            Kênh đăng ký
          </p>
          {subscriptions.slice(0, 8).map((ch) => (
            <button
              key={ch.id}
              onClick={() => openChannel(ch.id, ch.name, ch.avatar)}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13.5px] text-[#c7cbd6] hover:bg-white/[0.06] hover:text-white transition cursor-pointer"
            >
              <div className="w-6 h-6 rounded-full overflow-hidden bg-[#1e202a] shrink-0 flex items-center justify-center text-[11px] font-bold">
                {ch.avatar ? (
                  <img src={ch.avatar} alt={ch.name} className="w-full h-full object-cover" />
                ) : (
                  ch.name.slice(0, 1).toUpperCase()
                )}
              </div>
              <span className="truncate">{ch.name}</span>
            </button>
          ))}
        </div>
      )}
    </aside>
  );
};
