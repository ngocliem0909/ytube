import React, { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Cloud,
  ExternalLink,
  Heart,
  ListEnd,
  ListPlus,
  Plus,
  Share2,
  Trash2,
  UserCircle2,
  X,
} from 'lucide-react';
import { useApp } from '../store/AppContext';

export const VideoMenuModal: React.FC = () => {
  const {
    menuVideo,
    setMenuVideo,
    isWatchLater,
    toggleWatchLater,
    isLiked,
    toggleLike,
    setSaveModalVideo,
    addToQueue,
    openChannel,
    history,
    removeFromHistory,
    showToast,
  } = useApp();

  if (!menuVideo) return null;

  const inWatchLater = isWatchLater(menuVideo.id);
  const liked = isLiked(menuVideo.id);
  const inHistory = history.some((h) => h.video.id === menuVideo.id);

  const handleShare = async () => {
    const url = `https://www.youtube.com/watch?v=${menuVideo.id}`;
    await navigator.clipboard.writeText(url).catch(() => {});
    showToast('Đã sao chép liên kết YouTube');
    setMenuVideo(null);
  };

  return (
    <div
      onClick={() => setMenuVideo(null)}
      className="fixed inset-0 z-[65] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#151722] border border-white/[0.1] overflow-hidden shadow-2xl"
      >
        <div className="flex items-center gap-3 p-4 border-b border-white/[0.07]">
          <img
            src={menuVideo.thumbnail}
            alt={menuVideo.title}
            className="w-16 aspect-video rounded-lg object-cover shrink-0"
          />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white line-clamp-2 leading-snug">
              {menuVideo.title}
            </p>
            <p className="text-xs text-[#8e929f] truncate mt-0.5">{menuVideo.channelName}</p>
          </div>
          <button
            onClick={() => setMenuVideo(null)}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9ba0ae] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-2 space-y-0.5">
          <button
            onClick={() => {
              addToQueue(menuVideo);
              setMenuVideo(null);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-sm text-[#eceef4] cursor-pointer"
          >
            <ListEnd className="w-4 h-4 text-[#38a8ff]" />
            <span>Thêm vào hàng chờ phát</span>
          </button>

          <button
            onClick={() => {
              toggleWatchLater(menuVideo);
              setMenuVideo(null);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-sm text-[#eceef4] cursor-pointer"
          >
            <Clock className="w-4 h-4 text-[#38a8ff]" />
            <span>{inWatchLater ? 'Xóa khỏi Xem sau' : 'Lưu vào Xem sau'}</span>
          </button>

          <button
            onClick={() => {
              const target = menuVideo;
              setMenuVideo(null);
              setSaveModalVideo(target);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-sm text-[#eceef4] cursor-pointer"
          >
            <ListPlus className="w-4 h-4 text-[#38a8ff]" />
            <span>Lưu vào Playlist...</span>
          </button>

          <button
            onClick={() => {
              toggleLike(menuVideo);
              setMenuVideo(null);
            }}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-sm text-[#eceef4] cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${liked ? 'text-[#ff5c62] fill-[#ff5c62]' : 'text-[#c7cbd6]'}`} />
            <span>{liked ? 'Bỏ thích video' : 'Thêm vào Video đã thích'}</span>
          </button>

          {menuVideo.channelId && (
            <button
              onClick={() => {
                openChannel(menuVideo.channelId, menuVideo.channelName, menuVideo.channelAvatar);
                setMenuVideo(null);
              }}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-sm text-[#eceef4] cursor-pointer"
            >
              <UserCircle2 className="w-4 h-4 text-[#c7cbd6]" />
              <span>Xem kênh {menuVideo.channelName}</span>
            </button>
          )}

          <button
            onClick={handleShare}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-sm text-[#eceef4] cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#c7cbd6]" />
            <span>Sao chép liên kết chia sẻ</span>
          </button>

          <a
            href={`https://www.youtube.com/watch?v=${menuVideo.id}`}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setMenuVideo(null)}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-white/[0.07] text-sm text-[#eceef4]"
          >
            <ExternalLink className="w-4 h-4 text-[#c7cbd6]" />
            <span>Mở trên YouTube</span>
          </a>

          {inHistory && (
            <button
              onClick={() => {
                removeFromHistory(menuVideo.id);
                setMenuVideo(null);
              }}
              className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl hover:bg-[#ee272b]/15 text-sm text-[#ff6b70] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Xóa khỏi Video đã xem</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export const SaveToPlaylistModal: React.FC = () => {
  const {
    saveModalVideo,
    setSaveModalVideo,
    watchLater,
    toggleWatchLater,
    customPlaylists,
    toggleVideoInPlaylist,
    createPlaylist,
    googleUser,
    googlePlaylists,
    isGoogleTokenValid,
    addVideoToGooglePlaylist,
    createGoogleYouTubePlaylist,
  } = useApp();

  const [newName, setNewName] = useState('');
  const [creating, setCreating] = useState(false);
  const [savingYtId, setSavingYtId] = useState<string | null>(null);
  const [addedYtIds, setAddedYtIds] = useState<string[]>([]);

  useEffect(() => {
    setAddedYtIds([]);
    setSavingYtId(null);
    setCreating(false);
  }, [saveModalVideo?.id]);

  if (!saveModalVideo) return null;

  const inWatchLater = watchLater.some((v) => v.id === saveModalVideo.id);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    if (isGoogleTokenValid || googleUser) {
      await createGoogleYouTubePlaylist(newName, '', 'private', saveModalVideo);
    } else {
      createPlaylist(newName, '', saveModalVideo);
    }
    setNewName('');
    setCreating(false);
  };

  return (
    <div
      onClick={() => setSaveModalVideo(null)}
      className="fixed inset-0 z-[65] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#151722] border border-white/[0.1] overflow-hidden shadow-2xl"
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.07]">
          <h3 className="text-base font-bold text-white">Lưu video vào...</h3>
          <button
            onClick={() => setSaveModalVideo(null)}
            className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9ba0ae] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-1.5 max-h-72 overflow-y-auto">
          <button
            onClick={() => toggleWatchLater(saveModalVideo)}
            className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/[0.06] cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm text-white">
              <Clock className="w-4 h-4 text-[#38a8ff]" />
              Xem sau
            </span>
            <span
              className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                inWatchLater
                  ? 'bg-[#1d9bf0] border-[#1d9bf0] text-white'
                  : 'border-white/25'
              }`}
            >
              {inWatchLater && <Check className="w-3.5 h-3.5" />}
            </span>
          </button>

          {(isGoogleTokenValid || googleUser) && googlePlaylists.length > 0 && (
            <div className="pt-2 pb-1 space-y-1 border-t border-white/[0.06]">
              <p className="px-3 text-[11px] font-semibold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                <Cloud className="w-3.5 h-3.5" />
                Playlist tài khoản YouTube
              </p>
              {googlePlaylists.map((pl) => {
                const justAdded = addedYtIds.includes(pl.id);
                return (
                  <button
                    key={pl.id}
                    disabled={savingYtId === pl.id}
                    onClick={async () => {
                      setSavingYtId(pl.id);
                      const ok = await addVideoToGooglePlaylist(pl.id, saveModalVideo);
                      if (ok) {
                        setAddedYtIds((prev) => (prev.includes(pl.id) ? prev : [...prev, pl.id]));
                      }
                      setSavingYtId(null);
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/[0.06] cursor-pointer disabled:opacity-50"
                  >
                    <div className="text-left min-w-0 pr-3">
                      <p className="text-sm font-medium text-white truncate">{pl.title}</p>
                      <p className="text-xs text-[#8e929f]">{pl.videoCountText}</p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 flex items-center gap-1 ${
                        justAdded ? 'text-emerald-400' : 'text-[#38a8ff]'
                      }`}
                    >
                      {savingYtId === pl.id ? (
                        'Đang lưu...'
                      ) : justAdded ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Đã thêm</span>
                        </>
                      ) : (
                        '+ Thêm'
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {customPlaylists.map((pl) => {
            const checked = pl.videos.some((v) => v.id === saveModalVideo.id);
            return (
              <button
                key={pl.id}
                onClick={() => toggleVideoInPlaylist(pl.id, saveModalVideo)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/[0.06] cursor-pointer"
              >
                <div className="text-left min-w-0 pr-3">
                  <p className="text-sm font-medium text-white truncate">{pl.name}</p>
                  <p className="text-xs text-[#8e929f]">{pl.videos.length} video</p>
                </div>
                <span
                  className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 ${
                    checked
                      ? 'bg-[#1d9bf0] border-[#1d9bf0] text-white'
                      : 'border-white/25'
                  }`}
                >
                  {checked && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            );
          })}
        </div>

        <div className="p-3 border-t border-white/[0.07]">
          {creating ? (
            <form onSubmit={handleCreate} className="flex gap-2">
              <input
                type="text"
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Tên playlist mới..."
                className="flex-1 h-9 px-3 rounded-xl bg-white/[0.07] border border-white/15 text-sm text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
              />
              <button
                type="submit"
                className="px-3.5 h-9 rounded-xl pill-active-blue text-xs font-semibold text-white cursor-pointer"
              >
                Tạo
              </button>
            </form>
          ) : (
            <button
              onClick={() => setCreating(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.12] text-sm font-semibold text-[#38a8ff] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tạo playlist mới</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
