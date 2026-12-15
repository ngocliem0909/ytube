import React, { useEffect, useState } from 'react';
import { RefreshCw, Search, TvMinimalPlay } from 'lucide-react';
import { api } from '../api';
import { ChannelAvatar, FeaturedVideoCard } from '../components/VideoCard';
import { useApp } from '../store/AppContext';
import type { VideoItem } from '../types';

export const SubscriptionsView: React.FC = () => {
  const { subscriptions, openChannel, setSearchOpen, settings, showToast } = useApp();
  const [selectedChannelId, setSelectedChannelId] = useState<string>('ALL');
  const [feedVideos, setFeedVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(false);

  const loadFeed = async (manualRefresh = false) => {
    if (subscriptions.length === 0) {
      setFeedVideos([]);
      return;
    }
    setLoading(true);
    try {
      if (selectedChannelId === 'ALL') {
        // Fetch latest uploads via YouTube RSS across ALL subscribed channels (in chunks of 25
        // to stay well under Cloudflare Workers' subrequest limit), then sort newest-first!
        const avatarByChannelId = new Map<string, string>();
        for (const ch of subscriptions) {
          if (ch.id && ch.avatar) avatarByChannelId.set(ch.id, ch.avatar);
        }

        const chunks: string[][] = [];
        for (let i = 0; i < subscriptions.length; i += 25) {
          chunks.push(subscriptions.slice(i, i + 25).map((s) => s.id));
        }

        const chunkResults = await Promise.all(
          chunks.map((ids) =>
            api.getSubscriptionsFeed(ids, settings.region, manualRefresh).catch(() => [] as VideoItem[])
          )
        );

        const seen = new Set<string>();
        const allLatest: VideoItem[] = [];
        for (const list of chunkResults) {
          for (const v of list) {
            if (!seen.has(v.id)) {
              seen.add(v.id);
              allLatest.push({
                ...v,
                channelAvatar: v.channelAvatar || avatarByChannelId.get(v.channelId) || '',
              });
            }
          }
        }

        allLatest.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));

        // Fallback to first 5 channels' browse endpoint only if RSS yielded nothing
        if (allLatest.length === 0) {
          const fallbackResults = await Promise.all(
            subscriptions.slice(0, 5).map((ch) =>
              api
                .getChannel(ch.id, settings.region, manualRefresh)
                .then((d) => d.videos.slice(0, 6))
                .catch(() => [] as VideoItem[])
            )
          );
          const maxLen = Math.max(0, ...fallbackResults.map((r) => r.length));
          for (let i = 0; i < maxLen; i++) {
            for (const list of fallbackResults) {
              const item = list[i];
              if (item && !seen.has(item.id)) {
                seen.add(item.id);
                allLatest.push(item);
              }
            }
          }
        }

        setFeedVideos(allLatest.slice(0, 48));
        if (manualRefresh) {
          showToast(`Đã cập nhật video mới nhất từ ${subscriptions.length} kênh đăng ký`);
        }
      } else {
        const target = subscriptions.find((s) => s.id === selectedChannelId);
        if (!target) {
          setFeedVideos([]);
          return;
        }
        const detail = await api
          .getChannel(target.id, settings.region, manualRefresh)
          .catch(() => null);
        const videos = (detail?.videos || []).slice(0, 24);
        setFeedVideos(videos);
        if (manualRefresh) {
          showToast(`Đã làm mới video mới nhất từ ${target.name}`);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const handleManualRefresh = () => {
    if (loading) return;
    loadFeed(true);
  };

  useEffect(() => {
    loadFeed(false);
  }, [subscriptions.length, selectedChannelId, settings.region]);

  return (
    <div className="space-y-6 pb-8 pt-2">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <TvMinimalPlay className="w-5 h-5 text-[#1d9bf0]" />
          <h1 className="text-xl font-bold text-white">Kênh đăng ký</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            disabled={loading}
            onClick={handleManualRefresh}
            className="w-9 h-9 rounded-full pill-glass flex items-center justify-center text-[#c7cbd6] hover:text-white disabled:opacity-60 active:scale-95 transition cursor-pointer"
            title="Làm mới"
            aria-label="Làm mới kênh đăng ký"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#38a8ff]' : ''}`} />
          </button>
          <button
            onClick={() => setSearchOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full pill-glass text-xs font-semibold text-white cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-[#38a8ff]" />
            <span>Tìm thêm kênh</span>
          </button>
        </div>
      </div>

      {subscriptions.length === 0 ? (
        <div className="rounded-3xl bg-white/[0.03] border border-white/[0.07] p-10 text-center space-y-3">
          <TvMinimalPlay className="w-12 h-12 text-[#38a8ff] mx-auto opacity-80" />
          <h2 className="text-base font-bold text-white">Chưa đăng ký kênh nào</h2>
          <p className="text-sm text-[#8e929f] max-w-sm mx-auto">
            Đăng ký các kênh YouTube yêu thích để theo dõi video mới nhất tại đây.
          </p>
          <button
            onClick={() => setSearchOpen(true)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full pill-active-blue text-sm font-semibold text-white cursor-pointer"
          >
            <Search className="w-4 h-4" />
            Khám phá kênh YouTube
          </button>
        </div>
      ) : (
        <>
          {/* Horizontal Subscribed Channel Avatars Strip */}
          <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
            <button
              onClick={() => setSelectedChannelId('ALL')}
              className={`shrink-0 flex flex-col items-center gap-1.5 w-16 cursor-pointer group`}
            >
              <div
                className={`w-13 h-13 rounded-full flex items-center justify-center text-xs font-bold transition ${
                  selectedChannelId === 'ALL'
                    ? 'pill-active-blue text-white'
                    : 'bg-white/[0.07] text-[#c7cbd6] border border-white/10 group-hover:bg-white/[0.12]'
                }`}
              >
                Tất cả
              </div>
              <span
                className={`text-[11px] truncate w-full text-center ${
                  selectedChannelId === 'ALL' ? 'text-[#38a8ff] font-semibold' : 'text-[#8e929f]'
                }`}
              >
                Mới nhất
              </span>
            </button>

            {subscriptions.map((ch) => {
              const active = selectedChannelId === ch.id;
              return (
                <div
                  key={ch.id}
                  className="shrink-0 flex flex-col items-center gap-1.5 w-[72px] cursor-pointer group"
                >
                  <button
                    onClick={() => setSelectedChannelId(ch.id)}
                    onDoubleClick={() => openChannel(ch.id, ch.name, ch.avatar)}
                    className={`relative p-0.5 rounded-full transition cursor-pointer ${
                      active
                        ? 'ring-2 ring-[#1d9bf0]'
                        : 'ring-1 ring-white/15 hover:ring-white/40'
                    }`}
                  >
                    <ChannelAvatar src={ch.avatar} name={ch.name} size="lg" />
                    <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#1d9bf0] ring-2 ring-[#0b0c10]" />
                  </button>
                  <span
                    onClick={() => openChannel(ch.id, ch.name, ch.avatar)}
                    className={`text-[11px] truncate w-full text-center hover:underline ${
                      active ? 'text-[#38a8ff] font-semibold' : 'text-[#c7cbd6]'
                    }`}
                  >
                    {ch.name}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Selected channel quick banner button */}
          {selectedChannelId !== 'ALL' && (
            <div className="flex items-center justify-between px-4 py-2.5 rounded-2xl bg-white/[0.04] border border-white/[0.07]">
              <span className="text-sm font-medium text-white">
                Đang lọc theo:{' '}
                <strong>
                  {subscriptions.find((s) => s.id === selectedChannelId)?.name}
                </strong>
              </span>
              <button
                onClick={() => {
                  const ch = subscriptions.find((s) => s.id === selectedChannelId);
                  if (ch) openChannel(ch.id, ch.name, ch.avatar);
                }}
                className="text-xs font-semibold text-[#38a8ff] hover:underline cursor-pointer"
              >
                Vào trang kênh →
              </button>
            </div>
          )}

          {/* Videos Grid */}
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="space-y-3">
                  <div className="aspect-video rounded-2xl skeleton" />
                  <div className="h-4 w-4/5 rounded skeleton" />
                </div>
              ))}
            </div>
          ) : feedVideos.length === 0 ? (
            <p className="text-sm text-[#8e929f] text-center py-10">
              Không tải được video mới từ kênh này. Thử nhấn làm mới hoặc xem trang kênh.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
              {feedVideos.map((v) => (
                <FeaturedVideoCard key={v.id} video={v} queue={feedVideos} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};
