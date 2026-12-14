import React, { useEffect, useState } from 'react';
import { ChevronRight, Flame, History, ListMusic, RefreshCw } from 'lucide-react';
import { api } from '../api';
import { CATEGORIES, CategoryPills } from '../components/CategoryPills';
import { HeroCarousel } from '../components/HeroCarousel';
import { FeaturedVideoCard, HistoryCard, PlaylistCard } from '../components/VideoCard';
import { useApp } from '../store/AppContext';
import type { HomeFeedResponse, VideoItem } from '../types';

interface HomeViewProps {
  homeData: HomeFeedResponse | null;
  loadingHome: boolean;
  onRefreshHome: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  homeData,
  loadingHome,
  onRefreshHome,
}) => {
  const {
    activeCategory,
    setActiveCategory,
    history,
    setSubRoute,
    settings,
  } = useApp();

  const [catVideos, setCatVideos] = useState<VideoItem[]>([]);
  const [loadingCat, setLoadingCat] = useState(false);
  const [catError, setCatError] = useState<string | null>(null);

  useEffect(() => {
    if (activeCategory === 'home') return;
    let cancelled = false;
    setLoadingCat(true);
    setCatError(null);

    api
      .getCategory(activeCategory, settings.region)
      .then((res) => {
        if (!cancelled) setCatVideos(res.videos);
      })
      .catch((err: any) => {
        if (!cancelled) setCatError(err?.message || 'Không thể tải danh mục');
      })
      .finally(() => {
        if (!cancelled) setLoadingCat(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeCategory, settings.region]);

  const activeCatMeta = CATEGORIES.find((c) => c.slug === activeCategory);

  return (
    <div className="space-y-6 pb-8">
      {/* Category Filter Pills Row */}
      <CategoryPills active={activeCategory} onChange={setActiveCategory} />

      {activeCategory === 'home' ? (
        <>
          {/* 1. Hero Featured Carousel */}
          <HeroCarousel videos={homeData?.hero || []} />

          {/* 2. Section: Video đã xem (Watch History) */}
          {history.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <History className="w-[21px] h-[21px] text-[#1d9bf0]" strokeWidth={2.2} />
                  <h2 className="text-[17px] font-bold text-white tracking-tight">
                    Video đã xem
                  </h2>
                </div>
                <button
                  onClick={() => setSubRoute({ type: 'seeAll', section: 'history' })}
                  className="flex items-center gap-0.5 text-[13.5px] font-medium text-[#1d9bf0] hover:text-[#4cb3ff] transition cursor-pointer"
                >
                  <span>Xem tất cả</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
                {history.slice(0, 12).map((entry) => (
                  <HistoryCard
                    key={entry.video.id}
                    entry={entry}
                    queue={history.map((h) => h.video)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* 3. Section: Đề xuất cho bạn (Recommended for You) */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Flame className="w-[21px] h-[21px] text-[#ff7b29] fill-[#ff7b29]/80" />
                <h2 className="text-[17px] font-bold text-white tracking-tight">
                  Đề xuất cho bạn
                </h2>
              </div>
              <button
                onClick={() => setSubRoute({ type: 'seeAll', section: 'recommended' })}
                className="flex items-center gap-0.5 text-[13.5px] font-medium text-[#1d9bf0] hover:text-[#4cb3ff] transition cursor-pointer"
              >
                <span>Xem tất cả</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {loadingHome && !homeData ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="space-y-3">
                    <div className="aspect-video rounded-2xl skeleton" />
                    <div className="flex gap-3">
                      <div className="w-10 h-10 rounded-full skeleton shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-4 w-4/5 rounded skeleton" />
                        <div className="h-3 w-3/5 rounded skeleton" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* First highlight video on mobile matches exact single-column featured card, responsive grid on larger screens */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
                  {(homeData?.recommended || []).slice(0, 6).map((video) => (
                    <FeaturedVideoCard
                      key={video.id}
                      video={video}
                      queue={homeData?.recommended || []}
                    />
                  ))}
                </div>
              </>
            )}
          </section>

          {/* 4. Section: Danh sách phát nổi bật (Featured Playlists) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ListMusic className="w-[21px] h-[21px] text-[#1d9bf0]" strokeWidth={2.2} />
                <h2 className="text-[17px] font-bold text-white tracking-tight">
                  Danh sách phát nổi bật
                </h2>
              </div>
              <button
                onClick={() => setSubRoute({ type: 'seeAll', section: 'playlists' })}
                className="flex items-center gap-0.5 text-[13.5px] font-medium text-[#1d9bf0] hover:text-[#4cb3ff] transition cursor-pointer"
              >
                <span>Xem tất cả</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {loadingHome && !homeData ? (
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="shrink-0 w-[200px] space-y-2">
                    <div className="aspect-video rounded-xl skeleton" />
                    <div className="h-3.5 w-3/4 rounded skeleton" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex gap-3.5 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
                {(homeData?.featuredPlaylists || []).map((pl) => (
                  <PlaylistCard key={pl.id} playlist={pl} />
                ))}
              </div>
            )}
          </section>

          {/* 5. More Recommended Feed below Featured Playlists */}
          {(homeData?.recommended || []).length > 6 && (
            <section className="space-y-3.5 pt-2">
              <div className="flex items-center justify-between">
                <h2 className="text-[16px] font-bold text-white/90">Khám phá thêm</h2>
                <button
                  disabled={loadingHome}
                  onClick={onRefreshHome}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-xs font-medium text-[#c7cbd6] hover:text-white disabled:opacity-60 active:scale-95 transition cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingHome ? 'animate-spin text-[#38a8ff]' : ''}`} />
                  <span>{loadingHome ? 'Đang làm mới...' : 'Làm mới'}</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
                {(homeData?.recommended || []).slice(6).map((video) => (
                  <FeaturedVideoCard
                    key={video.id}
                    video={video}
                    queue={homeData?.recommended || []}
                  />
                ))}
              </div>
            </section>
          )}
        </>
      ) : (
        /* Category Feed View (Xu hướng, Trực tiếp, Phim, Âm nhạc, ...) */
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              {activeCatMeta && <activeCatMeta.icon className="w-5 h-5 text-[#1d9bf0]" />}
              <span>{activeCatMeta?.label || activeCategory}</span>
            </h2>
            <span className="text-xs text-[#8e929f]">Nguồn trực tiếp từ YouTube</span>
          </div>

          {catError && (
            <div className="p-4 rounded-2xl bg-[#ee272b]/10 border border-[#ee272b]/30 text-sm text-[#ff7c80]">
              {catError}
            </div>
          )}

          {loadingCat ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="space-y-3">
                  <div className="aspect-video rounded-2xl skeleton" />
                  <div className="flex gap-3">
                    <div className="w-10 h-10 rounded-full skeleton shrink-0" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-4/5 rounded skeleton" />
                      <div className="h-3 w-1/2 rounded skeleton" />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-5 gap-y-6">
              {catVideos.map((video) => (
                <FeaturedVideoCard key={video.id} video={video} queue={catVideos} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
