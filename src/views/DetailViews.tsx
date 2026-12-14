import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Bookmark,
  BookmarkCheck,
  Check,
  ListMusic,
  Play,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Trash2,
  X,
} from 'lucide-react';
import { api, extractYouTubeVideoId } from '../api';
import {
  ChannelAvatar,
  CompactVideoRow,
  FeaturedVideoCard,
  PlaylistCard,
} from '../components/VideoCard';
import { useApp } from '../store/AppContext';
import type { ChannelDetail, PlaylistDetail, PlaylistItem, VideoItem } from '../types';
import { fetchYouTubePlaylistVideosAuthed } from '../utils/googleAuth';

export const PlaylistDetailView: React.FC<{
  playlistId: string;
  isCustom?: boolean;
  initialTitle?: string;
}> = ({ playlistId, isCustom, initialTitle }) => {
  const {
    setSubRoute,
    customPlaylists,
    googlePlaylists,
    googleAccessToken,
    isGoogleTokenValid,
    ensureValidGoogleToken,
    updateGooglePlaylistCount,
    addVideoToGooglePlaylist,
    removeVideoFromGooglePlaylist,
    deleteGoogleYouTubePlaylist,
    deletePlaylist,
    toggleVideoInPlaylist,
    history,
    likedVideos,
    watchLater,
    playVideo,
    setShuffle,
    isSavedPlaylist,
    toggleSavePlaylist,
    settings,
    showToast,
  } = useApp();

  const [ytDetail, setYtDetail] = useState<PlaylistDetail | null>(null);
  const [unavailableCount, setUnavailableCount] = useState(0);
  const [loading, setLoading] = useState(!isCustom);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [songQuery, setSongQuery] = useState('');
  const [searchingSongs, setSearchingSongs] = useState(false);
  const [songResults, setSongResults] = useState<VideoItem[]>([]);
  const [addSourceTab, setAddSourceTab] = useState<'search' | 'history' | 'liked' | 'watchLater'>('history');
  const [addingVideoId, setAddingVideoId] = useState<string | null>(null);
  const [removingVideoId, setRemovingVideoId] = useState<string | null>(null);
  const [confirmDeletePlaylist, setConfirmDeletePlaylist] = useState(false);
  const [deletingPlaylist, setDeletingPlaylist] = useState(false);

  const customPl = isCustom ? customPlaylists.find((p) => p.id === playlistId) : null;
  const isAccountPlaylist = !isCustom && googlePlaylists.some((p) => p.id === playlistId);

  useEffect(() => {
    if (isCustom) return;
    let cancelled = false;
    setLoading(true);

    const loadPlaylist = async () => {
      const cacheKey = `ytube_pl_cache_${playlistId}`;
      const readCachedDetail = (): PlaylistDetail | null => {
        try {
          const raw = localStorage.getItem(cacheKey);
          return raw ? (JSON.parse(raw) as PlaylistDetail) : null;
        } catch {
          return null;
        }
      };
      const writeCachedDetail = (detail: PlaylistDetail) => {
        try {
          localStorage.setItem(cacheKey, JSON.stringify(detail));
        } catch {
          // ignore storage quota
        }
      };

      // If signed in with Google & this is a user account playlist (may be private/unlisted),
      // resolve live token via bridge/silent refresh if needed, then fetch via YouTube Data API v3!
      let token = isGoogleTokenValid && googleAccessToken ? googleAccessToken : null;
      if (!token && isAccountPlaylist) {
        token = await ensureValidGoogleToken();
      }

      if (token && isAccountPlaylist) {
        try {
          const authed = await fetchYouTubePlaylistVideosAuthed(token, playlistId);
          if (!cancelled) {
            setUnavailableCount(authed.unavailableCount || 0);
            updateGooglePlaylistCount(playlistId, authed.videos.length);
            const detailObj: PlaylistDetail = {
              id: playlistId,
              title: authed.title,
              channelName: authed.channelName,
              thumbnail: authed.videos[0]?.thumbnail || '',
              videoCountText: `${authed.videos.length} video`,
              channelId: '',
              videos: authed.videos,
            };
            writeCachedDetail(detailObj);
            setYtDetail(detailObj);
            return;
          }
        } catch {
          // fall back to public endpoint or cached detail below
        }
      }

      try {
        const res = await api.getPlaylist(playlistId, settings.region);
        if (!cancelled) {
          if (res.videos.length === 0) {
            const retryToken = token || (await ensureValidGoogleToken());
            if (retryToken) {
              const authed = await fetchYouTubePlaylistVideosAuthed(retryToken, playlistId).catch(() => null);
              if (!cancelled && authed && authed.videos.length > 0) {
                const detailObj: PlaylistDetail = {
                  id: playlistId,
                  title: authed.title,
                  channelName: authed.channelName,
                  thumbnail: authed.videos[0]?.thumbnail || '',
                  videoCountText: `${authed.videos.length} video`,
                  channelId: '',
                  videos: authed.videos,
                };
                writeCachedDetail(detailObj);
                setYtDetail(detailObj);
                return;
              }
            }
            const cached = readCachedDetail();
            if (cached && cached.videos.length > 0) {
              setYtDetail(cached);
              return;
            }
          } else {
            writeCachedDetail(res);
          }
          setYtDetail(res);
        }
      } catch {
        if (!cancelled) {
          const cached = readCachedDetail();
          setYtDetail(cached);
        }
      }
    };

    loadPlaylist().finally(() => {
      if (!cancelled) setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [playlistId, isCustom, isAccountPlaylist, isGoogleTokenValid, googleAccessToken, settings.region]);

  const title = isCustom ? customPl?.name || initialTitle || 'Playlist' : ytDetail?.title || initialTitle || 'Danh sách phát';
  const subtitle = isCustom
    ? customPl?.description || 'Playlist cá nhân'
    : ytDetail?.channelName || 'YouTube Playlist';
  const videos: VideoItem[] = isCustom ? customPl?.videos || [] : ytDetail?.videos || [];
  const cover = videos[0]?.thumbnail || ytDetail?.thumbnail || '';
  const saved = !isCustom && isSavedPlaylist(playlistId);
  const canAddSongs = Boolean(isCustom || isAccountPlaylist);

  const handlePlayAll = (doShuffle = false) => {
    if (videos.length === 0) return;
    setShuffle(doShuffle);
    const startIdx = doShuffle ? Math.floor(Math.random() * videos.length) : 0;
    playVideo(videos[startIdx], videos, startIdx);
  };

  const handleSearchSongs = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = songQuery.trim();
    if (!q) return;
    setAddSourceTab('search');
    setSearchingSongs(true);
    try {
      const directId = extractYouTubeVideoId(q);
      if (directId) {
        const vid = await api.getVideo(directId, settings.region);
        setSongResults([vid]);
      } else {
        const res = await api.search(q, 'video', settings.region);
        setSongResults(res.videos);
      }
    } catch {
      showToast('Không tìm thấy bài hát / video phù hợp');
    } finally {
      setSearchingSongs(false);
    }
  };

  const handleAddSongToThisPlaylist = async (song: VideoItem) => {
    if (videos.some((item) => item.id === song.id)) {
      showToast('Bài hát này đã có trong Playlist');
      return;
    }
    if (isCustom) {
      toggleVideoInPlaylist(playlistId, song);
      return;
    }
    if (isAccountPlaylist) {
      setAddingVideoId(song.id);
      const ok = await addVideoToGooglePlaylist(playlistId, song);
      setAddingVideoId(null);
      if (ok) {
        setYtDetail((prev) => {
          const prevVideos = prev?.videos || [];
          if (prevVideos.some((x) => x.id === song.id)) return prev;
          const nextVideos = [song, ...prevVideos];
          updateGooglePlaylistCount(playlistId, nextVideos.length);
          const nextDetail: PlaylistDetail = {
            id: playlistId,
            title: prev?.title || title,
            channelName: prev?.channelName || subtitle,
            thumbnail: prev?.thumbnail || song.thumbnail,
            videoCountText: `${nextVideos.length} video`,
            channelId: '',
            videos: nextVideos,
          };
          try {
            localStorage.setItem(`ytube_pl_cache_${playlistId}`, JSON.stringify(nextDetail));
          } catch {
            // ignore
          }
          return nextDetail;
        });
      }
    }
  };

  const handleRemoveVideoFromPlaylist = async (video: VideoItem) => {
    if (isCustom) {
      toggleVideoInPlaylist(playlistId, video);
      return;
    }
    if (isAccountPlaylist) {
      setRemovingVideoId(video.id);
      const ok = await removeVideoFromGooglePlaylist(playlistId, video);
      setRemovingVideoId(null);
      if (ok) {
        setYtDetail((prev) => {
          const prevVideos = prev?.videos || [];
          const nextVideos = prevVideos.filter((x) => x.id !== video.id);
          updateGooglePlaylistCount(playlistId, nextVideos.length);
          const nextDetail: PlaylistDetail = {
            id: playlistId,
            title: prev?.title || title,
            channelName: prev?.channelName || subtitle,
            thumbnail: nextVideos[0]?.thumbnail || '',
            videoCountText: `${nextVideos.length} video`,
            channelId: '',
            videos: nextVideos,
          };
          try {
            localStorage.setItem(`ytube_pl_cache_${playlistId}`, JSON.stringify(nextDetail));
          } catch {
            // ignore
          }
          return nextDetail;
        });
      }
    }
  };

  const handleDeleteCurrentPlaylist = async () => {
    if (isCustom) {
      deletePlaylist(playlistId);
      setConfirmDeletePlaylist(false);
      setSubRoute(null);
      return;
    }
    if (isAccountPlaylist) {
      setDeletingPlaylist(true);
      const ok = await deleteGoogleYouTubePlaylist(playlistId);
      setDeletingPlaylist(false);
      if (ok) {
        setConfirmDeletePlaylist(false);
        setSubRoute(null);
      }
    }
  };

  return (
    <div className="space-y-6 pb-8 pt-2">
      <button
        onClick={() => setSubRoute(null)}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#9ba0ae] hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại</span>
      </button>

      {/* Hero Header Card */}
      <div className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#1b2236] via-[#131622] to-[#0f1119] border border-white/[0.08] p-5 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
        <div className="w-full sm:w-56 aspect-video rounded-2xl overflow-hidden bg-[#181b26] shrink-0 ring-1 ring-white/10">
          {cover ? (
            <img src={cover} alt={title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <ListMusic className="w-10 h-10 text-white/40" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2.5">
          <span className="inline-block text-[11px] font-semibold uppercase tracking-wider text-[#38a8ff]">
            {isCustom ? 'Playlist cá nhân' : 'Danh sách phát YouTube'}
          </span>
          <h1 className="text-xl sm:text-2xl font-bold text-white leading-tight">{title}</h1>
          <p className="text-sm text-[#9ba0ae]">
            {subtitle} • {videos.length} video
            {unavailableCount > 0 ? ` (${unavailableCount} video đã bị xóa/ẩn trên YouTube)` : ''}
          </p>

          <div className="flex flex-wrap items-center gap-2.5 pt-2">
            <button
              disabled={videos.length === 0}
              onClick={() => handlePlayAll(false)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full pill-active-blue text-sm font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-white" />
              <span>Phát tất cả</span>
            </button>

            <button
              disabled={videos.length === 0}
              onClick={() => handlePlayAll(true)}
              className="flex items-center gap-2 px-4 py-2.5 rounded-full pill-glass text-sm font-semibold text-white disabled:opacity-40 cursor-pointer"
            >
              <Shuffle className="w-4 h-4 text-[#38a8ff]" />
              <span>Trộn bài</span>
            </button>

            {canAddSongs && (
              <button
                onClick={() => {
                  setAddSourceTab(songResults.length > 0 ? 'search' : 'history');
                  setAddModalOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.11] hover:bg-white/[0.18] border border-white/15 text-sm font-semibold text-white cursor-pointer active:scale-95 transition"
              >
                <Plus className="w-4 h-4 text-[#38a8ff]" />
                <span>Thêm bài hát</span>
              </button>
            )}

            {!isCustom && ytDetail && (
              <button
                onClick={() =>
                  toggleSavePlaylist({
                    id: playlistId,
                    title,
                    thumbnail: cover,
                    videoCountText: `${videos.length} video`,
                    channelName: subtitle,
                    channelId: '',
                  })
                }
                className="flex items-center gap-2 px-4 py-2.5 rounded-full pill-glass text-sm font-semibold text-white cursor-pointer"
              >
                {saved ? (
                  <>
                    <BookmarkCheck className="w-4 h-4 text-[#38a8ff]" />
                    <span>Đã lưu</span>
                  </>
                ) : (
                  <>
                    <Bookmark className="w-4 h-4" />
                    <span>Lưu thư viện</span>
                  </>
                )}
              </button>
            )}

            {(isCustom || isAccountPlaylist) && (
              <button
                onClick={() => setConfirmDeletePlaylist(true)}
                className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#ee272b]/15 hover:bg-[#ee272b]/25 border border-[#ee272b]/30 text-sm font-semibold text-[#ff7c80] cursor-pointer active:scale-95 transition"
              >
                <Trash2 className="w-4 h-4" />
                <span>Xóa playlist</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tracklist */}
      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-3 p-2">
              <div className="w-40 aspect-video rounded-lg skeleton shrink-0" />
              <div className="flex-1 space-y-2 py-1">
                <div className="h-4 w-3/4 rounded skeleton" />
                <div className="h-3 w-1/3 rounded skeleton" />
              </div>
            </div>
          ))}
        </div>
      ) : videos.length === 0 ? (
        <div className="text-center py-10 space-y-3">
          <p className="text-sm text-[#8e929f]">
            Playlist này chưa có video nào.
          </p>
          {canAddSongs && (
            <button
              onClick={() => setAddModalOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full pill-active-blue text-sm font-semibold text-white cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm bài hát vào Playlist</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-1">
          {videos.map((v, idx) => (
            <div key={`${v.id}_${idx}`} className="flex items-center gap-2">
              <span className="w-6 text-center text-xs font-medium text-[#6e7382] shrink-0">
                {idx + 1}
              </span>
              <div className="flex-1 min-w-0">
                <CompactVideoRow
                  video={v}
                  queue={videos}
                  index={idx}
                />
              </div>
              {(isCustom || isAccountPlaylist) && (
                <button
                  disabled={removingVideoId === v.id}
                  onClick={() => handleRemoveVideoFromPlaylist(v)}
                  className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-[#7c8190] hover:text-[#ff6b70] hover:bg-[#ee272b]/15 disabled:opacity-50 cursor-pointer transition"
                  title="Xóa khỏi playlist"
                  aria-label="Xóa video khỏi playlist"
                >
                  {removingVideoId === v.id ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#ff7c80]" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      {/* Add Songs to Playlist Modal */}
      {addModalOpen && (
        <div
          onClick={() => setAddModalOpen(false)}
          className="fixed inset-0 z-[65] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg max-h-[85vh] rounded-t-3xl sm:rounded-2xl bg-[#131622] border border-white/[0.1] flex flex-col overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.07]">
              <div className="min-w-0 pr-3">
                <h3 className="text-base font-bold text-white truncate">Thêm bài hát vào Playlist</h3>
                <p className="text-xs text-[#8e929f] truncate">{title}</p>
              </div>
              <button
                onClick={() => setAddModalOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9ba0ae] cursor-pointer shrink-0"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search Input */}
            <form onSubmit={handleSearchSongs} className="px-4 pt-3 pb-2 flex gap-2">
              <div className="flex-1 flex items-center gap-2 h-10 px-3 rounded-xl bg-white/[0.07] border border-white/15 focus-within:border-[#1d9bf0]">
                <Search className="w-4 h-4 text-[#8e929f] shrink-0" />
                <input
                  type="text"
                  autoFocus
                  value={songQuery}
                  onChange={(e) => setSongQuery(e.target.value)}
                  placeholder="Tìm tên bài hát, ca sĩ hoặc dán link YouTube..."
                  className="flex-1 min-w-0 bg-transparent text-sm text-white placeholder-[#7c8190] focus:outline-none"
                />
                {songQuery && (
                  <button
                    type="button"
                    onClick={() => setSongQuery('')}
                    className="text-[#8e929f] hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={searchingSongs}
                className="px-4 h-10 rounded-xl pill-active-blue text-xs font-semibold text-white disabled:opacity-60 cursor-pointer shrink-0"
              >
                {searchingSongs ? 'Tìm...' : 'Tìm'}
              </button>
            </form>

            {/* Source Tabs */}
            <div className="flex items-center gap-1.5 px-4 pb-2.5 overflow-x-auto no-scrollbar">
              {[
                ...(songResults.length > 0 || addSourceTab === 'search'
                  ? [{ id: 'search' as const, label: `Tìm kiếm (${songResults.length})` }]
                  : []),
                { id: 'history' as const, label: `Đã xem (${history.length})` },
                { id: 'liked' as const, label: `Đã thích (${likedVideos.length})` },
                { id: 'watchLater' as const, label: `Xem sau (${watchLater.length})` },
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setAddSourceTab(t.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    addSourceTab === t.id ? 'pill-active-blue text-white' : 'pill-glass text-[#c7cbd6]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Songs List */}
            <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-1.5">
              {(() => {
                if (searchingSongs && addSourceTab === 'search') {
                  return Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex gap-3 p-2">
                      <div className="w-24 aspect-video rounded-lg skeleton shrink-0" />
                      <div className="flex-1 space-y-2 py-1">
                        <div className="h-3.5 w-3/4 rounded skeleton" />
                        <div className="h-3 w-1/2 rounded skeleton" />
                      </div>
                    </div>
                  ));
                }

                const list: VideoItem[] =
                  addSourceTab === 'search'
                    ? songResults
                    : addSourceTab === 'history'
                    ? history.map((h) => h.video)
                    : addSourceTab === 'liked'
                    ? likedVideos
                    : watchLater;

                if (list.length === 0) {
                  return (
                    <p className="text-sm text-[#8e929f] text-center py-8">
                      {addSourceTab === 'search'
                        ? 'Nhập tên bài hát hoặc dán link YouTube để tìm kiếm.'
                        : 'Danh sách này hiện đang trống.'}
                    </p>
                  );
                }

                return list.map((song) => {
                  const alreadyIn = videos.some((item) => item.id === song.id);
                  const isAdding = addingVideoId === song.id;
                  return (
                    <div
                      key={song.id}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-white/[0.05] transition"
                    >
                      <div className="relative w-24 aspect-video rounded-lg overflow-hidden bg-[#181b28] shrink-0">
                        <img
                          src={song.thumbnail}
                          alt={song.title}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                        {song.duration && (
                          <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-black/80 text-[10px] font-semibold text-white">
                            {song.duration}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-white line-clamp-2 leading-snug">
                          {song.title}
                        </p>
                        <p className="text-[11.5px] text-[#8e929f] truncate mt-0.5">
                          {song.channelName}
                        </p>
                      </div>
                      <button
                        disabled={alreadyIn || isAdding}
                        onClick={() => handleAddSongToThisPlaylist(song)}
                        className={`shrink-0 flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                          alreadyIn
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 cursor-default'
                            : 'pill-active-blue text-white active:scale-95 disabled:opacity-60'
                        }`}
                      >
                        {isAdding ? (
                          <span>Đang thêm...</span>
                        ) : alreadyIn ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã có</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            <span>Thêm</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                });
              })()}
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Playlist Modal */}
      {confirmDeletePlaylist && (
        <div
          onClick={() => !deletingPlaylist && setConfirmDeletePlaylist(false)}
          className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-[#151722] border border-white/[0.1] p-5 space-y-4 shadow-2xl pb-[calc(env(safe-area-inset-bottom,0px)+20px)]"
          >
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-white">
                {isAccountPlaylist ? 'Xóa playlist khỏi YouTube?' : 'Xóa playlist cá nhân?'}
              </h3>
              <p className="text-xs text-[#9ba0ae] leading-relaxed">
                {isAccountPlaylist ? (
                  <>
                    Playlist <span className="font-semibold text-white">“{title}”</span> sẽ bị xóa khỏi tài khoản YouTube của bạn và danh sách đồng bộ.
                  </>
                ) : (
                  <>
                    Playlist <span className="font-semibold text-white">“{title}”</span> sẽ bị xóa khỏi thư viện của bạn.
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                disabled={deletingPlaylist}
                onClick={() => setConfirmDeletePlaylist(false)}
                className="px-4 py-2 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                disabled={deletingPlaylist}
                onClick={handleDeleteCurrentPlaylist}
                className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#ee272b] hover:bg-[#ff3b3f] text-xs font-bold text-white cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{deletingPlaylist ? 'Đang xóa...' : 'Xóa playlist'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const ChannelDetailView: React.FC<{
  channelId: string;
  initialName?: string;
  initialAvatar?: string;
}> = ({ channelId, initialName, initialAvatar }) => {
  const { setSubRoute, isSubscribed, toggleSubscribe, settings } = useApp();
  const [detail, setDetail] = useState<ChannelDetail | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .getChannel(channelId, settings.region)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [channelId, settings.region]);

  const name = detail?.name || initialName || 'Kênh YouTube';
  const avatar = detail?.avatar || initialAvatar || '';
  const subscribed = isSubscribed(channelId);

  return (
    <div className="space-y-6 pb-8 pt-2">
      <button
        onClick={() => setSubRoute(null)}
        className="inline-flex items-center gap-2 text-sm font-medium text-[#9ba0ae] hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Quay lại</span>
      </button>

      {/* Channel Banner + Profile Header */}
      <div className="rounded-3xl overflow-hidden bg-[#13151f] border border-white/[0.08]">
        {detail?.banner && (
          <div className="h-32 sm:h-44 w-full overflow-hidden bg-[#1a1d28]">
            <img src={detail.banner} alt={name} className="w-full h-full object-cover" />
          </div>
        )}
        <div className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <ChannelAvatar src={avatar} name={name} size="lg" />
            <div className="min-w-0">
              <h1 className="text-xl font-bold text-white truncate">{name}</h1>
              <p className="text-xs text-[#8e929f] mt-0.5">
                {detail?.subscribersText || 'Kênh YouTube'}
              </p>
              {detail?.description && (
                <p className="text-xs text-[#9ba0ae] line-clamp-2 mt-1.5 max-w-xl">
                  {detail.description}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={() =>
              toggleSubscribe({
                id: channelId,
                name,
                avatar,
                subscribersText: detail?.subscribersText,
              })
            }
            className={`shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-semibold transition cursor-pointer ${
              subscribed
                ? 'bg-white/[0.1] text-white border border-white/15'
                : 'pill-active-blue text-white'
            }`}
          >
            {subscribed ? (
              <>
                <BellRing className="w-4 h-4 text-[#38a8ff]" />
                <span>Đã đăng ký</span>
              </>
            ) : (
              <>
                <Bell className="w-4 h-4" />
                <span>Đăng ký</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Videos Grid */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-white">Video của kênh</h2>
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-3">
                <div className="aspect-video rounded-2xl skeleton" />
                <div className="h-4 w-4/5 rounded skeleton" />
              </div>
            ))}
          </div>
        ) : (detail?.videos || []).length === 0 ? (
          <p className="text-sm text-[#8e929f] py-8 text-center">
            Không tìm thấy video công khai nào của kênh này.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
            {detail!.videos.map((v) => (
              <FeaturedVideoCard key={v.id} video={v} queue={detail!.videos} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export const SeeAllView: React.FC<{
  section: 'history' | 'recommended' | 'playlists' | 'watchLater' | 'liked';
  recommended: VideoItem[];
  featuredPlaylists: PlaylistItem[];
}> = ({ section, recommended, featuredPlaylists }) => {
  const {
    setSubRoute,
    history,
    clearHistory,
    removeFromHistory,
    watchLater,
    toggleWatchLater,
    likedVideos,
    toggleLike,
    playVideo,
  } = useApp();

  const [filter, setFilter] = useState('');

  const titles: Record<typeof section, string> = {
    history: 'Video đã xem',
    recommended: 'Đề xuất cho bạn',
    playlists: 'Danh sách phát nổi bật',
    watchLater: 'Xem sau',
    liked: 'Video đã thích',
  };

  if (section === 'playlists') {
    return (
      <div className="space-y-5 pb-8 pt-2">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSubRoute(null)}
            className="w-9 h-9 rounded-full pill-glass flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h1 className="text-xl font-bold text-white">{titles[section]}</h1>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-4">
          {featuredPlaylists.map((pl) => (
            <div key={pl.id} className="[&>div]:w-full">
              <PlaylistCard playlist={pl} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const rawVideos: VideoItem[] =
    section === 'history'
      ? history.map((h) => h.video)
      : section === 'watchLater'
      ? watchLater
      : section === 'liked'
      ? likedVideos
      : recommended;

  const filtered = filter.trim()
    ? rawVideos.filter(
        (v) =>
          v.title.toLowerCase().includes(filter.toLowerCase()) ||
          v.channelName.toLowerCase().includes(filter.toLowerCase())
      )
    : rawVideos;

  return (
    <div className="space-y-5 pb-8 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSubRoute(null)}
            className="w-9 h-9 rounded-full pill-glass flex items-center justify-center text-white cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-white">{titles[section]}</h1>
            <p className="text-xs text-[#8e929f]">{rawVideos.length} video</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {filtered.length > 0 && (
            <button
              onClick={() => playVideo(filtered[0], filtered, 0)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full pill-active-blue text-xs font-semibold text-white cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" />
              Phát tất cả
            </button>
          )}
          {section === 'history' && history.length > 0 && (
            <button
              onClick={clearHistory}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[#ee272b]/15 text-xs font-semibold text-[#ff6b70] hover:bg-[#ee272b]/25 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa lịch sử
            </button>
          )}
        </div>
      </div>

      {rawVideos.length > 0 && (
        <div className="flex items-center gap-2 h-10 px-3.5 rounded-full bg-white/[0.06] border border-white/[0.08] max-w-md">
          <Search className="w-4 h-4 text-[#8e929f]" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Lọc trong danh sách..."
            className="flex-1 bg-transparent text-sm text-white placeholder-[#7c8190] focus:outline-none"
          />
        </div>
      )}

      {filtered.length === 0 ? (
        <p className="text-sm text-[#8e929f] py-12 text-center">Danh sách hiện đang trống.</p>
      ) : section === 'recommended' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
          {filtered.map((v) => (
            <FeaturedVideoCard key={v.id} video={v} queue={filtered} />
          ))}
        </div>
      ) : (
        <div className="space-y-1">
          {filtered.map((v, idx) => (
            <CompactVideoRow
              key={v.id}
              video={v}
              queue={filtered}
              index={idx}
              onRemove={
                section === 'history'
                  ? () => removeFromHistory(v.id)
                  : section === 'watchLater'
                  ? () => toggleWatchLater(v)
                  : section === 'liked'
                  ? () => toggleLike(v)
                  : undefined
              }
            />
          ))}
        </div>
      )}
    </div>
  );
};
