import React, { useState } from 'react';
import {
  Clock,
  Cloud,
  FolderPlus,
  Globe,
  Heart,
  Link2,
  ListMusic,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api } from '../api';
import { PlaylistCard } from '../components/VideoCard';
import { useApp } from '../store/AppContext';
import type { PlaylistItem } from '../types';
import { extractYouTubePlaylistId } from '../utils/googleAuth';

interface PlaylistsViewProps {
  featuredPlaylists: PlaylistItem[];
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({ featuredPlaylists }) => {
  const {
    watchLater,
    likedVideos,
    customPlaylists,
    savedPlaylists,
    linkedChannel,
    linkedChannelPlaylists,
    linkingChannel,
    refreshLinkedChannel,
    cloudAccount,
    googleUser,
    isGoogleTokenValid,
    googlePlaylists,
    syncingGoogle,
    signInWithGoogle,
    syncYouTubeAccount,
    createPlaylist,
    createGoogleYouTubePlaylist,
    deletePlaylist,
    deleteGoogleYouTubePlaylist,
    toggleSavePlaylist,
    openPlaylist,
    playVideo,
    setSubRoute,
    setActiveTab,
    settings,
    showToast,
  } = useApp();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [createOnYouTube, setCreateOnYouTube] = useState(true);
  const [privacy, setPrivacy] = useState<'private' | 'unlisted' | 'public'>('private');
  const [creatingRemote, setCreatingRemote] = useState(false);
  const [confirmDeletePl, setConfirmDeletePl] = useState<PlaylistItem | null>(null);
  const [deletingRemote, setDeletingRemote] = useState(false);

  const [showImport, setShowImport] = useState(false);
  const [importUrl, setImportUrl] = useState('');
  const [importing, setImporting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    if ((isGoogleTokenValid || googleUser) && createOnYouTube) {
      setCreatingRemote(true);
      try {
        await createGoogleYouTubePlaylist(name, desc, privacy);
      } finally {
        setCreatingRemote(false);
      }
    } else {
      createPlaylist(name, desc);
    }
    setName('');
    setDesc('');
    setShowCreate(false);
  };

  const handleImportByUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = extractYouTubePlaylistId(importUrl);
    if (!pid) {
      showToast('Link hoặc ID Playlist YouTube không hợp lệ');
      return;
    }
    setImporting(true);
    try {
      const detail = await api.getPlaylist(pid, settings.region);
      toggleSavePlaylist({
        id: pid,
        title: detail.title,
        thumbnail: detail.thumbnail || detail.videos[0]?.thumbnail || '',
        videoCountText: `${detail.videos.length} video`,
        channelName: detail.channelName,
        channelId: '',
      });
      setImportUrl('');
      setShowImport(false);
    } catch {
      showToast('Không tải được playlist công khai này (nếu là playlist riêng tư, hãy đăng nhập Google)');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-7 pb-8 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FolderPlus className="w-5 h-5 text-[#1d9bf0]" />
          <h1 className="text-xl font-bold text-white">Playlist của bạn</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              setShowImport((s) => !s);
              setShowCreate(false);
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-full pill-glass text-xs font-semibold text-white cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5 text-[#38a8ff]" />
            <span>Nhập link</span>
          </button>
          <button
            onClick={() => {
              setShowCreate((s) => !s);
              setShowImport(false);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full pill-active-blue text-xs font-semibold text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo mới</span>
          </button>
        </div>
      </div>

      {/* Inline Import Public Playlist by URL */}
      {showImport && (
        <form
          onSubmit={handleImportByUrl}
          className="p-4 rounded-2xl bg-[#151722] border border-[#1d9bf0]/35 space-y-3"
        >
          <h3 className="text-sm font-bold text-white">Nhập Playlist từ đường dẫn YouTube</h3>
          <input
            type="text"
            autoFocus
            required
            value={importUrl}
            onChange={(e) => setImportUrl(e.target.value)}
            placeholder="Dán link youtube.com/playlist?list=PL... hoặc ID playlist"
            className="w-full h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="px-4 py-2 rounded-xl bg-white/[0.07] text-xs font-semibold text-[#c7cbd6] hover:text-white cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={importing}
              className="px-4 py-2 rounded-xl pill-active-blue text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {importing ? 'Đang tải...' : 'Lưu vào thư viện'}
            </button>
          </div>
        </form>
      )}

      {/* Inline Create Playlist Form */}
      {showCreate && (
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-2xl bg-[#151722] border border-[#1d9bf0]/35 space-y-3"
        >
          <h3 className="text-sm font-bold text-white">Tạo danh sách phát mới</h3>
          <input
            type="text"
            autoFocus
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Tên playlist (VD: Nhạc tập trung ban đêm)"
            className="w-full h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
          />
          <input
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Mô tả ngắn (không bắt buộc)"
            className="w-full h-10 px-3.5 rounded-xl bg-white/[0.06] border border-white/10 text-sm text-white placeholder-[#7c8190] focus:outline-none focus:border-[#1d9bf0]"
          />

          {(isGoogleTokenValid || googleUser) && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-xs text-[#d4d8e4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={createOnYouTube}
                  onChange={(e) => setCreateOnYouTube(e.target.checked)}
                  className="accent-[#1d9bf0] w-4 h-4"
                />
                <span>Đồng bộ tạo trực tiếp trên tài khoản YouTube</span>
              </label>
              {createOnYouTube && (
                <select
                  value={privacy}
                  onChange={(e) => setPrivacy(e.target.value as 'private' | 'unlisted' | 'public')}
                  className="h-8 px-2.5 rounded-lg bg-white/[0.08] border border-white/15 text-xs text-white focus:outline-none"
                >
                  <option value="private" className="bg-[#151722]">Riêng tư</option>
                  <option value="unlisted" className="bg-[#151722]">Không công khai</option>
                  <option value="public" className="bg-[#151722]">Công khai</option>
                </select>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="px-4 py-2 rounded-xl bg-white/[0.07] text-xs font-semibold text-[#c7cbd6] hover:text-white cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={creatingRemote}
              className="px-4 py-2 rounded-xl pill-active-blue text-xs font-semibold text-white disabled:opacity-60 cursor-pointer"
            >
              {creatingRemote ? 'Đang tạo...' : 'Tạo Playlist'}
            </button>
          </div>
        </form>
      )}

      {/* Linked YouTube Channel Playlists (Zero Google Cloud Console!) */}
      {linkedChannel && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud className="w-4 h-4 text-[#ff4d52] shrink-0" />
              <h2 className="text-base font-bold text-white truncate">
                Playlist kênh {linkedChannel.name} ({linkedChannelPlaylists.length})
              </h2>
            </div>
            <button
              disabled={linkingChannel}
              onClick={refreshLinkedChannel}
              className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full pill-glass text-xs font-semibold text-[#38a8ff] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${linkingChannel ? 'animate-spin' : ''}`} />
              <span>Làm mới</span>
            </button>
          </div>

          {linkedChannelPlaylists.length === 0 ? (
            <p className="text-sm text-[#8e929f] py-2">
              Kênh này chưa có playlist công khai nào (bạn có thể chuyển playlist trên YouTube sang Công khai hoặc dùng nút "Nhập link").
            </p>
          ) : (
            <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
              {linkedChannelPlaylists.map((pl) => (
                <PlaylistCard key={pl.id} playlist={pl} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Google YouTube Account Synced Playlists Banner / Section */}
      {googleUser ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud className="w-4 h-4 text-emerald-400 shrink-0" />
              <h2 className="text-base font-bold text-white truncate">
                Playlist YouTube của {googleUser.name} ({googlePlaylists.length})
              </h2>
            </div>
            <button
              disabled={syncingGoogle}
              onClick={() => syncYouTubeAccount()}
              className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-full pill-glass text-xs font-semibold text-[#38a8ff] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncingGoogle ? 'animate-spin' : ''}`} />
              <span>Đồng bộ</span>
            </button>
          </div>

          {googlePlaylists.length === 0 ? (
            <p className="text-sm text-[#8e929f] py-3">
              Tài khoản YouTube này chưa có playlist nào. Nhấn "Tạo mới" để tạo playlist đồng bộ lên YouTube!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {googlePlaylists.map((pl) => (
                <div
                  key={pl.id}
                  onClick={() => openPlaylist(pl.id, false, pl.title)}
                  className="group rounded-2xl overflow-hidden bg-white/[0.04] border border-white/[0.08] hover:border-[#1d9bf0]/50 transition cursor-pointer"
                >
                  <div className="relative aspect-video bg-[#171923] overflow-hidden">
                    {pl.thumbnail ? (
                      <img
                        src={pl.thumbnail}
                        alt={pl.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1d9bf0]/20 to-[#14161e]">
                        <ListMusic className="w-10 h-10 text-white/40" />
                      </div>
                    )}
                    <div className="absolute top-2 left-2 flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/75 backdrop-blur-md text-[10.5px] font-semibold text-white border border-white/10">
                      {pl.privacyStatus === 'private' ? (
                        <>
                          <Lock className="w-3 h-3 text-amber-400" />
                          <span>Riêng tư</span>
                        </>
                      ) : pl.privacyStatus === 'unlisted' ? (
                        <>
                          <Link2 className="w-3 h-3 text-[#38a8ff]" />
                          <span>Không công khai</span>
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3 text-emerald-400" />
                          <span>Công khai</span>
                        </>
                      )}
                    </div>
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-xs font-semibold text-white">
                      {pl.videoCountText}
                    </div>
                  </div>
                  <div className="p-3.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white line-clamp-1">{pl.title}</h3>
                      <p className="text-xs text-[#8e929f] mt-0.5 truncate">Đồng bộ từ YouTube</p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeletePl(pl);
                      }}
                      className="shrink-0 p-1.5 rounded-lg text-[#7c8190] hover:text-[#ff6b70] hover:bg-[#ee272b]/15 cursor-pointer transition"
                      title="Xóa playlist YouTube"
                      aria-label={`Xóa playlist ${pl.title}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : !linkedChannel && !cloudAccount ? (
        <button
          onClick={() => signInWithGoogle()}
          className="w-full flex items-center justify-between gap-3 p-4 rounded-2xl bg-gradient-to-r from-[#1d9bf0]/15 via-[#171c2d] to-[#ee272b]/15 border border-[#1d9bf0]/30 text-left hover:border-[#1d9bf0]/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-full bg-white flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5 text-[#1d9bf0]" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-white">Đăng nhập Google YouTube 1 chạm</p>
              <p className="text-xs text-[#9ba0ae] mt-0.5">
                Đồng bộ toàn bộ Playlist YouTube (kể cả Riêng tư), Video đã thích & Kênh đăng ký
              </p>
            </div>
          </div>
          <span className="shrink-0 px-3.5 py-1.5 rounded-full bg-white text-[#11131b] text-xs font-bold">
            Đăng nhập
          </span>
        </button>
      ) : null}

      {/* System Smart Playlists: Watch Later & Liked */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div
          onClick={() => setSubRoute({ type: 'seeAll', section: 'watchLater' })}
          className="flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-br from-[#1d9bf0]/20 to-[#141724] border border-[#1d9bf0]/25 hover:border-[#1d9bf0]/50 transition cursor-pointer group"
        >
          <div className="w-14 h-14 rounded-xl bg-[#1d9bf0]/20 flex items-center justify-center text-[#38a8ff] shrink-0">
            <Clock className="w-7 h-7" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-[15px] font-bold text-white">Xem sau</h3>
            <p className="text-xs text-[#9ba0ae] mt-0.5">{watchLater.length} video đã lưu</p>
          </div>
          {watchLater.length > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                playVideo(watchLater[0], watchLater, 0);
              }}
              className="w-10 h-10 rounded-full pill-active-blue flex items-center justify-center text-white opacity-90 group-hover:opacity-100 cursor-pointer"
              title="Phát tất cả"
            >
              <Play className="w-4 h-4 fill-white ml-0.5" />
            </button>
          )}
        </div>

        <div
          onClick={() => setSubRoute({ type: 'seeAll', section: 'liked' })}
          className="flex items-center gap-4 p-4 rounded-2xl bg-gradient-to-br from-[#ee272b]/20 to-[#141724] border border-[#ee272b]/25 hover:border-[#ee272b]/50 transition cursor-pointer group"
        >
          <div className="w-14 h-14 rounded-xl bg-[#ee272b]/20 flex items-center justify-center text-[#ff5c62] shrink-0">
            <Heart className="w-7 h-7 fill-[#ff5c62]/40" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-[15px] font-bold text-white">Video đã thích</h3>
            <p className="text-xs text-[#9ba0ae] mt-0.5">{likedVideos.length} video yêu thích</p>
          </div>
          {likedVideos.length > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                playVideo(likedVideos[0], likedVideos, 0);
              }}
              className="w-10 h-10 rounded-full bg-[#ee272b] flex items-center justify-center text-white opacity-90 group-hover:opacity-100 cursor-pointer"
              title="Phát tất cả"
            >
              <Play className="w-4 h-4 fill-white ml-0.5" />
            </button>
          )}
        </div>
      </div>

      {/* User's Local Custom Playlists */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-white">
          Danh sách phát trên thiết bị ({customPlaylists.length})
        </h2>

        {customPlaylists.length === 0 ? (
          <p className="text-sm text-[#8e929f] py-6">
            Bạn chưa tạo playlist cục bộ nào. Nhấn "Tạo mới" để tạo danh sách phát riêng.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {customPlaylists.map((pl) => {
              const cover = pl.videos[0]?.thumbnail;
              return (
                <div
                  key={pl.id}
                  onClick={() => openPlaylist(pl.id, true, pl.name)}
                  className="group rounded-2xl overflow-hidden bg-white/[0.04] border border-white/[0.08] hover:border-white/[0.16] transition cursor-pointer"
                >
                  <div className="relative aspect-video bg-[#171923] overflow-hidden">
                    {cover ? (
                      <img
                        src={cover}
                        alt={pl.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1d9bf0]/20 to-[#14161e]">
                        <ListMusic className="w-10 h-10 text-white/40" />
                      </div>
                    )}
                    <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-xs font-semibold text-white">
                      {pl.videos.length} video
                    </div>
                  </div>

                  <div className="p-3.5 flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white truncate">{pl.name}</h3>
                      <p className="text-xs text-[#8e929f] line-clamp-1 mt-0.5">
                        {pl.description || 'Playlist cá nhân'}
                      </p>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        deletePlaylist(pl.id);
                      }}
                      className="p-1.5 rounded-lg text-[#7c8190] hover:text-[#ff6b70] hover:bg-[#ee272b]/15 cursor-pointer"
                      title="Xóa playlist"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Saved YouTube Playlists */}
      {savedPlaylists.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-white">Playlist YouTube đã lưu</h2>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
            {savedPlaylists.map((pl) => (
              <PlaylistCard key={pl.id} playlist={pl} />
            ))}
          </div>
        </section>
      )}

      {/* Featured YouTube Playlists */}
      {featuredPlaylists.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-white">Danh sách phát nổi bật trên YouTube</h2>
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
            {featuredPlaylists.map((pl) => (
              <PlaylistCard key={pl.id} playlist={pl} />
            ))}
          </div>
        </section>
      )}

      {/* Confirm Delete Synced YouTube Playlist Modal */}
      {confirmDeletePl && (
        <div
          onClick={() => !deletingRemote && setConfirmDeletePl(null)}
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#151722] border border-white/[0.1] p-5 space-y-4 shadow-2xl pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">Xóa playlist khỏi YouTube?</h3>
              <p className="text-xs text-[#9ba0ae] leading-relaxed">
                Playlist <span className="font-semibold text-white">“{confirmDeletePl.title}”</span> sẽ bị xóa khỏi tài khoản YouTube của bạn và danh sách đồng bộ.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                disabled={deletingRemote}
                onClick={() => setConfirmDeletePl(null)}
                className="px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                disabled={deletingRemote}
                onClick={async () => {
                  setDeletingRemote(true);
                  const ok = await deleteGoogleYouTubePlaylist(confirmDeletePl.id);
                  setDeletingRemote(false);
                  if (ok) setConfirmDeletePl(null);
                }}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#ee272b] hover:bg-[#ff3b3f] text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingRemote ? 'Đang xóa...' : 'Xóa playlist'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
