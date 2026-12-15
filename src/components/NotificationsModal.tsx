import React from 'react';
import { Bell, CheckCheck, X } from 'lucide-react';
import { useApp } from '../store/AppContext';
import { ChannelAvatar } from './VideoCard';

export const NotificationsModal: React.FC = () => {
  const {
    notificationsOpen,
    setNotificationsOpen,
    notifications,
    markAllNotificationsRead,
    playVideo,
  } = useApp();

  if (!notificationsOpen) return null;

  return (
    <div
      onClick={() => setNotificationsOpen(false)}
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex justify-end"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md h-full bg-[#11131b] border-l border-white/[0.08] flex flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-3 border-b border-white/[0.07] bg-[#11131b] shrink-0">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#1d9bf0]" />
            <h2 className="text-base font-bold text-white">Thông báo</h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={markAllNotificationsRead}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium text-[#38a8ff] hover:bg-white/[0.06] cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              Đọc tất cả
            </button>
            <button
              onClick={() => setNotificationsOpen(false)}
              className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9ba0ae] hover:text-white cursor-pointer"
              aria-label="Đóng thông báo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 pb-[calc(env(safe-area-inset-bottom,0px)+20px)] space-y-1.5">
          {notifications.length === 0 ? (
            <p className="text-sm text-[#8e929f] text-center py-12">
              Chưa có thông báo mới.
            </p>
          ) : (
            notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  markAllNotificationsRead();
                  setNotificationsOpen(false);
                  playVideo(n.video);
                }}
                className={`w-full flex items-start gap-3 p-2.5 rounded-xl text-left transition cursor-pointer ${
                  n.read ? 'hover:bg-white/[0.04]' : 'bg-[#1d9bf0]/[0.08] hover:bg-[#1d9bf0]/[0.14]'
                }`}
              >
                <div className="relative pt-1">
                  {!n.read && (
                    <span className="absolute -left-1 top-4 w-1.5 h-1.5 rounded-full bg-[#1d9bf0]" />
                  )}
                  <ChannelAvatar src={n.channelAvatar} name={n.channelName} size="sm" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-medium text-[#f2f4f8] line-clamp-2 leading-snug">
                    <span className="font-semibold text-white">{n.channelName}</span> vừa đăng:{' '}
                    {n.title}
                  </p>
                  <p className="text-[11.5px] text-[#8e929f] mt-1">{n.timeText}</p>
                </div>
                <img
                  src={n.thumbnail}
                  alt={n.title}
                  className="w-16 aspect-video rounded-md object-cover shrink-0 bg-[#1a1d28]"
                />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
