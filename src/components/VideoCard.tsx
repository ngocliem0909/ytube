import React from 'react';
import { ListMusic, MoreVertical, Play, Radio } from 'lucide-react';
import type { PlaylistItem, VideoItem, WatchHistoryEntry } from '../types';
import { useApp } from '../store/AppContext';

export const ChannelAvatar: React.FC<{
  src?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
  onClick?: (e: React.MouseEvent) => void;
}> = ({ src, name, size = 'md', onClick }) => {
  const sizeClass =
    size === 'sm' ? 'w-7 h-7 text-xs' : size === 'lg' ? 'w-12 h-12 text-base' : 'w-10 h-10 text-sm';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`${sizeClass} shrink-0 rounded-full overflow-hidden bg-[#1e202a] ring-1 ring-white/10 flex items-center justify-center font-bold text-white/80 cursor-pointer`}
    >
      {src ? (
        <img src={src} alt={name} className="w-full h-full object-cover" loading="lazy" />
      ) : (
        <span className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#e52d27]/80 to-[#1d9bf0]/80 text-white">
          {name.slice(0, 1).toUpperCase()}
        </span>
      )}
    </button>
  );
};

/* Compact Watch History card matching the screenshot's "Video đã xem" shelf */
export const HistoryCard: React.FC<{
  entry: WatchHistoryEntry;
  queue?: VideoItem[];
}> = ({ entry, queue }) => {
  const { playVideo, setMenuVideo } = useApp();
  const { video, progressSeconds, durationSeconds } = entry;
  const pct =
    durationSeconds > 0
      ? Math.min(100, Math.max(8, Math.round((progressSeconds / durationSeconds) * 100)))
      : 30;

  return (
    <div className="shrink-0 w-[174px] sm:w-[214px] group">
      <div
        onClick={() => playVideo(video, queue)}
        className="relative aspect-video rounded-xl overflow-hidden bg-[#151720] ring-1 ring-white/[0.07] cursor-pointer"
      >
        <img
          src={video.thumbnail}
          alt={video.title}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        />
        {video.duration && (
          <span
            className={`absolute bottom-2 right-1.5 px-1.5 py-0.5 rounded text-[11px] font-semibold backdrop-blur-sm ${
              video.isLive ? 'bg-[#e52d27] text-white' : 'bg-black/80 text-white'
            }`}
          >
            {video.duration}
          </span>
        )}
        {/* Iconic Blue Watch Progress Bar at bottom of thumbnail */}
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/20">
          <div
            className="h-full bg-[#1d9bf0] rounded-r-full transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      <div className="flex items-start gap-1 mt-2">
        <button
          onClick={() => playVideo(video, queue)}
          className="flex-1 text-left text-[13px] font-medium text-[#eceef4] leading-[1.32] line-clamp-2 hover:text-white cursor-pointer"
        >
          {video.title}
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuVideo(video);
          }}
          className="shrink-0 p-1 -mr-1 text-[#7b8090] hover:text-white opacity-70 group-hover:opacity-100 cursor-pointer"
          aria-label="Tùy chọn"
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

/* Large Recommended / Feed Video Card matching screenshot's "Đề xuất cho bạn" */
export const FeaturedVideoCard: React.FC<{
  video: VideoItem;
  queue?: VideoItem[];
}> = ({ video, queue }) => {
  const { playVideo, setMenuVideo, openChannel } = useApp();
  const metaLine = [video.channelName, video.viewsText, video.publishedText]
    .filter(Boolean)
    .join(' • ');

  return (
    <article className="group flex flex-col">
      <div
        onClick={() => playVideo(video, queue)}
        className="relative aspect-video rounded-2xl overflow-hidden bg-[#151720] ring-1 ring-white/[0.08] cursor-pointer"
      >
        <img
          src={video.thumbnail}
          alt={video.title}
          loading="lazy"
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition flex items-center justify-center">
          <div className="w-11 h-11 rounded-full bg-black/65 backdrop-blur-md border border-white/20 flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition">
            <Play className="w-5 h-5 text-white fill-white ml-0.5" />
          </div>
        </div>
        {video.duration && (
          <span
            className={`absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md text-[11.5px] font-semibold backdrop-blur-md flex items-center gap-1 ${
              video.isLive
                ? 'bg-[#e52d27] text-white'
                : 'bg-black/80 text-white border border-white/10'
            }`}
          >
            {video.isLive && <Radio className="w-3 h-3 animate-pulse" />}
            {video.duration}
          </span>
        )}
      </div>

      <div className="flex items-start gap-3 mt-3 px-0.5">
        <ChannelAvatar
          src={video.channelAvatar}
          name={video.channelName}
          onClick={() => openChannel(video.channelId, video.channelName, video.channelAvatar)}
        />
        <div
          onClick={() => playVideo(video, queue)}
          className="flex-1 min-w-0 cursor-pointer"
        >
          <h3 className="text-[14.5px] font-semibold text-[#f5f5f7] leading-[1.35] line-clamp-2 group-hover:text-white">
            {video.title}
          </h3>
          <p className="text-[12.5px] text-[#8e929f] mt-1 truncate">{metaLine}</p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setMenuVideo(video);
          }}
          className="shrink-0 w-8 h-8 -mr-1 rounded-full flex items-center justify-center text-[#8e929f] hover:text-white hover:bg-white/10 transition cursor-pointer"
          aria-label="Tùy chọn video"
        >
          <MoreVertical className="w-[18px] h-[18px]" />
        </button>
      </div>
    </article>
  );
};

