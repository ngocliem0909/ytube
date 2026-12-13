import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MoreVertical, Play } from 'lucide-react';
import type { VideoItem } from '../types';
import { useApp } from '../store/AppContext';

interface HeroCarouselProps {
  videos: VideoItem[];
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({ videos }) => {
  const { playVideo, setMenuVideo, openChannel } = useApp();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);

  useEffect(() => {
    if (videos.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % videos.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [videos.length, paused]);

  useEffect(() => {
    if (index >= videos.length && videos.length > 0) {
      setIndex(0);
    }
  }, [videos.length, index]);

  if (videos.length === 0) {
    return (
      <div className="space-y-3">
        <div className="w-full aspect-video rounded-2xl skeleton" />
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full skeleton shrink-0" />
          <div className="flex-1 space-y-2">
            <div className="h-4 w-3/4 rounded skeleton" />
            <div className="h-3 w-1/2 rounded skeleton" />
          </div>
        </div>
      </div>
    );
  }

  const current = videos[index] || videos[0];

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    setPaused(true);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 45) {
      if (diff > 0) setIndex((prev) => (prev + 1) % videos.length);
      else setIndex((prev) => (prev - 1 + videos.length) % videos.length);
    }
    touchStartX.current = null;
    setPaused(false);
  };

  const metaLine = [current.channelName, current.viewsText, current.publishedText]
    .filter(Boolean)
    .join(' • ');

  return (
    <section
      className="relative group"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Hero 16:9 Thumbnail Card */}
      <div
        onClick={() => playVideo(current, videos, index)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative w-full aspect-video lg:aspect-[21/9] rounded-2xl overflow-hidden bg-[#14161e] cursor-pointer shadow-2xl shadow-black/50 ring-1 ring-white/[0.08]"
      >
        <img
          src={current.thumbnail}
          alt={current.title}
          className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.02]"
        />

        {/* Subtle bottom vignette for crisp badge & dot readability */}
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/75 via-black/25 to-transparent pointer-events-none" />

        {/* Subtle center play button on hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
          <div className="w-14 h-14 rounded-full bg-black/60 backdrop-blur-md border border-white/20 flex items-center justify-center shadow-xl">
            <Play className="w-6 h-6 text-white fill-white ml-0.5" />
          </div>
        </div>

        {/* Desktop hover arrows */}
        {videos.length > 1 && (
          <>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIndex((prev) => (prev - 1 + videos.length) % videos.length);
              }}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/15 items-center justify-center text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
              aria-label="Slide trước"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                setIndex((prev) => (prev + 1) % videos.length);
              }}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/75 backdrop-blur-md border border-white/15 items-center justify-center text-white opacity-0 group-hover:opacity-100 transition cursor-pointer"
              aria-label="Slide tiếp theo"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Bottom-left Carousel Dots matching screenshot */}
        {videos.length > 1 && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute bottom-3 left-3.5 flex items-center gap-1.5 z-10"
          >
            {videos.map((v, i) => (
              <button
                key={v.id}
                onClick={() => setIndex(i)}
                aria-label={`Chuyển sang video nổi bật ${i + 1}`}
                className={`h-[6px] rounded-full transition-all duration-300 cursor-pointer ${
                  i === index
                    ? 'w-5 bg-[#1d9bf0] shadow-[0_0_8px_rgba(29,155,240,0.8)]'
                    : 'w-[6px] bg-white/60 hover:bg-white/90'
                }`}
              />
            ))}
          </div>
        )}

        {/* Bottom-right Duration / Live Badge */}
        {current.duration && (
          <span
            className={`absolute bottom-2.5 right-3 px-2 py-0.5 rounded-md text-[12px] font-semibold tracking-tight backdrop-blur-md ${
              current.isLive
                ? 'bg-[#e52d27] text-white'
                : 'bg-black/75 text-white border border-white/10'
            }`}
          >
            {current.duration}
          </span>
        )}
      </div>

      {/* Metadata Row directly beneath Hero Thumbnail */}
      <div className="flex items-start gap-3 mt-3 px-0.5">
        <button
          onClick={() => openChannel(current.channelId, current.channelName, current.channelAvatar)}
          className="shrink-0 w-10 h-10 rounded-full overflow-hidden bg-[#1e202a] ring-1 ring-white/10 cursor-pointer"
        >
          {current.channelAvatar ? (
            <img
              src={current.channelAvatar}
              alt={current.channelName}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm font-bold text-white/80 bg-gradient-to-br from-[#232736] to-[#13151d]">
              {current.channelName.slice(0, 1).toUpperCase()}
            </div>
          )}
        </button>

        <div
          onClick={() => playVideo(current, videos, index)}
          className="flex-1 min-w-0 cursor-pointer"
        >
          <h2 className="text-[15px] sm:text-[16px] font-semibold text-[#f5f5f7] leading-[1.32] line-clamp-2">
            {current.title}
          </h2>
          <p className="text-[12.5px] text-[#8e929f] mt-1 truncate">{metaLine}</p>
        </div>

        <button
          onClick={() => setMenuVideo(current)}
          className="shrink-0 w-8 h-8 -mr-1 rounded-full flex items-center justify-center text-[#9ba0ae] hover:text-white hover:bg-white/10 transition cursor-pointer"
          aria-label="Tùy chọn video"
        >
          <MoreVertical className="w-[18px] h-[18px]" />
        </button>
      </div>
    </section>
  );
};
