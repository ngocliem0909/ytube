import React from 'react';
import { Bell, Search } from 'lucide-react';
import { useApp } from '../store/AppContext';

export const YTubeLogo: React.FC<{ onClick?: () => void }> = ({ onClick }) => (
  <button
    onClick={onClick}
    className="flex items-center gap-2 group focus:outline-none cursor-pointer"
    aria-label="YTube Trang chủ"
  >
    {/* Red outlined rounded play triangle icon matching screenshot */}
    <svg
      width="30"
      height="26"
      viewBox="0 0 32 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="transition-transform duration-200 group-hover:scale-105"
    >
      <path
        d="M5.5 3.6C5.5 1.9 7.35 0.85 8.82 1.7L27.2 12.1C28.68 12.95 28.68 15.05 27.2 15.9L8.82 26.3C7.35 27.15 5.5 26.1 5.5 24.4V3.6Z"
        stroke="#EE272B"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 9.8L20.2 14L12.5 18.2V9.8Z"
        fill="#EE272B"
      />
    </svg>
    <span className="text-[22px] font-extrabold tracking-tight leading-none select-none">
      <span className="text-white">Y</span>
      <span className="text-[#EE272B]">Tube</span>
    </span>
  </button>
);

export const Header: React.FC = () => {
  const {
    setActiveTab,
    setActiveCategory,
    setSubRoute,
    setSearchOpen,
    setNotificationsOpen,
    unreadCount,
    googleUser,
    linkedChannel,
    cloudAccount,
  } = useApp();

  const headerAvatar = googleUser?.picture || linkedChannel?.avatar || '';
  const headerName = googleUser?.name || cloudAccount?.displayName || linkedChannel?.name || '';

  const goHome = () => {
    setActiveTab('home');
    setActiveCategory('home');
    setSubRoute(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      {/* Solid status-bar background shield so scrolling content stays cleanly behind Dynamic Island without blurring Header icons */}
      <div
        className="lg:hidden fixed top-0 inset-x-0 h-[env(safe-area-inset-top,0px)] bg-[#0b0c10] z-40 pointer-events-none"
        aria-hidden="true"
      />
      <header className="relative lg:sticky lg:top-0 z-30 bg-[#0b0c10] border-b border-white/[0.06] safe-top-header">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
        <YTubeLogo onClick={goHome} />

        {/* Desktop quick search trigger bar */}
        <button
          onClick={() => setSearchOpen(true)}
          className="hidden md:flex items-center gap-3 flex-1 max-w-md h-10 px-4 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-sm text-[#8e929f] transition cursor-pointer"
        >
          <Search className="w-4 h-4 text-[#8e929f]" />
          <span>Tìm kiếm video, bài hát, kênh hoặc dán link YouTube...</span>
        </button>

        <div className="flex items-center gap-2.5">
          {/* Notification Bell with red indicator dot */}
          <button
            onClick={() => setNotificationsOpen(true)}
            className="relative w-10 h-10 rounded-full flex items-center justify-center text-white/90 hover:bg-white/10 active:scale-95 transition cursor-pointer"
            aria-label="Thông báo"
          >
            <Bell className="w-[22px] h-[22px]" strokeWidth={1.9} />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-[#ff2a36] ring-2 ring-[#0b0c10]" />
            )}
          </button>

          {/* Circular dark search button matching screenshot (mobile) */}
          <button
            onClick={() => setSearchOpen(true)}
            className="md:hidden w-10 h-10 rounded-full bg-white/[0.1] hover:bg-white/[0.16] border border-white/[0.08] flex items-center justify-center text-white active:scale-95 transition cursor-pointer"
            aria-label="Tìm kiếm"
          >
            <Search className="w-[19px] h-[19px]" strokeWidth={2.1} />
          </button>

          {/* Signed-in Avatar quick button */}
          {(headerAvatar || cloudAccount) && (
            <button
              onClick={() => setActiveTab('profile')}
              className="w-9 h-9 rounded-full overflow-hidden ring-2 ring-[#1d9bf0]/70 hover:ring-[#38a8ff] active:scale-95 transition cursor-pointer bg-[#1d9bf0]/25 flex items-center justify-center text-xs font-bold text-white"
              aria-label={`Tài khoản ${headerName}`}
              title={headerName}
            >
              {headerAvatar ? (
                <img src={headerAvatar} alt={headerName} className="w-full h-full object-cover" />
              ) : (
                <span>{(headerName || 'U').slice(0, 1).toUpperCase()}</span>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
    </>
  );
};
