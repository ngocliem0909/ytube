export interface VideoItem {
  id: string;
  title: string;
  thumbnail: string;
  duration: string;
  durationSeconds: number;
  viewsText: string;
  publishedText: string;
  channelName: string;
  channelId: string;
  channelAvatar: string;
  isLive?: boolean;
  description?: string;
  playlistItemId?: string;
  publishedAt?: number;
}

export interface VideoDetail extends VideoItem {
  likesText: string;
  subscribersText: string;
  related: VideoItem[];
  keywords: string[];
}

export interface PlaylistItem {
  id: string;
  title: string;
  thumbnail: string;
  videoCountText: string;
  channelName: string;
  channelId: string;
  privacyStatus?: 'public' | 'private' | 'unlisted';
  fromGoogleAccount?: boolean;
}

export interface GoogleUserProfile {
  sub: string;
  name: string;
  email: string;
  picture: string;
}

export interface CloudAccount {
  email: string;
  displayName: string;
  token: string;
  lastSyncedAt: number | null;
}

export interface LinkedYouTubeChannel {
  id: string;
  name: string;
  handle: string;
  avatar: string;
  subscribersText: string;
}

export interface PlaylistDetail extends PlaylistItem {
  videos: VideoItem[];
}

export interface ChannelItem {
  id: string;
  name: string;
  avatar: string;
  subscribersText: string;
  description: string;
  banner?: string;
}

export interface ChannelDetail extends ChannelItem {
  videos: VideoItem[];
}

export interface WatchHistoryEntry {
  video: VideoItem;
  watchedAt: number;
  progressSeconds: number;
  durationSeconds: number;
}

export interface CustomPlaylist {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  videos: VideoItem[];
}

export interface SubscribedChannel {
  id: string;
  name: string;
  avatar: string;
  subscribersText?: string;
  subscribedAt: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  channelName: string;
  channelAvatar: string;
  thumbnail: string;
  video: VideoItem;
  timeText: string;
  read: boolean;
}

export interface UserSettings {
  displayName: string;
  region: 'VN' | 'US';
  autoplay: boolean;
  backgroundPlayback: boolean;
  defaultSpeed: number;
  youtubeApiKey: string;
  googleClientId: string;
}

export type MainTab = 'home' | 'subscriptions' | 'playlists' | 'profile';

export type CategorySlug =
  | 'home'
  | 'trending'
  | 'live'
  | 'movies'
  | 'music'
  | 'gaming'
  | 'sports'
  | 'tech'
  | 'podcast';

export interface HomeFeedResponse {
  hero: VideoItem[];
  seedHistory: VideoItem[];
  recommended: VideoItem[];
  featuredPlaylists: PlaylistItem[];
}
