import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import {
  stopBackgroundKeepAlive,
  updateMediaSessionMetadata,
} from '../utils/backgroundAudio';
import { playerBridge } from '../utils/playerBridge';
import {
  addVideoToYouTubeAccountPlaylist,
  consumeGoogleOAuthHash,
  createYouTubeAccountPlaylist,
  deleteYouTubeAccountPlaylist,
  fetchGoogleUserProfile,
  fetchMyLikedVideos,
  fetchMySubscriptions,
  fetchMyYouTubePlaylists,
  getDefaultGoogleClientId,
  removeVideoFromYouTubeAccountPlaylist,
  startGoogleOAuthRedirect,
  trySilentGoogleRefresh,
} from '../utils/googleAuth';
import type {
  CategorySlug,
  CloudAccount,
  CustomPlaylist,
  GoogleUserProfile,
  LinkedYouTubeChannel,
  MainTab,
  NotificationItem,
  PlaylistItem,
  SubscribedChannel,
  UserSettings,
  VideoItem,
  WatchHistoryEntry,
} from '../types';

const STORAGE_KEYS = {
  history: 'ytube_history_v1',
  watchLater: 'ytube_watch_later_v1',
  liked: 'ytube_liked_v1',
  playlists: 'ytube_custom_playlists_v1',
  savedPlaylists: 'ytube_saved_playlists_v1',
  subscriptions: 'ytube_subscriptions_v1',
  searchHistory: 'ytube_search_history_v1',
  settings: 'ytube_settings_v1',
  seeded: 'ytube_seeded_v1',
  notifRead: 'ytube_notif_read_v1',
  googleAuth: 'ytube_google_auth_v1',
  googlePlaylists: 'ytube_google_playlists_v1',
  cloudAccount: 'ytube_cloud_account_v1',
  linkedChannel: 'ytube_linked_channel_v1',
  linkedPlaylists: 'ytube_linked_playlists_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

const DEFAULT_SETTINGS: UserSettings = {
  displayName: 'Người dùng YTube',
  region: 'VN',
  autoplay: true,
  backgroundPlayback: true,
  defaultSpeed: 1,
  youtubeApiKey: '',
  googleClientId: '',
};

interface StoredGoogleAuth {
  accessToken: string;
  expiresAt: number;
  user: GoogleUserProfile | null;
  lastSyncedAt: number | null;
  bridgeToken?: string;
}

const DEFAULT_SUBSCRIPTIONS: SubscribedChannel[] = [
  {
    id: 'UC9aY0LS2SI9E9q-dc_b7IfA',
    name: 'Allan Ariza',
    avatar:
      'https://yt3.ggpht.com/H2dLbFoZxEV-dpIShcnTEEad7qV-D6GfaMOg-m4GA4tyMbEcs0YkskOrKCu8asPx5dCrs-99UQ=s88-c-k-c0x00ffffff-no-rj',
    subscribersText: '176 N người đăng ký',
    subscribedAt: Date.now() - 86400000 * 5,
  },
  {
    id: 'UCF2k036q1g20e9f-m_rF3yQ',
    name: 'Vie Channel',
    avatar: '',
    subscribersText: '11 Tr người đăng ký',
    subscribedAt: Date.now() - 86400000 * 3,
  },
];

export type SubRoute =
  | null
  | { type: 'channel'; channelId: string; channelName?: string; channelAvatar?: string }
  | { type: 'playlist'; playlistId: string; isCustom?: boolean; title?: string }
  | { type: 'seeAll'; section: 'history' | 'recommended' | 'playlists' | 'watchLater' | 'liked' };

interface AppContextValue {
  // Navigation
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  activeCategory: CategorySlug;
  setActiveCategory: (cat: CategorySlug) => void;
  subRoute: SubRoute;
  setSubRoute: (route: SubRoute) => void;
  openChannel: (channelId: string, channelName?: string, channelAvatar?: string) => void;
  openPlaylist: (playlistId: string, isCustom?: boolean, title?: string) => void;

  // Player & Queue
  activeVideo: VideoItem | null;
  pendingStartSeconds: number | null;
  clearPendingStartSeconds: () => void;
  playerMinimized: boolean;
  setPlayerMinimized: (min: boolean) => void;
  queue: VideoItem[];
  queueIndex: number;
  shuffle: boolean;
  setShuffle: (v: boolean) => void;
  repeatMode: 'off' | 'all' | 'one';
  cycleRepeatMode: () => void;
  playVideo: (video: VideoItem, newQueue?: VideoItem[], startIndex?: number, startAtSeconds?: number) => void;
  addToQueue: (video: VideoItem) => void;
  appendVideosToQueue: (videos: VideoItem[]) => void;
  removeFromQueue: (indices: number[]) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  playNext: () => void;
  playPrev: () => void;
  closePlayer: () => void;

  // Watch History
  history: WatchHistoryEntry[];
  recordWatchProgress: (video: VideoItem, progressSeconds: number, durationSeconds: number) => void;
  removeFromHistory: (videoId: string) => void;
  clearHistory: () => void;
  seedInitialData: (seedVideos: VideoItem[], recommended: VideoItem[]) => void;

  // Watch Later & Likes
  watchLater: VideoItem[];
  isWatchLater: (videoId: string) => boolean;
  toggleWatchLater: (video: VideoItem) => void;
  likedVideos: VideoItem[];
  isLiked: (videoId: string) => boolean;
  toggleLike: (video: VideoItem) => void;

  // Playlists
  customPlaylists: CustomPlaylist[];
  createPlaylist: (name: string, description?: string, initialVideo?: VideoItem) => CustomPlaylist;
  deletePlaylist: (playlistId: string) => void;
  renamePlaylist: (playlistId: string, name: string, description?: string) => void;
  toggleVideoInPlaylist: (playlistId: string, video: VideoItem) => void;
  savedPlaylists: PlaylistItem[];
  isSavedPlaylist: (playlistId: string) => boolean;
  toggleSavePlaylist: (playlist: PlaylistItem) => void;

  // Subscriptions
  subscriptions: SubscribedChannel[];
  isSubscribed: (channelId: string) => boolean;
  toggleSubscribe: (channel: { id: string; name: string; avatar?: string; subscribersText?: string }) => void;

  // Search
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  searchHistory: string[];
  addSearchHistory: (query: string) => void;
  removeSearchHistory: (query: string) => void;
  clearSearchHistory: () => void;

  // Notifications
  notificationsOpen: boolean;
  setNotificationsOpen: (open: boolean) => void;
  notifications: NotificationItem[];
  unreadCount: number;
  markAllNotificationsRead: () => void;

  // Modals & Toast
  menuVideo: VideoItem | null;
  setMenuVideo: (video: VideoItem | null) => void;
  saveModalVideo: VideoItem | null;
  setSaveModalVideo: (video: VideoItem | null) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;

  // Cloud Account (Email + Password via Cloudflare KV — zero Google Cloud Console)
  cloudAccount: CloudAccount | null;
  cloudSyncing: boolean;
  loginCloudAccount: (email: string, password: string, displayName?: string) => Promise<boolean>;
  logoutCloudAccount: () => void;
  syncCloudNow: () => Promise<void>;

  // Instant YouTube Channel Link by @handle / URL (zero Google Cloud Console)
  linkedChannel: LinkedYouTubeChannel | null;
  linkedChannelPlaylists: PlaylistItem[];
  linkingChannel: boolean;
  connectYouTubeHandle: (handleOrUrl: string) => Promise<boolean>;
  refreshLinkedChannel: () => Promise<void>;
  disconnectYouTubeHandle: () => void;

  // Google YouTube Account & Sync (Optional OAuth for Private playlists)
  googleUser: GoogleUserProfile | null;
  googleAccessToken: string | null;
  isGoogleTokenValid: boolean;
  googlePlaylists: PlaylistItem[];
  syncingGoogle: boolean;
  googleSyncError: string | null;
  lastSyncedAt: number | null;
  effectiveGoogleClientId: string;
  signInWithGoogle: (overrideClientId?: string) => void;
  signOutGoogle: () => void;
  ensureValidGoogleToken: () => Promise<string | null>;
  syncYouTubeAccount: (tokenOverride?: string, expiresAtOverride?: number) => Promise<void>;
  createGoogleYouTubePlaylist: (
    title: string,
    description?: string,
    privacy?: 'private' | 'unlisted' | 'public',
    initialVideo?: VideoItem
  ) => Promise<PlaylistItem | null>;
  addVideoToGooglePlaylist: (playlistId: string, video: VideoItem) => Promise<boolean>;
  removeVideoFromGooglePlaylist: (playlistId: string, video: VideoItem) => Promise<boolean>;
  deleteGoogleYouTubePlaylist: (playlistId: string) => Promise<boolean>;
  updateGooglePlaylistCount: (playlistId: string, playableCount: number) => void;

  // Settings & Data management
  settings: UserSettings;
  updateSettings: (partial: Partial<UserSettings>) => void;
  exportUserData: () => string;
  importUserData: (jsonStr: string) => boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTabState] = useState<MainTab>('home');
  const [activeCategory, setActiveCategory] = useState<CategorySlug>('home');
  const [subRoute, setSubRoute] = useState<SubRoute>(null);

  const [activeVideo, setActiveVideo] = useState<VideoItem | null>(null);
  const [pendingStartSeconds, setPendingStartSeconds] = useState<number | null>(null);
  const [playerMinimized, setPlayerMinimized] = useState(false);
  const [queue, setQueue] = useState<VideoItem[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<'off' | 'all' | 'one'>('off');

  const [history, setHistory] = useState<WatchHistoryEntry[]>(() =>
    readStorage<WatchHistoryEntry[]>(STORAGE_KEYS.history, [])
  );
  const [watchLater, setWatchLater] = useState<VideoItem[]>(() =>
    readStorage<VideoItem[]>(STORAGE_KEYS.watchLater, [])
  );
  const [likedVideos, setLikedVideos] = useState<VideoItem[]>(() =>
    readStorage<VideoItem[]>(STORAGE_KEYS.liked, [])
  );
  const [customPlaylists, setCustomPlaylists] = useState<CustomPlaylist[]>(() =>
    readStorage<CustomPlaylist[]>(STORAGE_KEYS.playlists, [
      {
        id: 'custom_chill',
        name: 'Nhạc Deep Focus & Chill',
        description: 'Tuyển tập nhạc tập trung làm việc và thư giãn',
        createdAt: Date.now() - 86400000 * 2,
        videos: [],
      },
    ])
  );
  const [savedPlaylists, setSavedPlaylists] = useState<PlaylistItem[]>(() =>
    readStorage<PlaylistItem[]>(STORAGE_KEYS.savedPlaylists, [])
  );
  const [subscriptions, setSubscriptions] = useState<SubscribedChannel[]>(() =>
    readStorage<SubscribedChannel[]>(STORAGE_KEYS.subscriptions, DEFAULT_SUBSCRIPTIONS)
  );
  const [searchHistory, setSearchHistory] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.searchHistory, [
      'Interstellar dark ambient 4K',
      'Ca sĩ mặt nạ live stage',
      'Phùng Khánh Linh',
      'Nhạc chill làm việc',
    ])
  );
  const [settings, setSettings] = useState<UserSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...readStorage<Partial<UserSettings>>(STORAGE_KEYS.settings, {}),
  }));

  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>(() =>
    readStorage<string[]>(STORAGE_KEYS.notifRead, [])
  );

  const [menuVideo, setMenuVideo] = useState<VideoItem | null>(null);
  const [saveModalVideo, setSaveModalVideo] = useState<VideoItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [googleAuth, setGoogleAuth] = useState<StoredGoogleAuth>(() =>
    readStorage<StoredGoogleAuth>(STORAGE_KEYS.googleAuth, {
      accessToken: '',
      expiresAt: 0,
      user: null,
      lastSyncedAt: null,
    })
  );
  const [googlePlaylists, setGooglePlaylists] = useState<PlaylistItem[]>(() =>
    readStorage<PlaylistItem[]>(STORAGE_KEYS.googlePlaylists, [])
  );
  const [syncingGoogle, setSyncingGoogle] = useState(false);
  const [googleSyncError, setGoogleSyncError] = useState<string | null>(null);

  const [cloudAccount, setCloudAccount] = useState<CloudAccount | null>(() =>
    readStorage<CloudAccount | null>(STORAGE_KEYS.cloudAccount, null)
  );
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [linkedChannel, setLinkedChannel] = useState<LinkedYouTubeChannel | null>(() =>
    readStorage<LinkedYouTubeChannel | null>(STORAGE_KEYS.linkedChannel, null)
  );
  const [linkedChannelPlaylists, setLinkedChannelPlaylists] = useState<PlaylistItem[]>(() =>
    readStorage<PlaylistItem[]>(STORAGE_KEYS.linkedPlaylists, [])
  );
  const [linkingChannel, setLinkingChannel] = useState(false);
  const cloudSyncTimerRef = useRef<number | null>(null);
  const googleBridgeSyncTimerRef = useRef<number | null>(null);
  const skipNextAutoSyncRef = useRef(false);
  const skipNextBridgePushRef = useRef(true);
  const lastBridgePushSigRef = useRef('');
  const googleAuthRef = useRef(googleAuth);
  googleAuthRef.current = googleAuth;
  const lastBridgePullAtRef = useRef(0);
  const bridgePullPromiseRef = useRef<Promise<string | null> | null>(null);
  const tokenRefreshPromiseRef = useRef<Promise<string | null> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2600);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => writeStorage(STORAGE_KEYS.history, history), [history]);
  useEffect(() => writeStorage(STORAGE_KEYS.watchLater, watchLater), [watchLater]);
  useEffect(() => writeStorage(STORAGE_KEYS.liked, likedVideos), [likedVideos]);
  useEffect(() => writeStorage(STORAGE_KEYS.playlists, customPlaylists), [customPlaylists]);
  useEffect(() => writeStorage(STORAGE_KEYS.savedPlaylists, savedPlaylists), [savedPlaylists]);
  useEffect(() => writeStorage(STORAGE_KEYS.subscriptions, subscriptions), [subscriptions]);
  useEffect(() => writeStorage(STORAGE_KEYS.searchHistory, searchHistory), [searchHistory]);
  useEffect(() => writeStorage(STORAGE_KEYS.settings, settings), [settings]);
  useEffect(() => writeStorage(STORAGE_KEYS.notifRead, readNotifIds), [readNotifIds]);
  useEffect(() => writeStorage(STORAGE_KEYS.googleAuth, googleAuth), [googleAuth]);
  useEffect(() => writeStorage(STORAGE_KEYS.googlePlaylists, googlePlaylists), [googlePlaylists]);
  useEffect(() => writeStorage(STORAGE_KEYS.cloudAccount, cloudAccount), [cloudAccount]);
  useEffect(() => writeStorage(STORAGE_KEYS.linkedChannel, linkedChannel), [linkedChannel]);
  useEffect(() => writeStorage(STORAGE_KEYS.linkedPlaylists, linkedChannelPlaylists), [linkedChannelPlaylists]);

  const buildCloudPayload = useCallback(
    () => ({
      history: history.slice(0, 60),
      watchLater,
      likedVideos: likedVideos.slice(0, 80),
      customPlaylists,
      savedPlaylists,
      subscriptions,
      linkedChannel,
      linkedChannelPlaylists,
    }),
    [
      history,
      watchLater,
      likedVideos,
      customPlaylists,
      savedPlaylists,
      subscriptions,
      linkedChannel,
      linkedChannelPlaylists,
    ]
  );

  const buildCloudPayloadRef = useRef(buildCloudPayload);
  buildCloudPayloadRef.current = buildCloudPayload;

  const applyCloudData = useCallback((data: any) => {
    if (!data || typeof data !== 'object') return;
    skipNextAutoSyncRef.current = true;
    if (Array.isArray(data.history)) setHistory(data.history);
    if (Array.isArray(data.watchLater)) setWatchLater(data.watchLater);
    if (Array.isArray(data.likedVideos)) setLikedVideos(data.likedVideos);
    if (Array.isArray(data.customPlaylists)) setCustomPlaylists(data.customPlaylists);
    if (Array.isArray(data.savedPlaylists)) setSavedPlaylists(data.savedPlaylists);
    if (Array.isArray(data.subscriptions)) setSubscriptions(data.subscriptions);
    if (data.linkedChannel) setLinkedChannel(data.linkedChannel);
    if (Array.isArray(data.linkedChannelPlaylists)) setLinkedChannelPlaylists(data.linkedChannelPlaylists);
  }, []);

  const syncCloudNow = useCallback(async () => {
    if (!cloudAccount?.token) return;
    setCloudSyncing(true);
    try {
      const res = await api.cloudSaveSync(cloudAccount.token, buildCloudPayload());
      setCloudAccount((prev) => (prev ? { ...prev, lastSyncedAt: res.updatedAt } : prev));
      showToast('Đã đồng bộ dữ liệu lên YTube Cloud');
    } catch (err: any) {
      showToast(err?.message || 'Lỗi đồng bộ đám mây');
    } finally {
      setCloudSyncing(false);
    }
  }, [cloudAccount?.token, buildCloudPayload, showToast]);

  const loginCloudAccount = useCallback(
    async (email: string, password: string, displayName?: string): Promise<boolean> => {
      setCloudSyncing(true);
      try {
        const res = await api.cloudAuth(email, password, displayName);
        const acc: CloudAccount = {
          email: res.account.email,
          displayName: res.account.displayName,
          token: res.token,
          lastSyncedAt: res.data?.updatedAt || Date.now(),
        };
        setCloudAccount(acc);
        setSettings((prev) => ({ ...prev, displayName: res.account.displayName }));

        if (res.data) {
          applyCloudData(res.data);
          showToast(`Đăng nhập thành công! Đã tải dữ liệu của ${res.account.email}`);
        } else {
          // Brand new account: push current local library up to cloud immediately
          await api.cloudSaveSync(res.token, buildCloudPayload()).catch(() => {});
          showToast(
            res.isNew
              ? `Đã tạo tài khoản & đồng bộ lên đám mây (${res.account.email})`
              : `Đăng nhập thành công (${res.account.email})`
          );
        }
        return true;
      } catch (err: any) {
        showToast(err?.message || 'Đăng nhập không thành công');
        return false;
      } finally {
        setCloudSyncing(false);
      }
    },
    [applyCloudData, buildCloudPayload, showToast]
  );

  const logoutCloudAccount = useCallback(() => {
    if (cloudAccount?.token) {
      api.cloudLogout(cloudAccount.token);
    }
    setCloudAccount(null);
    showToast('Đã đăng xuất tài khoản đồng bộ');
  }, [cloudAccount?.token, showToast]);

  // Pull latest cloud state on initial app open when signed in
  useEffect(() => {
    if (!cloudAccount?.token) return;
    api
      .cloudGetSync(cloudAccount.token)
      .then((res) => {
        if (res.data && (!cloudAccount.lastSyncedAt || (res.data.updatedAt || 0) > cloudAccount.lastSyncedAt)) {
          applyCloudData(res.data);
          setCloudAccount((prev) =>
            prev ? { ...prev, lastSyncedAt: res.data.updatedAt || Date.now() } : prev
          );
        }
      })
      .catch(() => {});
  }, []);

  // Auto-sync to Cloudflare KV (debounced 2.5s) whenever user modifies playlists/library
  useEffect(() => {
    if (!cloudAccount?.token) return;
    if (skipNextAutoSyncRef.current) {
      skipNextAutoSyncRef.current = false;
      return;
    }
    if (cloudSyncTimerRef.current) window.clearTimeout(cloudSyncTimerRef.current);
    cloudSyncTimerRef.current = window.setTimeout(() => {
      api
        .cloudSaveSync(cloudAccount.token, buildCloudPayload())
        .then((res) => {
          setCloudAccount((prev) => (prev ? { ...prev, lastSyncedAt: res.updatedAt } : prev));
        })
        .catch(() => {});
    }, 2500);
    return () => {
      if (cloudSyncTimerRef.current) window.clearTimeout(cloudSyncTimerRef.current);
    };
  }, [
    cloudAccount?.token,
    customPlaylists,
    savedPlaylists,
    watchLater,
    likedVideos,
    subscriptions,
    linkedChannel,
    linkedChannelPlaylists,
  ]);

  const connectYouTubeHandle = useCallback(
    async (handleOrUrl: string): Promise<boolean> => {
      if (!handleOrUrl.trim()) {
        showToast('Vui lòng nhập @handle hoặc link kênh YouTube');
        return false;
      }
      setLinkingChannel(true);
      try {
        const res = await api.getChannelPlaylistsByHandle(handleOrUrl.trim(), settings.region);
        setLinkedChannel(res.channel);
        setLinkedChannelPlaylists(res.playlists);
        if (!cloudAccount && !googleAuth.user && res.channel.name) {
          setSettings((prev) => ({ ...prev, displayName: res.channel.name }));
        }
        showToast(
          `Đã liên kết kênh ${res.channel.name} (${res.playlists.length} playlist công khai)`
        );
        return true;
      } catch (err: any) {
        showToast(err?.message || 'Không tìm thấy kênh YouTube');
        return false;
      } finally {
        setLinkingChannel(false);
      }
    },
    [settings.region, cloudAccount, googleAuth.user, showToast]
  );

  const refreshLinkedChannel = useCallback(async () => {
    if (!linkedChannel) return;
    await connectYouTubeHandle(linkedChannel.id || linkedChannel.handle);
  }, [linkedChannel, connectYouTubeHandle]);

  const disconnectYouTubeHandle = useCallback(() => {
    setLinkedChannel(null);
    setLinkedChannelPlaylists([]);
    showToast('Đã hủy liên kết kênh YouTube');
  }, [showToast]);

  const legacyClientId = '1005270572984-5v6icato6m19qu3fs8ur7umh9a3mfp6e.apps.googleusercontent.com';
  const storedClientId =
    settings.googleClientId && settings.googleClientId.trim() !== legacyClientId
      ? settings.googleClientId
      : '';
  const effectiveGoogleClientId = (storedClientId || getDefaultGoogleClientId()).trim();
  const isGoogleTokenValid = Boolean(
    googleAuth.accessToken && googleAuth.expiresAt > Date.now() + 30_000
  );

  const registerSessionWithBridge = useCallback(
    async (token: string, expiresAt: number, playlistsOverride?: PlaylistItem[], lastSyncedAt?: number | null) => {
      try {
        const res = await api.registerGoogleSession({
          accessToken: token,
          expiresAt,
          googlePlaylists: playlistsOverride,
          lastSyncedAt: lastSyncedAt ?? Date.now(),
          clientBridgeToken: googleAuthRef.current.bridgeToken,
          library: buildCloudPayloadRef.current(),
        });
        if (res?.bridgeToken) {
          setGoogleAuth((prev) => ({
            ...prev,
            bridgeToken: res.bridgeToken,
            user: res.user || prev.user,
            expiresAt: Math.max(prev.expiresAt, res.expiresAt || 0),
          }));
        }
      } catch {
        // Ignore bridge errors silently so local auth never fails
      }
    },
    []
  );

  const pullGoogleSessionFromBridge = useCallback(
    async (force = false): Promise<string | null> => {
      const bridgeToken = googleAuthRef.current.bridgeToken;
      if (!bridgeToken) return null;

      if (!force && Date.now() - lastBridgePullAtRef.current < 5000) {
        const cur = googleAuthRef.current;
        return cur.accessToken && cur.expiresAt > Date.now() + 30_000 ? cur.accessToken : null;
      }

      if (bridgePullPromiseRef.current) {
        return bridgePullPromiseRef.current;
      }

      const promise = (async () => {
        lastBridgePullAtRef.current = Date.now();
        try {
          const res = await api.pullGoogleSession(bridgeToken);
          const cur = googleAuthRef.current;
          const serverTokenValid = Boolean(
            res.accessToken && res.expiresAt > Date.now() + 30_000
          );
          const localValid = Boolean(cur.accessToken && cur.expiresAt > Date.now() + 30_000);
          const shouldAdoptToken =
            serverTokenValid && (!localValid || res.expiresAt > cur.expiresAt);

          setGoogleAuth((prev) => ({
            ...prev,
            user: res.user || prev.user,
            accessToken: shouldAdoptToken ? res.accessToken : prev.accessToken,
            expiresAt: shouldAdoptToken ? res.expiresAt : prev.expiresAt,
            lastSyncedAt:
              res.lastSyncedAt && (!prev.lastSyncedAt || res.lastSyncedAt > prev.lastSyncedAt)
                ? res.lastSyncedAt
                : prev.lastSyncedAt,
          }));

          if (shouldAdoptToken) {
            setGoogleSyncError(null);
          }

          if (
            Array.isArray(res.googlePlaylists) &&
            res.googlePlaylists.length > 0 &&
            (!cur.lastSyncedAt || (res.lastSyncedAt || 0) >= cur.lastSyncedAt)
          ) {
            skipNextBridgePushRef.current = true;
            setGooglePlaylists(res.googlePlaylists);
          }

          if (res.library && (!cur.lastSyncedAt || (res.library.updatedAt || 0) > cur.lastSyncedAt)) {
            skipNextBridgePushRef.current = true;
            applyCloudData(res.library);
          }

          if (shouldAdoptToken) return res.accessToken;
          return localValid ? cur.accessToken : null;
        } catch (err: any) {
          // Only drop bridgeToken if explicitly rejected with 401
          if (String(err?.message || '').includes('hết hạn') || String(err?.message || '').includes('401')) {
            setGoogleAuth((prev) => ({ ...prev, bridgeToken: undefined }));
          }
          return null;
        } finally {
          bridgePullPromiseRef.current = null;
        }
      })();

      bridgePullPromiseRef.current = promise;
      return promise;
    },
    [applyCloudData]
  );

  const ensureValidGoogleToken = useCallback(async (): Promise<string | null> => {
    const cur = googleAuthRef.current;
    if (cur.accessToken && cur.expiresAt > Date.now() + 60_000) {
      return cur.accessToken;
    }

    if (tokenRefreshPromiseRef.current) {
      return tokenRefreshPromiseRef.current;
    }

    const promise = (async () => {
      try {
        // 1. Check Cloudflare KV session bridge first (shares live login between Web & App Web)
        const bridged = await pullGoogleSessionFromBridge(true);
        if (bridged) return bridged;

        // 2. Try silent prompt=none iframe refresh if we know user's email
        const email = googleAuthRef.current.user?.email;
        if (email && effectiveGoogleClientId) {
          const silent = await trySilentGoogleRefresh(effectiveGoogleClientId, email);
          if (silent?.accessToken) {
            const newExpiresAt = Date.now() + silent.expiresIn * 1000;
            setGoogleAuth((prev) => ({
              ...prev,
              accessToken: silent.accessToken,
              expiresAt: newExpiresAt,
            }));
            setGoogleSyncError(null);
            await registerSessionWithBridge(silent.accessToken, newExpiresAt);
            return silent.accessToken;
          }
        }
        return null;
      } finally {
        tokenRefreshPromiseRef.current = null;
      }
    })();

    tokenRefreshPromiseRef.current = promise;
    return promise;
  }, [effectiveGoogleClientId, pullGoogleSessionFromBridge, registerSessionWithBridge]);

  const signInWithGoogle = useCallback(
    (overrideClientId?: string) => {
      const cid = (overrideClientId || effectiveGoogleClientId).trim();
      if (!cid) {
        showToast('Vui lòng nhập Google OAuth Client ID trước khi đăng nhập');
        return;
      }
      if (overrideClientId && overrideClientId.trim() !== settings.googleClientId) {
        setSettings((prev) => ({ ...prev, googleClientId: overrideClientId.trim() }));
      }
      try {
        startGoogleOAuthRedirect(cid, {
          loginHint: googleAuthRef.current.user?.email,
        });
      } catch (err: any) {
        showToast(err?.message || 'Không thể mở trang đăng nhập Google');
      }
    },
    [effectiveGoogleClientId, settings.googleClientId, showToast]
  );

  const syncYouTubeAccount = useCallback(
    async (tokenOverride?: string, expiresAtOverride?: number, allowRetry = true) => {
      let token = tokenOverride || (await ensureValidGoogleToken()) || '';
      if (!token) {
        if (googleAuthRef.current.user?.email) {
          signInWithGoogle();
        } else {
          showToast('Vui lòng đăng nhập Google để đồng bộ YouTube');
        }
        return;
      }
      setSyncingGoogle(true);
      setGoogleSyncError(null);

      try {
        // Step 1: Fetch Google profile FIRST and persist immediately so login ALWAYS sticks
        let profile = googleAuthRef.current.user;
        try {
          profile = await fetchGoogleUserProfile(token);
        } catch (profileErr: any) {
          if (profileErr?.message === 'TOKEN_EXPIRED') {
            throw profileErr;
          }
        }

        const effectiveExp = expiresAtOverride || googleAuthRef.current.expiresAt || Date.now() + 3500_000;
        if (profile) {
          setGoogleAuth((prev) => ({
            ...prev,
            accessToken: token,
            expiresAt: effectiveExp,
            user: profile,
          }));
          if (profile.name) {
            setSettings((prev) => ({ ...prev, displayName: profile!.name }));
          }
        }

        // Step 2: Fetch YouTube Playlists, Subscriptions, Liked Videos independently
        let playlistErrMsg: string | null = null;
        const [ytPlaylists, ytSubs, ytLiked] = await Promise.all([
          fetchMyYouTubePlaylists(token).catch((e: any) => {
            if (e?.message === 'TOKEN_EXPIRED') throw e;
            playlistErrMsg = e?.message || 'Không thể tải playlist từ YouTube Data API v3';
            return null;
          }),
          fetchMySubscriptions(token).catch(() => [] as SubscribedChannel[]),
          fetchMyLikedVideos(token).catch(() => [] as VideoItem[]),
        ]);

        if (ytPlaylists !== null) {
          setGooglePlaylists(ytPlaylists);
        }

        if (ytSubs.length > 0) {
          setSubscriptions((prev) => {
            const existingIds = new Set(ytSubs.map((s) => s.id));
            return [...ytSubs, ...prev.filter((p) => !existingIds.has(p.id))];
          });
        }

        if (ytLiked.length > 0) {
          setLikedVideos((prev) => {
            const existingIds = new Set(ytLiked.map((v) => v.id));
            return [...ytLiked, ...prev.filter((p) => !existingIds.has(p.id))].slice(0, 100);
          });
        }

        const now = Date.now();
        setGoogleAuth((prev) => ({
          ...prev,
          accessToken: token,
          expiresAt: effectiveExp,
          user: profile || prev.user,
          lastSyncedAt: ytPlaylists !== null ? now : prev.lastSyncedAt,
        }));

        // Register/update shared session bridge in Cloudflare KV so Web & App Web stay logged in together
        await registerSessionWithBridge(
          token,
          effectiveExp,
          ytPlaylists ?? undefined,
          ytPlaylists !== null ? now : googleAuthRef.current.lastSyncedAt
        );

        if (playlistErrMsg) {
          setGoogleSyncError(playlistErrMsg);
          showToast('Đã đăng nhập Google nhưng chưa đọc được Playlist YouTube — xem chi tiết trong tab Tôi');
        } else {
          const count = ytPlaylists?.length || 0;
          showToast(
            `Đã đồng bộ ${count} playlist${ytSubs.length ? `, ${ytSubs.length} kênh` : ''} từ YouTube`
          );
        }
      } catch (err: any) {
        if (err?.message === 'TOKEN_EXPIRED') {
          setGoogleAuth((prev) => ({ ...prev, accessToken: '', expiresAt: 0 }));
          if (allowRetry) {
            const renewed = await ensureValidGoogleToken();
            if (renewed && renewed !== token) {
              setSyncingGoogle(false);
              await syncYouTubeAccount(renewed, googleAuthRef.current.expiresAt, false);
              return;
            }
          }
          // Keep user & playlists logged in cleanly without a jarring error box
          setGoogleSyncError(null);
          if (googleAuthRef.current.user?.email) {
            setSyncingGoogle(false);
            signInWithGoogle();
            return;
          }
          showToast('Vui lòng đăng nhập lại Google để đồng bộ YouTube');
        } else {
          setGoogleSyncError(err?.message || 'Không thể kết nối tới Google API');
          showToast(`Lỗi kết nối Google: ${err?.message || 'Không xác định'}`);
        }
      } finally {
        setSyncingGoogle(false);
      }
    },
    [ensureValidGoogleToken, registerSessionWithBridge, signInWithGoogle, showToast]
  );

  // Automatically consume Google OAuth #access_token redirect on page load
  useEffect(() => {
    const oauthResult = consumeGoogleOAuthHash();
    if (!oauthResult) return;

    setActiveTabState('profile');

    if (oauthResult.error || !oauthResult.accessToken) {
      const errMsg = `Đăng nhập Google không thành công (${oauthResult.error || 'thiếu token'})`;
      setGoogleSyncError(errMsg);
      if (oauthResult.error !== 'access_denied') {
        showToast(errMsg);
      }
      return;
    }

    const expiresAt = Date.now() + oauthResult.expiresIn * 1000;
    setGoogleAuth((prev) => ({
      ...prev,
      accessToken: oauthResult.accessToken,
      expiresAt,
    }));
    setGoogleSyncError(null);
    showToast('Đang đồng bộ Playlist & tài khoản YouTube...');
    syncYouTubeAccount(oauthResult.accessToken, expiresAt, false);
  }, []);

  // Keep Google session synced & alive across Web (Safari) <-> App Web (PWA) on open, focus, and interval
  useEffect(() => {
    const maintainSession = async () => {
      const cur = googleAuthRef.current;
      if (!cur.user?.email && !cur.bridgeToken) return;
      if (!cur.accessToken || cur.expiresAt < Date.now() + 8 * 60_000) {
        await ensureValidGoogleToken();
      } else if (cur.bridgeToken) {
        await pullGoogleSessionFromBridge(false);
      }
    };

    maintainSession();

    const onVisibilityOrFocus = () => {
      if (document.visibilityState === 'hidden') return;
      maintainSession();
    };

    window.addEventListener('focus', onVisibilityOrFocus);
    document.addEventListener('visibilitychange', onVisibilityOrFocus);
    const intervalId = window.setInterval(maintainSession, 10 * 60_000);

    return () => {
      window.removeEventListener('focus', onVisibilityOrFocus);
      document.removeEventListener('visibilitychange', onVisibilityOrFocus);
      window.clearInterval(intervalId);
    };
  }, [pullGoogleSessionFromBridge, ensureValidGoogleToken]);

  // Push playlist/subscription edits to Google bridge KV ONLY when user actually modifies them
  useEffect(() => {
    const bridgeToken = googleAuthRef.current.bridgeToken;
    if (!bridgeToken) return;

    const sig = JSON.stringify({
      gp: googlePlaylists.map((p) => `${p.id}:${p.videoCountText}`),
      cp: customPlaylists.map((p) => `${p.id}:${p.name}:${p.videos.length}`),
      sp: savedPlaylists.map((p) => p.id),
      sub: subscriptions.map((s) => s.id),
    });

    if (skipNextBridgePushRef.current) {
      skipNextBridgePushRef.current = false;
      lastBridgePushSigRef.current = sig;
      return;
    }

    if (sig === lastBridgePushSigRef.current) return;

    if (googleBridgeSyncTimerRef.current) window.clearTimeout(googleBridgeSyncTimerRef.current);
    googleBridgeSyncTimerRef.current = window.setTimeout(() => {
      lastBridgePushSigRef.current = sig;
      api.updateGoogleSessionPlaylists(bridgeToken, {
        googlePlaylists,
        lastSyncedAt: googleAuthRef.current.lastSyncedAt,
        library: buildCloudPayloadRef.current(),
      });
    }, 3000);
    return () => {
      if (googleBridgeSyncTimerRef.current) window.clearTimeout(googleBridgeSyncTimerRef.current);
    };
  }, [
    googleAuth.bridgeToken,
    googlePlaylists,
    customPlaylists,
    savedPlaylists,
    subscriptions,
  ]);

  const signOutGoogle = useCallback(() => {
    const bt = googleAuthRef.current.bridgeToken;
    if (bt) {
      api.logoutGoogleSession(bt);
    }
    setGoogleAuth({ accessToken: '', expiresAt: 0, user: null, lastSyncedAt: null, bridgeToken: undefined });
    setGooglePlaylists([]);
    setGoogleSyncError(null);
    showToast('Đã đăng xuất tài khoản Google');
  }, [showToast]);

  const createGoogleYouTubePlaylist = useCallback(
    async (
      title: string,
      description = '',
      privacy: 'private' | 'unlisted' | 'public' = 'private',
      initialVideo?: VideoItem
    ): Promise<PlaylistItem | null> => {
      const token = await ensureValidGoogleToken();
      if (!token) {
        if (googleAuthRef.current.user?.email) {
          showToast('Đang xác thực lại Google để tạo playlist...');
          signInWithGoogle();
        } else {
          showToast('Vui lòng đăng nhập Google để tạo playlist trên YouTube');
        }
        return null;
      }
      try {
        const created = await createYouTubeAccountPlaylist(
          token,
          title,
          description,
          privacy
        );
        if (initialVideo) {
          await addVideoToYouTubeAccountPlaylist(
            token,
            created.id,
            initialVideo.id
          );
          created.thumbnail = initialVideo.thumbnail;
          created.videoCountText = '1 video';
        }
        setGooglePlaylists((prev) => [created, ...prev]);
        showToast(`Đã tạo playlist "${created.title}" trên YouTube`);
        return created;
      } catch (err: any) {
        showToast(`Không tạo được playlist YouTube: ${err?.message || 'Lỗi API'}`);
        return null;
      }
    },
    [ensureValidGoogleToken, signInWithGoogle, showToast]
  );

  const updateGooglePlaylistCount = useCallback((playlistId: string, playableCount: number) => {
    setGooglePlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId ? { ...pl, videoCountText: `${playableCount} video` } : pl
      )
    );
  }, []);

  const addVideoToGooglePlaylist = useCallback(
    async (playlistId: string, video: VideoItem): Promise<boolean> => {
      const token = await ensureValidGoogleToken();
      if (!token) {
        if (googleAuthRef.current.user?.email) {
          showToast('Đang xác thực lại Google để thêm bài...');
          signInWithGoogle();
        } else {
          showToast('Vui lòng đăng nhập Google để thêm bài vào YouTube');
        }
        return false;
      }
      try {
        await addVideoToYouTubeAccountPlaylist(token, playlistId, video.id);
        setGooglePlaylists((prev) =>
          prev.map((pl) => {
            if (pl.id !== playlistId) return pl;
            const currentCount = parseInt(pl.videoCountText, 10);
            return {
              ...pl,
              thumbnail: pl.thumbnail || video.thumbnail,
              videoCountText: Number.isNaN(currentCount)
                ? pl.videoCountText
                : `${currentCount + 1} video`,
            };
          })
        );
        const plName = googlePlaylists.find((p) => p.id === playlistId)?.title || 'YouTube';
        showToast(`Đã thêm vào playlist YouTube "${plName}"`);
        return true;
      } catch (err: any) {
        showToast(`Không thể thêm vào YouTube: ${err?.message || 'Lỗi API'}`);
        return false;
      }
    },
    [ensureValidGoogleToken, googlePlaylists, signInWithGoogle, showToast]
  );

  const removeVideoFromGooglePlaylist = useCallback(
    async (playlistId: string, video: VideoItem): Promise<boolean> => {
      const token = await ensureValidGoogleToken();
      if (!token) {
        if (googleAuthRef.current.user?.email) {
          showToast('Đang xác thực lại Google để xóa video...');
          signInWithGoogle();
        } else {
          showToast('Vui lòng đăng nhập Google để xóa video khỏi YouTube');
        }
        return false;
      }
      try {
        await removeVideoFromYouTubeAccountPlaylist(
          token,
          playlistId,
          video.id,
          video.playlistItemId
        );
        setGooglePlaylists((prev) =>
          prev.map((pl) => {
            if (pl.id !== playlistId) return pl;
            const currentCount = parseInt(pl.videoCountText, 10);
            return {
              ...pl,
              videoCountText:
                Number.isNaN(currentCount) || currentCount <= 0
                  ? pl.videoCountText
                  : `${currentCount - 1} video`,
            };
          })
        );
        showToast('Đã xóa video khỏi playlist YouTube');
        return true;
      } catch (err: any) {
        showToast(`Không thể xóa video khỏi YouTube: ${err?.message || 'Lỗi API'}`);
        return false;
      }
    },
    [ensureValidGoogleToken, signInWithGoogle, showToast]
  );

  const deleteGoogleYouTubePlaylist = useCallback(
    async (playlistId: string): Promise<boolean> => {
      const token = await ensureValidGoogleToken();
      if (!token) {
        if (googleAuthRef.current.user?.email) {
          showToast('Đang xác thực lại Google để xóa playlist...');
          signInWithGoogle();
        } else {
          showToast('Vui lòng đăng nhập Google để xóa playlist trên YouTube');
        }
        return false;
      }
      try {
        await deleteYouTubeAccountPlaylist(token, playlistId);
        setGooglePlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
        setSavedPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
        try {
          localStorage.removeItem(`ytube_pl_cache_${playlistId}`);
        } catch {
          // ignore
        }
        showToast('Đã xóa playlist khỏi YouTube');
        return true;
      } catch (err: any) {
        showToast(`Không thể xóa playlist YouTube: ${err?.message || 'Lỗi API'}`);
        return false;
      }
    },
    [ensureValidGoogleToken, signInWithGoogle, showToast]
  );

  const setActiveTab = useCallback((tab: MainTab) => {
    setActiveTabState(tab);
    setSubRoute(null);
  }, []);

  const openChannel = useCallback(
    (channelId: string, channelName?: string, channelAvatar?: string) => {
      if (!channelId) {
        showToast('Không có ID kênh cho video này');
        return;
      }
      setPlayerMinimized(true);
      setSubRoute({ type: 'channel', channelId, channelName, channelAvatar });
    },
    [showToast]
  );

  const openPlaylist = useCallback((playlistId: string, isCustom = false, title?: string) => {
    setPlayerMinimized(true);
    setSubRoute({ type: 'playlist', playlistId, isCustom, title });
  }, []);

  const recordWatchProgress = useCallback(
    (video: VideoItem, progressSeconds: number, durationSeconds: number) => {
      setHistory((prev) => {
        const existing = prev.find((h) => h.video.id === video.id);
        const dur = durationSeconds || video.durationSeconds || existing?.durationSeconds || 300;
        const entry: WatchHistoryEntry = {
          video,
          watchedAt: Date.now(),
          progressSeconds: Math.min(progressSeconds, dur),
          durationSeconds: dur,
        };
        return [entry, ...prev.filter((h) => h.video.id !== video.id)].slice(0, 100);
      });
    },
    []
  );

  const clearPendingStartSeconds = useCallback(() => {
    setPendingStartSeconds(null);
  }, []);

  const playVideo = useCallback(
    (video: VideoItem, newQueue?: VideoItem[], startIndex?: number, startAtSeconds?: number) => {
      updateMediaSessionMetadata(video);
      const explicitStart =
        typeof startAtSeconds === 'number' && startAtSeconds > 0
          ? Math.floor(startAtSeconds)
          : null;

      // Compute startSeconds synchronously so we can fire YT.Player.loadVideoById
      // directly inside this user tap event stack (crucial for iOS Safari autoplay!).
      let startSec = explicitStart ?? 0;
      if (explicitStart === null) {
        const histEntry = history.find((h) => h.video.id === video.id);
        if (
          histEntry &&
          histEntry.progressSeconds > 15 &&
          histEntry.durationSeconds > 60 &&
          histEntry.progressSeconds < histEntry.durationSeconds - 20
        ) {
          startSec = Math.floor(histEntry.progressSeconds);
        }
      }

      playerBridge.loadAndPlaySync(video.id, startSec);
      setPendingStartSeconds(explicitStart);
      setActiveVideo(video);
      setPlayerMinimized(false);
      if (newQueue && newQueue.length > 0) {
        setQueue(newQueue);
        const idx =
          typeof startIndex === 'number'
            ? startIndex
            : Math.max(
                0,
                newQueue.findIndex((v) => v.id === video.id)
              );
        setQueueIndex(idx);
      } else {
        setQueue((prev) => {
          const idx = prev.findIndex((v) => v.id === video.id);
          if (idx >= 0) {
            setQueueIndex(idx);
            return prev;
          }
          setQueueIndex(0);
          return [video, ...prev.slice(0, 29)];
        });
      }
      // Record immediately in watch history (preserve existing progress if any)
      setHistory((prev) => {
        const existing = prev.find((h) => h.video.id === video.id);
        const entry: WatchHistoryEntry = {
          video,
          watchedAt: Date.now(),
          progressSeconds: existing?.progressSeconds || 5,
          durationSeconds: video.durationSeconds || existing?.durationSeconds || 300,
        };
        return [entry, ...prev.filter((h) => h.video.id !== video.id)].slice(0, 100);
      });
    },
    [history]
  );

  const addToQueue = useCallback(
    (video: VideoItem) => {
      setQueue((prev) => {
        if (prev.some((v) => v.id === video.id)) return prev;
        return [...prev, video];
      });
      showToast('Đã thêm vào hàng chờ phát');
    },
    [showToast]
  );

  const appendVideosToQueue = useCallback(
    (videos: VideoItem[]) => {
      let addedCount = 0;
      setQueue((prev) => {
        const existing = new Set(prev.map((v) => v.id));
        const toAdd = videos.filter((v) => !existing.has(v.id));
        addedCount = toAdd.length;
        return toAdd.length > 0 ? [...prev, ...toAdd] : prev;
      });
      if (addedCount > 0) {
        showToast(`Đã thêm ${addedCount} bài vào danh sách phát`);
      } else {
        showToast('Tất cả bài gợi ý đã có trong danh sách');
      }
    },
    [showToast]
  );

  const removeFromQueue = useCallback(
    (indicesToRemove: number[]) => {
      if (indicesToRemove.length === 0) return;
      const removeSet = new Set(indicesToRemove);
      setQueue((prev) => {
        const currentItem = prev[queueIndex];
        const nextQueue = prev.filter((_, idx) => !removeSet.has(idx));
        if (nextQueue.length === 0) {
          setQueueIndex(0);
          return nextQueue;
        }
        const newIdx = currentItem ? nextQueue.findIndex((v) => v.id === currentItem.id) : -1;
        setQueueIndex(newIdx >= 0 ? newIdx : Math.min(queueIndex, nextQueue.length - 1));
        return nextQueue;
      });
      showToast(`Đã xóa ${indicesToRemove.length} bài khỏi danh sách`);
    },
    [queueIndex, showToast]
  );

  const moveQueueItem = useCallback(
    (fromIndex: number, toIndex: number) => {
      if (fromIndex === toIndex) return;
      setQueue((prev) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= prev.length ||
          toIndex >= prev.length
        ) {
          return prev;
        }
        const currentItem = prev[queueIndex];
        const updated = [...prev];
        const [moved] = updated.splice(fromIndex, 1);
        updated.splice(toIndex, 0, moved);
        if (currentItem) {
          const newIdx = updated.findIndex((v) => v.id === currentItem.id);
          if (newIdx >= 0) setQueueIndex(newIdx);
        }
        return updated;
      });
    },
    [queueIndex]
  );

  const playNext = useCallback(() => {
    if (queue.length === 0) return;
    if (repeatMode === 'one' && activeVideo) {
      setActiveVideo({ ...activeVideo });
      return;
    }
    let nextIdx = queueIndex + 1;
    if (shuffle && queue.length > 1) {
      nextIdx = Math.floor(Math.random() * queue.length);
      if (nextIdx === queueIndex) nextIdx = (queueIndex + 1) % queue.length;
    }
    if (nextIdx >= queue.length) {
      if (repeatMode === 'all') {
        nextIdx = 0;
      } else {
        return;
      }
    }
    setQueueIndex(nextIdx);
    const nextVid = queue[nextIdx];
    if (nextVid) {
      playerBridge.loadAndPlaySync(nextVid.id, 0);
      setActiveVideo(nextVid);
      recordWatchProgress(nextVid, 5, nextVid.durationSeconds || 300);
    }
  }, [queue, queueIndex, shuffle, repeatMode, activeVideo, recordWatchProgress]);

  const playPrev = useCallback(() => {
    if (queue.length === 0) return;
    const prevIdx = queueIndex > 0 ? queueIndex - 1 : queue.length - 1;
    setQueueIndex(prevIdx);
    const prevVid = queue[prevIdx];
    if (prevVid) {
      playerBridge.loadAndPlaySync(prevVid.id, 0);
      setActiveVideo(prevVid);
    }
  }, [queue, queueIndex]);

  const closePlayer = useCallback(() => {
    playerBridge.stopSync();
    stopBackgroundKeepAlive();
    updateMediaSessionMetadata(null);
    setActiveVideo(null);
    setPlayerMinimized(false);
  }, []);

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  }, []);

  const removeFromHistory = useCallback(
    (videoId: string) => {
      setHistory((prev) => prev.filter((h) => h.video.id !== videoId));
      showToast('Đã xóa khỏi lịch sử xem');
    },
    [showToast]
  );

  const clearHistory = useCallback(() => {
    setHistory([]);
    showToast('Đã xóa toàn bộ lịch sử xem');
  }, [showToast]);

  const seedInitialData = useCallback(
    (seedVideos: VideoItem[], recommended: VideoItem[]) => {
      const alreadySeeded = localStorage.getItem(STORAGE_KEYS.seeded);
      if (!alreadySeeded && seedVideos.length > 0) {
        const ratios = [0.26, 0.62, 0.4, 0.78, 0.15];
        const initialHistory: WatchHistoryEntry[] = seedVideos.map((v, i) => {
          const dur = v.durationSeconds || 300;
          return {
            video: v,
            watchedAt: Date.now() - i * 3600_000,
            progressSeconds: Math.round(dur * (ratios[i] || 0.35)),
            durationSeconds: dur,
          };
        });
        setHistory((prev) => (prev.length === 0 ? initialHistory : prev));
        setCustomPlaylists((prev) =>
          prev.map((pl) =>
            pl.id === 'custom_chill' && pl.videos.length === 0
              ? { ...pl, videos: seedVideos.slice(0, 3) }
              : pl
          )
        );
        // Update default subscription avatars if matched from live data
        const liveChannels = [...seedVideos, ...recommended];
        setSubscriptions((prev) =>
          prev.map((sub) => {
            const match = liveChannels.find(
              (v) =>
                (v.channelId && v.channelId === sub.id) ||
                v.channelName.toLowerCase().includes(sub.name.toLowerCase())
            );
            if (!match) return sub;
            return {
              ...sub,
              id: match.channelId || sub.id,
              avatar: match.channelAvatar || sub.avatar,
            };
          })
        );
        localStorage.setItem(STORAGE_KEYS.seeded, '1');
      }

      // Build fresh notifications from recommended videos
      const notifSource = recommended.slice(0, 6);
      setNotifications(
        notifSource.map((v, idx) => ({
          id: `notif_${v.id}`,
          title: v.title,
          channelName: v.channelName,
          channelAvatar: v.channelAvatar,
          thumbnail: v.thumbnail,
          video: v,
          timeText: v.publishedText || (idx === 0 ? '26 phút trước' : `${idx + 1} giờ trước`),
          read: readNotifIds.includes(`notif_${v.id}`),
        }))
      );
    },
    [readNotifIds]
  );

  const isWatchLater = useCallback(
    (videoId: string) => watchLater.some((v) => v.id === videoId),
    [watchLater]
  );

  const toggleWatchLater = useCallback(
    (video: VideoItem) => {
      setWatchLater((prev) => {
        const exists = prev.some((v) => v.id === video.id);
        showToast(exists ? 'Đã xóa khỏi Xem sau' : 'Đã lưu vào Xem sau');
        return exists ? prev.filter((v) => v.id !== video.id) : [video, ...prev];
      });
    },
    [showToast]
  );

  const isLiked = useCallback(
    (videoId: string) => likedVideos.some((v) => v.id === videoId),
    [likedVideos]
  );

  const toggleLike = useCallback(
    (video: VideoItem) => {
      setLikedVideos((prev) => {
        const exists = prev.some((v) => v.id === video.id);
        showToast(exists ? 'Đã bỏ thích video' : 'Đã thêm vào Video đã thích');
        return exists ? prev.filter((v) => v.id !== video.id) : [video, ...prev];
      });
    },
    [showToast]
  );

  const createPlaylist = useCallback(
    (name: string, description = '', initialVideo?: VideoItem) => {
      const pl: CustomPlaylist = {
        id: `pl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        description: description.trim(),
        createdAt: Date.now(),
        videos: initialVideo ? [initialVideo] : [],
      };
      setCustomPlaylists((prev) => [pl, ...prev]);
      showToast(`Đã tạo playlist "${pl.name}"`);
      return pl;
    },
    [showToast]
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      setCustomPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      showToast('Đã xóa playlist');
    },
    [showToast]
  );

  const renamePlaylist = useCallback(
    (playlistId: string, name: string, description = '') => {
      setCustomPlaylists((prev) =>
        prev.map((p) => (p.id === playlistId ? { ...p, name: name.trim(), description: description.trim() } : p))
      );
      showToast('Đã cập nhật playlist');
    },
    [showToast]
  );

  const toggleVideoInPlaylist = useCallback(
    (playlistId: string, video: VideoItem) => {
      setCustomPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          const exists = p.videos.some((v) => v.id === video.id);
          showToast(exists ? `Đã xóa khỏi "${p.name}"` : `Đã thêm vào "${p.name}"`);
          return {
            ...p,
            videos: exists ? p.videos.filter((v) => v.id !== video.id) : [video, ...p.videos],
          };
        })
      );
    },
    [showToast]
  );

  const isSavedPlaylist = useCallback(
    (playlistId: string) => savedPlaylists.some((p) => p.id === playlistId),
    [savedPlaylists]
  );

  const toggleSavePlaylist = useCallback(
    (playlist: PlaylistItem) => {
      setSavedPlaylists((prev) => {
        const exists = prev.some((p) => p.id === playlist.id);
        showToast(exists ? 'Đã bỏ lưu danh sách phát' : 'Đã lưu vào thư viện Playlist');
        return exists ? prev.filter((p) => p.id !== playlist.id) : [playlist, ...prev];
      });
    },
    [showToast]
  );

  const isSubscribed = useCallback(
    (channelId: string) => subscriptions.some((s) => s.id === channelId),
    [subscriptions]
  );

  const toggleSubscribe = useCallback(
    (channel: { id: string; name: string; avatar?: string; subscribersText?: string }) => {
      if (!channel.id) {
        showToast('Không thể đăng ký kênh này');
        return;
      }
      setSubscriptions((prev) => {
        const exists = prev.some((s) => s.id === channel.id);
        showToast(exists ? `Đã hủy đăng ký ${channel.name}` : `Đã đăng ký kênh ${channel.name}`);
        return exists
          ? prev.filter((s) => s.id !== channel.id)
          : [
              {
                id: channel.id,
                name: channel.name,
                avatar: channel.avatar || '',
                subscribersText: channel.subscribersText,
                subscribedAt: Date.now(),
              },
              ...prev,
            ];
      });
    },
    [showToast]
  );

  const addSearchHistory = useCallback((query: string) => {
    const q = query.trim();
    if (!q) return;
    setSearchHistory((prev) => [q, ...prev.filter((item) => item.toLowerCase() !== q.toLowerCase())].slice(0, 15));
  }, []);

  const removeSearchHistory = useCallback((query: string) => {
    setSearchHistory((prev) => prev.filter((item) => item !== query));
  }, []);

  const clearSearchHistory = useCallback(() => {
    setSearchHistory([]);
    showToast('Đã xóa lịch sử tìm kiếm');
  }, [showToast]);

  const markAllNotificationsRead = useCallback(() => {
    const ids = notifications.map((n) => n.id);
    setReadNotifIds((prev) => Array.from(new Set([...prev, ...ids])));
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, [notifications]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const updateSettings = useCallback((partial: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
  }, []);

  const exportUserData = useCallback(() => {
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        history,
        watchLater,
        likedVideos,
        customPlaylists,
        savedPlaylists,
        subscriptions,
        settings,
      },
      null,
      2
    );
  }, [history, watchLater, likedVideos, customPlaylists, savedPlaylists, subscriptions, settings]);

  const importUserData = useCallback(
    (jsonStr: string) => {
      try {
        const data = JSON.parse(jsonStr);
        if (Array.isArray(data.history)) setHistory(data.history);
        if (Array.isArray(data.watchLater)) setWatchLater(data.watchLater);
        if (Array.isArray(data.likedVideos)) setLikedVideos(data.likedVideos);
        if (Array.isArray(data.customPlaylists)) setCustomPlaylists(data.customPlaylists);
        if (Array.isArray(data.savedPlaylists)) setSavedPlaylists(data.savedPlaylists);
        if (Array.isArray(data.subscriptions)) setSubscriptions(data.subscriptions);
        if (data.settings) setSettings((prev) => ({ ...prev, ...data.settings }));
        showToast('Đã khôi phục dữ liệu thành công');
        return true;
      } catch {
        showToast('Tệp sao lưu không hợp lệ');
        return false;
      }
    },
    [showToast]
  );

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        activeCategory,
        setActiveCategory,
        subRoute,
        setSubRoute,
        openChannel,
        openPlaylist,
        activeVideo,
        pendingStartSeconds,
        clearPendingStartSeconds,
        playerMinimized,
        setPlayerMinimized,
        queue,
        queueIndex,
        shuffle,
        setShuffle,
        repeatMode,
        cycleRepeatMode,
        playVideo,
        addToQueue,
        appendVideosToQueue,
        removeFromQueue,
        moveQueueItem,
        playNext,
        playPrev,
        closePlayer,
        history,
        recordWatchProgress,
        removeFromHistory,
        clearHistory,
        seedInitialData,
        watchLater,
        isWatchLater,
        toggleWatchLater,
        likedVideos,
        isLiked,
        toggleLike,
        customPlaylists,
        createPlaylist,
        deletePlaylist,
        renamePlaylist,
        toggleVideoInPlaylist,
        savedPlaylists,
        isSavedPlaylist,
        toggleSavePlaylist,
        subscriptions,
        isSubscribed,
        toggleSubscribe,
        searchOpen,
        setSearchOpen,
        searchHistory,
        addSearchHistory,
        removeSearchHistory,
        clearSearchHistory,
        notificationsOpen,
        setNotificationsOpen,
        notifications,
        unreadCount,
        markAllNotificationsRead,
        menuVideo,
        setMenuVideo,
        saveModalVideo,
        setSaveModalVideo,
        toastMessage,
        showToast,
        cloudAccount,
        cloudSyncing,
        loginCloudAccount,
        logoutCloudAccount,
        syncCloudNow,
        linkedChannel,
        linkedChannelPlaylists,
        linkingChannel,
        connectYouTubeHandle,
        refreshLinkedChannel,
        disconnectYouTubeHandle,
        googleUser: googleAuth.user,
        googleAccessToken: isGoogleTokenValid ? googleAuth.accessToken : null,
        isGoogleTokenValid,
        googlePlaylists,
        syncingGoogle,
        googleSyncError,
        lastSyncedAt: googleAuth.lastSyncedAt,
        effectiveGoogleClientId,
        signInWithGoogle,
        signOutGoogle,
        ensureValidGoogleToken,
        syncYouTubeAccount,
        createGoogleYouTubePlaylist,
        addVideoToGooglePlaylist,
        removeVideoFromGooglePlaylist,
        deleteGoogleYouTubePlaylist,
        updateGooglePlaylistCount,
        settings,
        updateSettings,
        exportUserData,
        importUserData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
