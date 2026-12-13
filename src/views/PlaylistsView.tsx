import React, { useState } from 'react';
import {
  Clock,
  FolderPlus,
  Heart,
  ListMusic,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { PlaylistCard } from '../components/VideoCard';
import { useApp } from '../store/AppContext';
import type { PlaylistItem } from '../types';

interface PlaylistsViewProps {
  featuredPlaylists: PlaylistItem[];
}

export const PlaylistsView: React.FC<PlaylistsViewProps> = ({ featuredPlaylists }) => {
  const {
    watchLater,
    likedVideos,
    customPlaylists,
    savedPlaylists,
    createPlaylist,
    deletePlaylist,
    openPlaylist,
    playVideo,
    setSubRoute,
  } = useApp();

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createPlaylist(name, desc);
    setName('');
    setDesc('');
    setShowCreate(false);
  };

  return (
    <div className="space-y-7 pb-8 pt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <FolderPlus className="w-5 h-5 text-[#1d9bf0]" />
          <h1 className="text-xl font-bold text-white">Playlist của bạn</h1>
        </div>
        <button
          onClick={() => setShowCreate((s) => !s)}
          className="flex items-center gap-1.5 px-3.5 py-2 rounded-full pill-active-blue text-xs font-semibold text-white cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tạo mới</span>
        </button>
      </div>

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
              className="px-4 py-2 rounded-xl pill-active-blue text-xs font-semibold text-white cursor-pointer"
            >
              Tạo Playlist
            </button>
          </div>
        </form>
      )}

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

      {/* User's Custom Playlists */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-white">
          Danh sách phát tự tạo ({customPlaylists.length})
        </h2>

        {customPlaylists.length === 0 ? (
          <p className="text-sm text-[#8e929f] py-6">
            Bạn chưa tạo playlist nào. Nhấn "Tạo mới" để tạo danh sách phát riêng.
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
    </div>
  );
};
