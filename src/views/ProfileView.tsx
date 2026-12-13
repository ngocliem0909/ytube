import React, { useRef, useState } from 'react';
import {
  AtSign,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Cloud,
  Copy,
  Download,
  Globe,
  Headphones,
  Heart,
  History,
  KeyRound,
  ListMusic,
  Lock,
  LogOut,
  Mail,
  PlayCircle,
  RefreshCw,
  Settings,
  Trash2,
  TvMinimalPlay,
  Upload,
  User,
} from 'lucide-react';
import { useApp } from '../store/AppContext';
import { getOAuthRedirectUri } from '../utils/googleAuth';

const GoogleGIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
    />
  </svg>
);

export const ProfileView: React.FC = () => {
  const {
    history,
    watchLater,
    likedVideos,
    customPlaylists,
    googlePlaylists,
    linkedChannel,
    linkedChannelPlaylists,
    linkingChannel,
    connectYouTubeHandle,
    refreshLinkedChannel,
    disconnectYouTubeHandle,
    cloudAccount,
    cloudSyncing,
    loginCloudAccount,
    logoutCloudAccount,
    syncCloudNow,
    subscriptions,
    googleUser,
    isGoogleTokenValid,
    syncingGoogle,
    googleSyncError,
    lastSyncedAt,
    effectiveGoogleClientId,
    signInWithGoogle,
    signOutGoogle,
    syncYouTubeAccount,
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

  // Instant Email + Password Cloud Sign-In (Zero Google Cloud Console!)
  const [showCloudLogin, setShowCloudLogin] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');

  // Instant YouTube @handle / Channel Link (Zero Google Cloud Console!)
  const [showHandleForm, setShowHandleForm] = useState(false);
  const [handleInput, setHandleInput] = useState(linkedChannel?.handle || '');

  // Optional Advanced Google OAuth (for Private YouTube playlists)
  const [showAdvancedOAuth, setShowAdvancedOAuth] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState(settings.googleClientId || effectiveGoogleClientId);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const redirectUri = getOAuthRedirectUri();

  const avatarSrc = googleUser?.picture || linkedChannel?.avatar || '';
  const displayName = googleUser?.name || cloudAccount?.displayName || linkedChannel?.name || settings.displayName;
  const totalPlaylists = customPlaylists.length + linkedChannelPlaylists.length + googlePlaylists.length;

  const handleCloudSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await loginCloudAccount(emailInput, passwordInput);
    if (ok) {
      setShowCloudLogin(false);
      setPasswordInput('');
    }
  };

  const handleLinkChannelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ok = await connectYouTubeHandle(handleInput);
    if (ok) {
      setShowHandleForm(false);
    }
  };

  const handleSaveClientAndLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = clientIdDraft.trim();
    if (!trimmed) {
      showToast('Vui lòng dán Google OAuth Client ID');
      return;
    }
    updateSettings({ googleClientId: trimmed });
    signInWithGoogle(trimmed);
  };

  const handleCopyRedirectUri = async () => {
    await navigator.clipboard.writeText(redirectUri).catch(() => {});
    showToast(`Đã sao chép: ${redirectUri}`);
  };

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

  const formatSyncTime = (ts: number | null) => {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="space-y-6 pb-8 pt-2 max-w-3xl mx-auto">
      {/* Main Profile & Cloud Sync Card */}
      <div className="rounded-3xl bg-gradient-to-br from-[#171c2d] via-[#12141e] to-[#0e1017] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            {avatarSrc ? (
              <img
                src={avatarSrc}
                alt={displayName}
                className="w-16 h-16 rounded-full object-cover ring-2 ring-[#1d9bf0]/70"
              />
            ) : (
              <div className="w-16 h-16 rounded-full pill-active-blue flex items-center justify-center text-white">
                <User className="w-8 h-8" />
              </div>
            )}
            {(cloudAccount || linkedChannel || googleUser) && (
              <span className="absolute bottom-0 right-0 w-4 h-4 rounded-full bg-emerald-500 ring-2 ring-[#12141e]" />
            )}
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
                  className="h-9 px-3 rounded-xl bg-white/10 border border-[#1d9bf0] text-sm text-white focus:outline-none w-44"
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
                <h1 className="text-lg font-bold text-white truncate">{displayName}</h1>
                {!googleUser && (
                  <button
                    onClick={() => {
                      setNameDraft(displayName);
                      setEditingName(true);
                    }}
                    className="text-xs text-[#38a8ff] hover:underline cursor-pointer shrink-0"
                  >
                    Đổi tên
                  </button>
                )}
              </div>
            )}

            {googleUser ? (
              <div className="space-y-0.5 mt-0.5">
                <p className="text-xs text-[#9ba0ae] truncate">{googleUser.email}</p>
                <p className="text-[11.5px] text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Đã kết nối Google YouTube ({googlePlaylists.length} playlist
                    {lastSyncedAt ? ` • Lúc ${formatSyncTime(lastSyncedAt)}` : ''})
                  </span>
                </p>
              </div>
            ) : cloudAccount ? (
              <div className="space-y-0.5 mt-0.5">
                <p className="text-xs text-[#9ba0ae] truncate">{cloudAccount.email}</p>
                <p className="text-[11.5px] text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    Tự động đồng bộ đám mây
                    {cloudAccount.lastSyncedAt
                      ? ` • Lúc ${formatSyncTime(cloudAccount.lastSyncedAt)}`
                      : ''}
                  </span>
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#8e929f] mt-1">
                Đăng nhập Google YouTube 1 chạm để đồng bộ toàn bộ Playlist, Video đã thích & Kênh đăng ký
              </p>
            )}
          </div>
        </div>

        {/* Primary 1-Tap Google YouTube Login & Cloud Sync Actions */}
        <div className="pt-2 border-t border-white/[0.07] space-y-3">
          {googleSyncError && (
            <div className="p-3 rounded-2xl bg-[#ee272b]/15 border border-[#ee272b]/35 space-y-1.5">
              <p className="text-xs font-bold text-[#ff7c80]">
                Chi tiết lỗi từ Google YouTube API:
              </p>
              <p className="text-[11.5px] text-[#ffd0d2] break-words leading-relaxed">
                {googleSyncError}
              </p>
              {(/not been used|disabled|accessNotConfigured/i.test(googleSyncError) && (
                <a
                  href="https://console.cloud.google.com/apis/library/youtube.googleapis.com?project=1005270572984"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block mt-1 text-xs font-semibold text-[#38a8ff] underline"
                >
                  → Bấm vào đây để bật YouTube Data API v3 trên Google Cloud
                </a>
              )) ||
                (/channelNotFound/i.test(googleSyncError) && (
                  <a
                    href="https://www.youtube.com/create_channel"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block mt-1 text-xs font-semibold text-[#38a8ff] underline"
                  >
                    → Tài khoản này chưa tạo kênh YouTube, bấm vào đây để khởi tạo kênh
                  </a>
                ))}
            </div>
          )}

          {googleUser ? (
            <div className="flex flex-wrap items-center gap-2">
              {isGoogleTokenValid ? (
                <button
                  disabled={syncingGoogle}
                  onClick={() => syncYouTubeAccount()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-full pill-active-blue text-xs font-semibold text-white disabled:opacity-60 cursor-pointer active:scale-95 transition"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingGoogle ? 'animate-spin' : ''}`} />
                  <span>{syncingGoogle ? 'Đang đồng bộ...' : 'Đồng bộ YouTube ngay'}</span>
                </button>
              ) : (
                <button
                  onClick={() => signInWithGoogle()}
                  className="flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[#11131b] text-xs font-bold hover:bg-white/95 cursor-pointer active:scale-95 transition"
                >
                  <GoogleGIcon className="w-4 h-4" />
                  <span>Làm mới phiên Google</span>
                </button>
              )}

              <button
                onClick={signOutGoogle}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/[0.07] hover:bg-[#ee272b]/20 text-xs font-semibold text-[#c7cbd6] hover:text-[#ff7c80] cursor-pointer transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất Google</span>
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => signInWithGoogle()}
                className="flex items-center gap-2.5 px-4 py-2.5 rounded-full bg-white hover:bg-white/95 text-[#11131b] text-[13.5px] font-bold shadow-lg shadow-black/25 active:scale-95 transition cursor-pointer"
              >
                <GoogleGIcon className="w-4 h-4" />
                <span>Đăng nhập bằng Google YouTube</span>
              </button>

              {!cloudAccount && !showCloudLogin && (
                <button
                  onClick={() => setShowCloudLogin(true)}
                  className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white active:scale-95 transition cursor-pointer"
                >
                  <Cloud className="w-3.5 h-3.5 text-[#38a8ff]" />
                  <span>Đồng bộ Email</span>
                </button>
              )}
            </div>
          )}

          {cloudAccount && (
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.05]">
              <span className="text-[11.5px] text-[#8e929f] mr-auto">
                YTube Cloud: <strong className="text-white/90">{cloudAccount.email}</strong>
              </span>
              <button
                disabled={cloudSyncing}
                onClick={syncCloudNow}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-[#38a8ff] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3 h-3 ${cloudSyncing ? 'animate-spin' : ''}`} />
                <span>Đồng bộ Cloud</span>
              </button>
              <button
                onClick={logoutCloudAccount}
                className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-[#ee272b]/20 text-xs font-semibold text-[#9ba0ae] hover:text-[#ff7c80] cursor-pointer"
              >
                <LogOut className="w-3 h-3" />
                <span>Thoát</span>
              </button>
            </div>
          )}

          {!cloudAccount && showCloudLogin && (
            <form
              onSubmit={handleCloudSubmit}
              className="p-3.5 rounded-2xl bg-black/35 border border-[#1d9bf0]/35 space-y-2.5"
            >
              <p className="text-xs font-bold text-white">
                Đăng nhập hoặc tạo tài khoản đồng bộ đám mây bằng Email
              </p>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#7c8190] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoFocus
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="Email của bạn (VD: tenban@gmail.com)"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.07] border border-white/15 text-sm text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
                />
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#7c8190] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={4}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Mật khẩu đồng bộ (tối thiểu 4 ký tự)"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.07] border border-white/15 text-sm text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowCloudLogin(false)}
                  className="px-3.5 py-2 rounded-xl bg-white/[0.07] text-xs font-semibold text-[#c7cbd6] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={cloudSyncing}
                  className="px-4 py-2 rounded-xl pill-active-blue text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
                >
                  {cloudSyncing ? 'Đang xử lý...' : 'Đăng nhập & Đồng bộ'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Zero-Setup YouTube Channel Handle Sync Card */}
      <div className="rounded-3xl bg-white/[0.035] border border-white/[0.08] p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[#ee272b]/20 border border-[#ee272b]/35 flex items-center justify-center shrink-0">
              <PlayCircle className="w-5 h-5 text-[#ff4d52]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white">
                {linkedChannel
                  ? `Kênh YouTube: ${linkedChannel.name}`
                  : 'Lấy Playlist từ kênh YouTube của bạn'}
              </h2>
              <p className="text-xs text-[#8e929f] mt-0.5">
                {linkedChannel
                  ? `${linkedChannel.handle} • ${linkedChannelPlaylists.length} playlist công khai`
                  : 'Chỉ cần nhập @handle hoặc dán link kênh — không cần Google Cloud'}
              </p>
            </div>
          </div>

          {linkedChannel ? (
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                disabled={linkingChannel}
                onClick={refreshLinkedChannel}
                className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-[#38a8ff] cursor-pointer"
                title="Cập nhật lại Playlist từ kênh"
              >
                <RefreshCw className={`w-4 h-4 ${linkingChannel ? 'animate-spin' : ''}`} />
              </button>
              <button
                onClick={disconnectYouTubeHandle}
                className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-[#ee272b]/20 flex items-center justify-center text-[#9ba0ae] hover:text-[#ff6b70] cursor-pointer"
                title="Hủy liên kết"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowHandleForm((s) => !s)}
              className="shrink-0 px-3.5 py-2 rounded-full bg-white/[0.09] hover:bg-white/[0.16] text-xs font-semibold text-white cursor-pointer"
            >
              Liên kết
            </button>
          )}
        </div>

        {(showHandleForm || (!linkedChannel && false)) && (
          <form onSubmit={handleLinkChannelSubmit} className="flex flex-col sm:flex-row gap-2 pt-1">
            <div className="relative flex-1">
              <AtSign className="w-4 h-4 text-[#7c8190] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                required
                value={handleInput}
                onChange={(e) => setHandleInput(e.target.value)}
                placeholder="VD: @ngocliem0909 hoặc https://youtube.com/@..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.07] border border-white/15 text-sm text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
              />
            </div>
            <button
              type="submit"
              disabled={linkingChannel}
              className="px-4 h-10 rounded-xl pill-active-blue text-xs font-semibold text-white disabled:opacity-60 cursor-pointer shrink-0"
            >
              {linkingChannel ? 'Đang tải...' : 'Đồng bộ Playlist'}
            </button>
          </form>
        )}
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
            Quản lý Playlist ({totalPlaylists})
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

          {/* Optional Advanced Google OAuth (for Private YouTube Playlists) */}
          <div className="px-4 py-3.5 space-y-3">
            <button
              onClick={() => setShowAdvancedOAuth((s) => !s)}
              className="w-full flex items-center justify-between text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <KeyRound className="w-4 h-4 text-[#8e929f]" />
                <div>
                  <p className="text-sm font-medium text-white">
                    Google OAuth nâng cao (Playlist Riêng tư)
                  </p>
                  <p className="text-xs text-[#8e929f]">
                    {googleUser
                      ? `Đã kết nối: ${googleUser.email}`
                      : 'Tùy chọn — chỉ cần nếu muốn đọc Playlist đặt ở chế độ Riêng tư'}
                  </p>
                </div>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-[#6e7382] transition-transform ${
                  showAdvancedOAuth ? 'rotate-180' : ''
                }`}
              />
            </button>

            {showAdvancedOAuth && (
              <div className="p-3 rounded-2xl bg-black/30 border border-white/[0.08] space-y-2.5">
                {googleUser ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {isGoogleTokenValid ? (
                      <button
                        disabled={syncingGoogle}
                        onClick={() => syncYouTubeAccount()}
                        className="px-3.5 py-1.5 rounded-full pill-active-blue text-xs font-semibold text-white cursor-pointer"
                      >
                        {syncingGoogle ? 'Đang đồng bộ...' : 'Đồng bộ Google YouTube'}
                      </button>
                    ) : (
                      <button
                        onClick={() => signInWithGoogle()}
                        className="px-3.5 py-1.5 rounded-full bg-white text-[#11131b] text-xs font-bold cursor-pointer"
                      >
                        Làm mới phiên Google
                      </button>
                    )}
                    <button
                      onClick={signOutGoogle}
                      className="px-3.5 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-[#ff7c80] cursor-pointer"
                    >
                      Ngắt kết nối Google
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSaveClientAndLogin} className="space-y-2">
                    <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white/[0.05] border border-white/10">
                      <code className="flex-1 text-[11px] text-[#38a8ff] truncate">{redirectUri}</code>
                      <button
                        type="button"
                        onClick={handleCopyRedirectUri}
                        className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 text-[11px] text-white cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Chép URI
                      </button>
                    </div>
                    <input
                      type="text"
                      value={clientIdDraft}
                      onChange={(e) => setClientIdDraft(e.target.value)}
                      placeholder="Google OAuth Client ID (xxxx.apps.googleusercontent.com)"
                      className="w-full h-9 px-3 rounded-xl bg-white/[0.07] border border-white/15 text-xs text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
                    />
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-xl pill-active-blue text-xs font-semibold text-white cursor-pointer"
                    >
                      Lưu & Đăng nhập Google
                    </button>
                  </form>
                )}
              </div>
            )}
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
