import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Link2,
  ListMusic,
  Radio,
  Search,
  Trash2,
  TrendingUp,
  Users,
  Video,
  X,
} from 'lucide-react';
import { api, extractYouTubeVideoId } from '../api';
import { useApp } from '../store/AppContext';
import type { ChannelItem, PlaylistItem, VideoItem } from '../types';
import { ChannelAvatar, CompactVideoRow, PlaylistCard } from './VideoCard';

const SEARCH_FILTERS = [
  { id: 'all', label: 'Tất cả', icon: Search },
  { id: 'video', label: 'Video', icon: Video },
  { id: 'live', label: 'Trực tiếp', icon: Radio },
  { id: 'playlist', label: 'Playlist', icon: ListMusic },
  { id: 'channel', label: 'Kênh', icon: Users },
];

export const SearchModal: React.FC = () => {
  const {
    searchOpen,
    setSearchOpen,
    searchHistory,
    addSearchHistory,
    removeSearchHistory,
    clearSearchHistory,
    playVideo,
    openChannel,
    settings,
    showToast,
  } = useApp();

  const [query, setQuery] = useState('');
  const [activeType, setActiveType] = useState('all');
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchedQuery, setSearchedQuery] = useState('');
  const [results, setResults] = useState<{
    videos: VideoItem[];
    playlists: PlaylistItem[];
    channels: ChannelItem[];
  }>({ videos: [], playlists: [], channels: [] });

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [searchOpen]);

  // Debounced live autocomplete suggestions
  useEffect(() => {
    const trimmed = query.trim();
    if (!searchOpen || !trimmed || trimmed === searchedQuery) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .suggest(trimmed, settings.region)
        .then((res) => {
          if (!cancelled) setSuggestions(res.suggestions);
        })
        .catch(() => {
          if (!cancelled) setSuggestions([]);
        });
    }, 220);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, searchOpen, searchedQuery, settings.region]);

  const executeSearch = async (q: string, type = activeType) => {
    const trimmed = q.trim();
    if (!trimmed) return;

    // Support pasting any YouTube URL or 11-char Video ID directly!
    const directId = extractYouTubeVideoId(trimmed);
    if (directId) {
      setLoading(true);
      try {
        const video = await api.getVideo(directId, settings.region);
        addSearchHistory(video.title);
        setSearchOpen(false);
        playVideo(video);
        showToast('Đang phát video từ liên kết YouTube');
        return;
      } catch {
        // fallback to normal search
      } finally {
        setLoading(false);
      }
    }

    setQuery(trimmed);
    setSearchedQuery(trimmed);
    setSuggestions([]);
    addSearchHistory(trimmed);
    setLoading(true);
    try {
      const res = await api.search(trimmed, type, settings.region);
      setResults(res);
    } catch (err: any) {
      showToast(err?.message || 'Lỗi tìm kiếm YouTube');
    } finally {
      setLoading(false);
    }
  };

  if (!searchOpen) return null;

  return (
    <div className="fixed inset-0 w-full max-w-[100vw] overflow-x-hidden z-50 bg-[#0b0c10] flex flex-col">
      {/* Top Search Input Bar */}
      <div className="sticky top-0 z-20 bg-[#0b0c10]/95 backdrop-blur-xl border-b border-white/[0.06] px-3 pb-2.5 pt-[calc(0.625rem+env(safe-area-inset-top))]">
        <div className="max-w-4xl mx-auto flex items-center gap-2">
          <button
            onClick={() => setSearchOpen(false)}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#c7cbd6] hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Quay lại"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeSearch(query);
            }}
            className="flex-1 flex items-center gap-2 h-10 px-3.5 rounded-full bg-white/[0.08] border border-white/[0.12] focus-within:border-[#1d9bf0]/70 transition"
          >
            <Search className="w-4 h-4 text-[#8e929f] shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm video YouTube hoặc dán link youtube.com..."
              className="flex-1 min-w-0 bg-transparent text-[16px] sm:text-sm text-white placeholder-[#7c8190] focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSearchedQuery('');
                  setSuggestions([]);
                  inputRef.current?.focus();
                }}
                className="p-1 text-[#8e929f] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>

          <button
            onClick={() => executeSearch(query)}
            className="px-4 h-10 rounded-full pill-active-blue text-xs sm:text-sm font-semibold text-white cursor-pointer shrink-0"
          >
            Tìm
          </button>
        </div>

        {/* Filter Chips */}
        {searchedQuery && (
          <div className="max-w-4xl mx-auto flex items-center gap-2 overflow-x-auto no-scrollbar pt-2.5 pl-12">
            {SEARCH_FILTERS.map((f) => {
              const Icon = f.icon;
              const isActive = activeType === f.id;
              return (
                <button
                  key={f.id}
                  onClick={() => {
                    setActiveType(f.id);
                    executeSearch(searchedQuery, f.id);
                  }}
                  className={`shrink-0 flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium cursor-pointer transition ${
                    isActive ? 'pill-active-blue text-white' : 'pill-glass text-[#c7cbd6]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {f.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 py-4">
        <div className="max-w-4xl mx-auto space-y-5">
          {/* Direct URL Hint */}
          {extractYouTubeVideoId(query) && (
            <button
              onClick={() => executeSearch(query)}
              className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-[#1d9bf0]/15 border border-[#1d9bf0]/35 text-left hover:bg-[#1d9bf0]/20 transition cursor-pointer"
            >
              <Link2 className="w-5 h-5 text-[#38a8ff] shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Phát trực tiếp từ liên kết YouTube</p>
                <p className="text-xs text-[#9ba0ae] truncate">{query}</p>
              </div>
            </button>
          )}

          {/* Live Autocomplete Suggestions */}
          {suggestions.length > 0 && (
            <div className="space-y-0.5">
              {suggestions.map((s) => (
                <button
                  key={s}
                  onClick={() => executeSearch(s)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/[0.06] text-left transition cursor-pointer"
                >
                  <TrendingUp className="w-4 h-4 text-[#38a8ff] shrink-0" />
                  <span className="text-sm text-[#eceef4] truncate">{s}</span>
                </button>
              ))}
            </div>
          )}

          {/* Recent Search History (when not showing results) */}
          {!searchedQuery && suggestions.length === 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#c7cbd6]">Tìm kiếm gần đây</h3>
                {searchHistory.length > 0 && (
                  <button
                    onClick={clearSearchHistory}
                    className="text-xs text-[#38a8ff] hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Xóa tất cả
                  </button>
                )}
              </div>

              {searchHistory.length === 0 ? (
                <p className="text-sm text-[#6e7382] py-8 text-center">
                  Nhập từ khóa hoặc dán đường dẫn video YouTube để bắt đầu tìm kiếm.
                </p>
              ) : (
                <div className="space-y-1">
                  {searchHistory.map((item) => (
                    <div
                      key={item}
                      className="flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-white/[0.05] transition"
                    >
                      <button
                        onClick={() => executeSearch(item)}
                        className="flex-1 flex items-center gap-3 text-left min-w-0 cursor-pointer"
                      >
                        <Clock className="w-4 h-4 text-[#7c8190] shrink-0" />
                        <span className="text-sm text-[#eceef4] truncate">{item}</span>
                      </button>
                      <button
                        onClick={() => removeSearchHistory(item)}
                        className="p-1.5 text-[#7c8190] hover:text-white cursor-pointer"
                        aria-label="Xóa"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Loading Skeleton */}
          {loading && (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex gap-3 p-2">
                  <div className="w-40 aspect-video rounded-xl skeleton shrink-0" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 w-3/4 rounded skeleton" />
                    <div className="h-3 w-1/2 rounded skeleton" />
                    <div className="h-3 w-1/3 rounded skeleton" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Search Results */}
          {!loading && searchedQuery && (
            <div className="space-y-6">
              {/* Channels */}
              {results.channels.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8e929f]">
                    Kênh YouTube
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {results.channels.map((ch) => (
                      <button
                        key={ch.id}
                        onClick={() => {
                          setSearchOpen(false);
                          openChannel(ch.id, ch.name, ch.avatar);
                        }}
                        className="flex items-center gap-3 p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.07] text-left transition cursor-pointer"
                      >
                        <ChannelAvatar src={ch.avatar} name={ch.name} size="lg" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white truncate">{ch.name}</p>
                          <p className="text-xs text-[#8e929f] truncate">
                            {ch.subscribersText || 'Kênh YouTube'}
                          </p>
                          {ch.description && (
                            <p className="text-xs text-[#6e7382] line-clamp-1 mt-0.5">
                              {ch.description}
                            </p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Playlists */}
              {results.playlists.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8e929f]">
                    Danh sách phát
                  </h3>
                  <div
                    onClick={() => setSearchOpen(false)}
                    className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1"
                  >
                    {results.playlists.map((pl) => (
                      <PlaylistCard key={pl.id} playlist={pl} />
                    ))}
                  </div>
                </div>
              )}

              {/* Videos */}
              {results.videos.length > 0 && (
                <div className="space-y-1">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#8e929f] mb-2">
                    Video ({results.videos.length})
                  </h3>
                  {results.videos.map((v, idx) => (
                    <div key={v.id} onClick={() => setSearchOpen(false)}>
                      <CompactVideoRow video={v} queue={results.videos} index={idx} />
                    </div>
                  ))}
                </div>
              )}

              {results.videos.length === 0 &&
                results.playlists.length === 0 &&
                results.channels.length === 0 && (
                  <p className="text-center text-sm text-[#8e929f] py-12">
                    Không tìm thấy kết quả nào cho "{searchedQuery}".
                  </p>
                )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