/* Horizontal Compact Row Card (for Related, Search Results, Playlist Tracks) */
export const CompactVideoRow: React.FC<{
  video: VideoItem;
  queue?: VideoItem[];
  index?: number;
  isPlaying?: boolean;
  onRemove?: () => void;
}> = ({ video, queue, index, isPlaying, onRemove }) => {
  const { playVideo, setMenuVideo } = useApp();

  return (
    <div
      className={`group flex items-start gap-3 p-2 rounded-xl transition cursor-pointer ${
        isPlaying
          ? 'bg-[#1d9bf0]/15 ring-1 ring-[#1d9bf0]/35'
          : 'hover:bg-white/[0.05]'
      }`}
      onClick={() => playVideo(video, queue, index)}
    >
      <div className="relative w-36 sm:w-40 aspect-video rounded-lg overflow-hidden bg-[#151720] shrink-0 ring-1 ring-white/[0.06]">
        <img
          src={video.thumbnail}
          alt={video.title}
          loading="lazy"
          className="w-full h-full object-cover"
        />
        {video.duration && (
          <span
            className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[10.5px] font-semibold ${
              video.isLive ? 'bg-[#e52d27] text-white' : 'bg-black/80 text-white'
            }`}
          >
            {video.duration}
          </span>
        )}
        {isPlaying && (
          <div className="absolute inset-0 bg-black/45 flex items-center justify-center">
            <span className="text-[11px] font-bold text-[#38a8ff] bg-black/75 px-2 py-0.5 rounded-full">
              Đang phát
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0 py-0.5">
        <h4 className="text-[13.5px] font-semibold text-[#f2f4f8] leading-[1.35] line-clamp-2">
          {video.title}
        </h4>
        <p className="text-[12px] text-[#8e929f] mt-1 truncate">{video.channelName}</p>
        <p className="text-[11.5px] text-[#757a88] mt-0.5 truncate">
          {[video.viewsText, video.publishedText].filter(Boolean).join(' • ')}
        </p>
      </div>

      <button
        onClick={(e) => {
          e.stopPropagation();
          if (onRemove) onRemove();
          else setMenuVideo(video);
        }}
        className="shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-[#8e929f] hover:text-white hover:bg-white/10 cursor-pointer"
        aria-label="Tùy chọn"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
    </div>
  );
};

/* Featured Playlist Card matching screenshot's "Danh sách phát nổi bật" */
export const PlaylistCard: React.FC<{
  playlist: PlaylistItem;
  isCustom?: boolean;
}> = ({ playlist, isCustom = false }) => {
  const { openPlaylist } = useApp();

  return (
    <div
      onClick={() => openPlaylist(playlist.id, isCustom, playlist.title)}
      className="shrink-0 w-[195px] sm:w-[235px] group cursor-pointer"
    >
      {/* Layered stacked card bar on top */}
      <div className="mx-3 h-1.5 rounded-t-lg bg-white/15 border-x border-t border-white/10" />
      <div className="relative aspect-video rounded-xl overflow-hidden bg-[#171923] ring-1 ring-white/[0.09]">
        {playlist.thumbnail ? (
          <img
            src={playlist.thumbnail}
            alt={playlist.title}
            loading="lazy"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1d9bf0]/25 to-[#e52d27]/20">
            <ListMusic className="w-9 h-9 text-white/60" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
        <div className="absolute bottom-2 right-2 flex items-center gap-1 px-2 py-0.5 rounded-md bg-black/75 backdrop-blur-md text-[11px] font-semibold text-white border border-white/10">
          <ListMusic className="w-3.5 h-3.5 text-[#38a8ff]" />
          <span>{playlist.videoCountText}</span>
        </div>
      </div>

      <h3 className="text-[13.5px] font-semibold text-[#f2f4f8] leading-snug line-clamp-2 mt-2 group-hover:text-white">
        {playlist.title}
      </h3>
      <p className="text-[12px] text-[#8e929f] mt-0.5 truncate">{playlist.channelName}</p>
    </div>
  );
};
