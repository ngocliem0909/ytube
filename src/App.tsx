import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api';
import { SaveToPlaylistModal, VideoMenuModal } from './components/ActionModals';
import { BottomNav, DesktopSidebar } from './components/BottomNav';
import { Header } from './components/Header';
import { NotificationsModal } from './components/NotificationsModal';
import { SearchModal } from './components/SearchModal';
import { VideoPlayerOverlay } from './components/VideoPlayerOverlay';
import { AppProvider, useApp } from './store/AppContext';
import type { HomeFeedResponse } from './types';
import { ChannelDetailView, PlaylistDetailView, SeeAllView } from './views/DetailViews';
import { HomeView } from './views/HomeView';
import { PlaylistsView } from './views/PlaylistsView';
import { ProfileView } from './views/ProfileView';
import { SubscriptionsView } from './views/SubscriptionsView';

const AppShell: React.FC = () => {
  const {
    activeTab,
    subRoute,
    settings,
    seedInitialData,
    activeVideo,
    playerMinimized,
    playVideo,
    showToast,
    toastMessage,
  } = useApp();

  const [homeData, setHomeData] = useState<HomeFeedResponse | null>(null);
  const [loadingHome, setLoadingHome] = useState(true);
  const [homeError, setHomeError] = useState<string | null>(null);

  const loadHome = useCallback(
    async (refresh = true, silent = false) => {
      setLoadingHome(true);
      setHomeError(null);
      try {
        const data = await api.getHome(settings.region, refresh);
        setHomeData(data);
        seedInitialData(data.seedHistory, data.recommended);
        if (refresh && !silent) {
          showToast('Đã làm mới danh sách khám phá');
        }
      } catch (err: any) {
        setHomeError(err?.message || 'Không thể kết nối tới máy chủ dữ liệu YouTube');
      } finally {
        setLoadingHome(false);
      }
    },
    [settings.region, seedInitialData, showToast]
  );

  useEffect(() => {
    loadHome(true, true);
  }, [loadHome]);

  // Handle deep-link ?v=<videoId>&t=<seconds>&bg=1 (e.g. handoff from iOS Web App to Safari PiP)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const vid = params.get('v')?.trim();
    if (!vid) return;
    const tRaw = parseInt(params.get('t') || '0', 10);
    const startSec = Number.isFinite(tRaw) && tRaw > 0 ? tRaw : 0;
    const fromBgHandoff = params.get('bg') === '1';

    window.history.replaceState({}, '', window.location.pathname);

    api
      .getVideo(vid, settings.region)
      .then((detail) => {
        playVideo(detail, detail.related?.length ? [detail, ...detail.related] : [detail], 0, startSec);
        if (fromBgHandoff) {
          showToast('Bấm Toàn màn hình rồi vuốt thoát để phát nhạc nền (PiP)');
        }
      })
      .catch(() => {
        playVideo(
          {
            id: vid,
            title: 'YouTube Video',
            thumbnail: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`,
            duration: '',
            durationSeconds: 0,
            viewsText: '',
            publishedText: '',
            channelName: 'YouTube',
            channelId: '',
            channelAvatar: '',
          },
          undefined,
          0,
          startSec
        );
      });
  }, []);

  const renderContent = () => {
    if (subRoute) {
      if (subRoute.type === 'channel') {
        return (
          <ChannelDetailView
            channelId={subRoute.channelId}
            initialName={subRoute.channelName}
            initialAvatar={subRoute.channelAvatar}
          />
        );
      }
      if (subRoute.type === 'playlist') {
        return (
          <PlaylistDetailView
            playlistId={subRoute.playlistId}
            isCustom={subRoute.isCustom}
            initialTitle={subRoute.title}
          />
        );
      }
      if (subRoute.type === 'seeAll') {
        return (
          <SeeAllView
            section={subRoute.section}
            recommended={homeData?.recommended || []}
            featuredPlaylists={homeData?.featuredPlaylists || []}
          />
        );
      }
    }

    if (activeTab === 'subscriptions') return <SubscriptionsView />;
    if (activeTab === 'playlists') {
      return <PlaylistsView featuredPlaylists={homeData?.featuredPlaylists || []} />;
    }
    if (activeTab === 'profile') return <ProfileView />;

    return (
      <>
        {homeError && !homeData && (
          <div className="my-4 p-4 rounded-2xl bg-[#ee272b]/10 border border-[#ee272b]/30 flex items-center justify-between gap-4">
            <p className="text-sm text-[#ff7c80]">{homeError}</p>
            <button
              onClick={() => loadHome(true, false)}
              className="px-3.5 py-1.5 rounded-full bg-white/10 text-xs font-semibold text-white hover:bg-white/20 cursor-pointer shrink-0"
            >
              Thử lại
            </button>
          </div>
        )}
        <HomeView
          homeData={homeData}
          loadingHome={loadingHome}
          onRefreshHome={() => loadHome(true, false)}
        />
      </>
    );
  };

  return (
    <div className="min-h-screen bg-[#0b0c10] text-[#f5f5f7] flex flex-col">
      <Header />

      <div className="flex-1 max-w-7xl w-full mx-auto flex">
        <DesktopSidebar />
        <main
          className={`flex-1 min-w-0 w-full max-w-full overflow-x-clip px-4 lg:px-6 ${
            activeVideo && playerMinimized
              ? 'pb-[calc(env(safe-area-inset-bottom,0px)+172px)] lg:pb-24'
              : 'pb-[calc(env(safe-area-inset-bottom,0px)+88px)] lg:pb-10'
          }`}
        >
          {renderContent()}
          <footer className="mt-8 pt-4 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#7c8190]">
            <span>YTube (LT Family) — Xem video &amp; nghe nhạc trực tuyến</span>
            <div className="flex items-center gap-4">
              <a href="/privacy.html" className="hover:text-[#38a8ff] transition">
                Chính sách bảo mật (Privacy Policy)
              </a>
              <a href="/terms.html" className="hover:text-[#38a8ff] transition">
                Điều khoản sử dụng (Terms)
              </a>
            </div>
          </footer>
        </main>
      </div>

      <BottomNav />

      {/* Overlays & Modals */}
      <VideoPlayerOverlay />
      <SearchModal />
      <NotificationsModal />
      <VideoMenuModal />
      <SaveToPlaylistModal />

      {/* Toast Banner */}
      {toastMessage && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[60] px-4 py-2.5 rounded-full bg-[#1b1f2e]/95 backdrop-blur-xl border border-white/15 shadow-2xl text-xs sm:text-sm font-medium text-white pointer-events-none animate-fade-in ${
            activeVideo && playerMinimized
              ? 'bottom-[calc(env(safe-area-inset-bottom,0px)+168px)] lg:bottom-24'
              : 'bottom-[calc(env(safe-area-inset-bottom,0px)+84px)] lg:bottom-6'
          }`}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
