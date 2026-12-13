import React, { useRef, useState } from 'react';
import {
  ChevronRight,
  Clock,
  Download,
  Globe,
  Headphones,
  Heart,
  History,
  ListMusic,
  PlayCircle,
  Settings,
  Trash2,
  TvMinimalPlay,
  Upload,
  User,
} from 'lucide-react';
import { useApp } from '../store/AppContext';

export const ProfileView: React.FC = () => {
  const {
    history,
    watchLater,
    likedVideos,
    customPlaylists,
    subscriptions,
    settings,
    updateSettings,
    clearHistory,
    clearSearchHistory,
    exportUserData,
    importUserData,
    setSubRoute,
    setActiveTab,
    showToast,
  } = useApp();

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.displayName);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleExport = () => {
    const json = exportUserData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ytube-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Đã xuất tệp sao lưu dữ liệu YTube');
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importUserData(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6 pb-8 pt-2 max-w-3xl mx-auto">
      {/* User Profile Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#171c2d] via-[#12141e] to-[#0e1017] border border-white/[0.08] p-5 flex items-center gap-4">
        <div className="w-16 h-16 rounded-full pill-active-blue flex items-center justify-center text-white shrink-0">
          <User className="w-8 h-8" />
        </div>
        <div className="flex-1 min-w-0">
          {editingName ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (nameDraft.trim()) updateSettings({ displayName: nameDraft.trim() });
                setEditingName(false);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="h-9 px-3 rounded-xl bg-white/10 border border-[#1d9bf0] text-sm text-white focus:outline-none w-48"
              />
              <button
                type="submit"
                className="px-3 h-9 rounded-xl pill-active-blue text-xs font-semibold text-white cursor-pointer"
              >
                Lưu
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-white truncate">{settings.displayName}</h1>
              <button
                onClick={() => {
                  setNameDraft(settings.displayName);
                  setEditingName(true);
                }}
                className="text-xs text-[#38a8ff] hover:underline cursor-pointer"
              >
                Đổi tên
              </button>
            </div>
          )}
          <p className="text-xs text-[#8e929f] mt-1">
            Nguồn phát trực tuyến YouTube • Đồng bộ cục bộ trên trình duyệt
          </p>
        </div>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          {
            label: 'Đã xem',
            value: history.length,
            icon: History,
            color: 'text-[#1d9bf0]',
            onClick: () => setSubRoute({ type: 'seeAll', section: 'history' }),
          },
          {
            label: 'Xem sau',
            value: watchLater.length,
            icon: Clock,
            color: 'text-[#38a8ff]',
            onClick: () => setSubRoute({ type: 'seeAll', section: 'watchLater' }),
          },
          {
            label: 'Đã thích',
            value: likedVideos.length,
            icon: Heart,
            color: 'text-[#ff5c62]',
            onClick: () => setSubRoute({ type: 'seeAll', section: 'liked' }),
          },
          {
            label: 'Kênh đăng ký',
            value: subscriptions.length,
            icon: TvMinimalPlay,
            color: 'text-[#ff7b29]',
            onClick: () => setActiveTab('subscriptions'),
          },
        ].map((stat) => (
          <button
            key={stat.label}
            onClick={stat.onClick}
            className="p-4 rounded-2xl bg-white/[0.04] hover:bg-white/[0.07] border border-white/[0.07] text-left transition cursor-pointer"
          >
            <stat.icon className={`w-5 h-5 ${stat.color}`} />
            <p className="text-2xl font-bold text-white mt-2">{stat.value}</p>
            <p className="text-xs text-[#8e929f]">{stat.label}</p>
          </button>
        ))}
      </div>

      {/* Quick Library Links */}
      <section className="rounded-2xl bg-white/[0.035] border border-white/[0.07] divide-y divide-white/[0.06] overflow-hidden">
        <button
          onClick={() => setSubRoute({ type: 'seeAll', section: 'history' })}
          className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-white/[0.05] cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <History className="w-4 h-4 text-[#1d9bf0]" />
            Lịch sử video đã xem
          </span>
          <ChevronRight className="w-4 h-4 text-[#6e7382]" />
        </button>

        <button
          onClick={() => setActiveTab('playlists')}
          className="w-full flex items-center justify-between px-4 py-3.5 hover:bg-white/[0.05] cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-white">
            <ListMusic className="w-4 h-4 text-[#1d9bf0]" />
            Quản lý Playlist ({customPlaylists.length})
          </span>
          <ChevronRight className="w-4 h-4 text-[#6e7382]" />
        </button>
      </section>

      {/* Settings Section */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <Settings className="w-4 h-4 text-[#38a8ff]" />
          <h2 className="text-base font-bold text-white">Cài đặt phát & Nội dung</h2>
        </div>

        <div className="rounded-2xl bg-white/[0.035] border border-white/[0.07] divide-y divide-white/[0.06]">
          {/* Background Playback */}
          <div className="flex items-center justify-between px-4 py-3.5 gap-3">
            <div className="flex items-center gap-3">
              <Headphones className="w-4 h-4 text-[#38a8ff] shrink-0" />
              <div>
                <p className="text-sm font-medium text-white">Phát nhạc nền khi thoát app</p>
                <p className="text-xs text-[#8e929f]">
                  Giữ phiên âm thanh, tự tiếp tục phát & điều khiển trên màn hình khóa
                </p>
              </div>
            </div>
            <button
              onClick={() => {
                const next = !settings.backgroundPlayback;
                updateSettings({ backgroundPlayback: next });
                showToast(next ? 'Đã bật phát nhạc nền' : 'Đã tắt phát nhạc nền');
              }}
              className={`shrink-0 w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                settings.backgroundPlayback ? 'bg-[#1d9bf0]' : 'bg-white/15'
              }`}
              aria-label="Bật tắt phát nhạc nền"
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.backgroundPlayback ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Autoplay */}
          <div className="flex items-center justify-between px-4 py-3.5">
            <div className="flex items-center gap-3">
              <PlayCircle className="w-4 h-4 text-[#38a8ff]" />
              <div>
                <p className="text-sm font-medium text-white">Tự động phát video tiếp theo</p>
                <p className="text-xs text-[#8e929f]">Chuyển bài tự động khi kết thúc video</p>
              </div>
            </div>
            <button
              onClick={() => updateSettings({ autoplay: !settings.autoplay })}
              className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer ${
                settings.autoplay ? 'bg-[#1d9bf0]' : 'bg-white/15'
              }`}
              aria-label="Bật tắt tự động phát"
            >
              <span
                className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                  settings.autoplay ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Region */}
          <div className="flex items-center justify-between px-4 py-3.5 gap-4">
            <div className="flex items-center gap-3">
              <Globe className="w-4 h-4 text-[#38a8ff]" />
              <div>
                <p className="text-sm font-medium text-white">Vùng nội dung YouTube</p>
                <p className="text-xs text-[#8e929f]">Chọn xu hướng và đề xuất theo khu vực</p>
              </div>
            </div>
            <div className="flex shrink-0 rounded-full bg-white/[0.06] p-0.5 border border-white/10">
              {(['VN', 'US'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => {
                    updateSettings({ region: r });
                    showToast(r === 'VN' ? 'Đã chuyển sang khu vực Việt Nam' : 'Switched to Global (US)');
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                    settings.region === r ? 'pill-active-blue text-white' : 'text-[#9ba0ae]'
                  }`}
                >
                  {r === 'VN' ? 'Việt Nam' : 'Quốc tế'}
                </button>
              ))}
            </div>
          </div>

          {/* Backup / Restore */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div>
              <p className="text-sm font-medium text-white">Sao lưu & Khôi phục dữ liệu</p>
              <p className="text-xs text-[#8e929f]">Xuất hoặc nhập lịch sử, playlist, kênh đăng ký</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleExport}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#38a8ff]" />
                Sao lưu
              </button>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-[#38a8ff]" />
                Khôi phục
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImport}
                className="hidden"
              />
            </div>
          </div>

          {/* Clear Data */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
            <div>
              <p className="text-sm font-medium text-white">Dọn dẹp lịch sử</p>
              <p className="text-xs text-[#8e929f]">Xóa lịch sử xem hoặc lịch sử tìm kiếm</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={clearHistory}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#ee272b]/15 hover:bg-[#ee272b]/25 text-xs font-semibold text-[#ff6b70] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa lịch sử xem
              </button>
              <button
                onClick={clearSearchHistory}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-xs font-semibold text-[#c7cbd6] cursor-pointer"
              >
                Xóa tìm kiếm
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
