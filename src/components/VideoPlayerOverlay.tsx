import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  ChevronDown,
  Clock,
  Compass,
  ExternalLink,
  EyeOff,
  Gauge,
  Headphones,
  Heart,
  ListMusic,
  ListPlus,
  Menu,
  Moon,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  RotateCcw,
  RotateCw,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { api } from '../api';
import { useApp } from '../store/AppContext';
import type { VideoDetail, VideoItem } from '../types';
import {
  bindMediaSessionHandlers,
  pauseBackgroundKeepAlive,
  startBackgroundKeepAlive,
  stopBackgroundKeepAlive,
  updateMediaSessionMetadata,
  updateMediaSessionPlaybackState,
  updateMediaSessionPosition,
} from '../utils/backgroundAudio';
import { playerBridge } from '../utils/playerBridge';
import { ChannelAvatar, CompactVideoRow } from './VideoCard';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<any> | null = null;
function loadYouTubeIframeAPI(): Promise<any> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (prev) prev();
      resolve(window.YT);
    };
    if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      document.head.appendChild(tag);
    }
  });
  return ytApiPromise;
}

// Eagerly preload YouTube IFrame API on app startup so the first video starts immediately
if (typeof window !== 'undefined') {
  loadYouTubeIframeAPI();
}

function parseTimestamp(str: string): number {
  const parts = str.split(':').map((n) => parseInt(n, 10));
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
}

const SPEED_OPTIONS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
const SLEEP_OPTIONS = [
  { label: 'Tắt hẹn giờ', mins: 0 },
  { label: '15 phút', mins: 15 },
  { label: '30 phút', mins: 30 },
  { label: '45 phút', mins: 45 },
  { label: '60 phút', mins: 60 },
  { label: '90 phút', mins: 90 },
];

export const VideoPlayerOverlay: React.FC = () => {
  const {
    activeVideo,
    pendingStartSeconds,
    clearPendingStartSeconds,
    playerMinimized,
    setPlayerMinimized,
    closePlayer,
    queue,
    queueIndex,
    playVideo,
    appendVideosToQueue,
    removeFromQueue,
    moveQueueItem,
    playNext,
    playPrev,
    shuffle,
    setShuffle,
    repeatMode,
    cycleRepeatMode,
    recordWatchProgress,
    history,
    isLiked,
    toggleLike,
    isWatchLater,
    toggleWatchLater,
    isSubscribed,
    toggleSubscribe,
    setSaveModalVideo,
    openChannel,
    showToast,
    settings,
    updateSettings,
  } = useApp();

  const [detail, setDetail] = useState<VideoDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [sideTab, setSideTab] = useState<'related' | 'queue'>('related');
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState(settings.defaultSpeed || 1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [sleepMinutes, setSleepMinutes] = useState(0);
  const [showSleepMenu, setShowSleepMenu] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [audioMode, setAudioMode] = useState(false);
  const [audioQueueOpen, setAudioQueueOpen] = useState(false);
  const [queueSelectMode, setQueueSelectMode] = useState(false);
  const [selectedQueueIndices, setSelectedQueueIndices] = useState<number[]>([]);
  const [draggingQueueIdx, setDraggingQueueIdx] = useState<number | null>(null);
  const [oledDimMode, setOledDimMode] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [controlsUnlocked, setControlsUnlocked] = useState(false);
  const [audioSwipeY, setAudioSwipeY] = useState(0);
  const [isAudioSwiping, setIsAudioSwiping] = useState(false);

  const wakeLockRef = useRef<any>(null);
  const lastDimTapRef = useRef<number>(0);

  const overlayScrollRef = useRef<HTMLDivElement | null>(null);
  const videoGestureRef = useRef<HTMLDivElement | null>(null);
  const audioGestureRef = useRef<HTMLDivElement | null>(null);
  const audioSwipeRef = useRef({
    active: false,
    locked: false,
    startX: 0,
    startY: 0,
    lastDy: 0,
  });
  const unlockTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    locked: boolean;
    fromVideo: boolean;
    startX: number;
    startY: number;
    startTime: number;
    lastDy: number;
  }>({
    active: false,
    locked: false,
    fromVideo: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    lastDy: 0,
  });
  const miniTouchStartYRef = useRef<number | null>(null);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<any>(null);
  const playerReadyRef = useRef(false);
  const pendingLoadRef = useRef<{ videoId: string; startSeconds: number } | null>(null);
  const lastSyncedLoadRef = useRef<{ videoId: string; at: number } | null>(null);
  const playKickTimersRef = useRef<number[]>([]);
  const playbackSpeedRef = useRef(playbackSpeed);
  const activeVideoRef = useRef<VideoItem | null>(activeVideo);
  const playNextRef = useRef(playNext);
  const playPrevRef = useRef(playPrev);
  const handleSkipNextRef = useRef<() => void>(() => {});
  const autoplayRef = useRef(settings.autoplay);
  const bgPlaybackRef = useRef(settings.backgroundPlayback);
  const recordRef = useRef(recordWatchProgress);
  const shouldPlayRef = useRef(true);
  const resumeAttemptsRef = useRef(0);

  activeVideoRef.current = activeVideo;
  playNextRef.current = playNext;
  playPrevRef.current = playPrev;
  autoplayRef.current = settings.autoplay;
  bgPlaybackRef.current = settings.backgroundPlayback;
  recordRef.current = recordWatchProgress;
  playbackSpeedRef.current = playbackSpeed;

  // Fetch full video details & related videos
  useEffect(() => {
    if (!activeVideo) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    setDescExpanded(false);

    api
      .getVideo(activeVideo.id, settings.region)
      .then((res) => {
        if (!cancelled) setDetail(res);
      })
      .catch(() => {
        if (!cancelled) setDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeVideo?.id, settings.region]);

  // Pre-warm ONE persistent YT.Player on app startup & register synchronous bridge
  // so the VERY FIRST video tap after page load/refresh calls loadVideoById()
  // synchronously inside iOS Safari's user-gesture stack (zero black screen!).
  useEffect(() => {
    let unmounted = false;

    const clearKickTimers = () => {
      playKickTimersRef.current.forEach((id) => window.clearTimeout(id));
      playKickTimersRef.current = [];
    };

    const scheduleAutoplayWatchdog = () => {
      clearKickTimers();
      setNeedsTapToPlay(false);

      const t1 = window.setTimeout(() => {
        if (unmounted || !shouldPlayRef.current || !playerReadyRef.current) return;
        try {
          const st = playerRef.current?.getPlayerState?.();
          if (st === -1 || st === 5 || st === 2) {
            playerRef.current?.playVideo?.();
          }
        } catch {
          // ignore
        }
      }, 450);

      const t2 = window.setTimeout(() => {
        if (unmounted || !shouldPlayRef.current || !playerReadyRef.current) return;
        try {
          const st = playerRef.current?.getPlayerState?.();
          if (st === -1 || st === 5) {
            playerRef.current?.playVideo?.();
          }
        } catch {
          // ignore
        }
      }, 1050);

      const t3 = window.setTimeout(() => {
        if (unmounted || !playerReadyRef.current || !activeVideoRef.current) return;
        try {
          const st = playerRef.current?.getPlayerState?.();
          if (st !== 1 && st !== 3) {
            setIsPlaying(false);
            if (shouldPlayRef.current) {
              setNeedsTapToPlay(true);
            }
          }
        } catch {
          // ignore
        }
      }, 1750);

      playKickTimersRef.current = [t1, t2, t3];
    };

    const loadVideoSync = (videoId: string, startSeconds: number): boolean => {
      shouldPlayRef.current = true;
      resumeAttemptsRef.current = 0;
      setNeedsTapToPlay(false);
      lastSyncedLoadRef.current = { videoId, at: Date.now() };

      if (playerRef.current && playerReadyRef.current && typeof playerRef.current.loadVideoById === 'function') {
        try {
          pendingLoadRef.current = null;
          playerRef.current.unMute?.();
          playerRef.current.loadVideoById({ videoId, startSeconds });
          playerRef.current.playVideo();
          scheduleAutoplayWatchdog();
          return true;
        } catch {
          // fall through to pending
        }
      }

      pendingLoadRef.current = { videoId, startSeconds };
      return false;
    };

    const stopVideoSync = () => {
      clearKickTimers();
      shouldPlayRef.current = false;
      pendingLoadRef.current = null;
      lastSyncedLoadRef.current = null;
      setIsPlaying(false);
      setNeedsTapToPlay(false);
      try {
        playerRef.current?.stopVideo?.();
      } catch {
        // ignore
      }
    };

    playerBridge.register(loadVideoSync, stopVideoSync);

    const mountPersistentPlayer = (YT: any) => {
      if (unmounted || !YT?.Player || playerRef.current || !playerContainerRef.current) return;
      playerContainerRef.current.innerHTML = '';
      const mountEl = document.createElement('div');
      playerContainerRef.current.appendChild(mountEl);
      playerReadyRef.current = false;

      playerRef.current = new YT.Player(mountEl, {
        width: '100%',
        height: '100%',
        playerVars: {
          autoplay: 0,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          origin: window.location.origin,
        },
        events: {
          onReady: (e: any) => {
            if (unmounted) return;
            playerReadyRef.current = true;
            try {
              e.target.setPlaybackRate(playbackSpeedRef.current);
              if (pendingLoadRef.current) {
                const pending = pendingLoadRef.current;
                pendingLoadRef.current = null;
                e.target.unMute?.();
                e.target.loadVideoById(pending);
                e.target.playVideo();
                scheduleAutoplayWatchdog();
              }
            } catch {
              // ignore
            }
          },
          onStateChange: (e: any) => {
            if (unmounted) return;
            // -1 = UNSTARTED, 0 = ENDED, 1 = PLAYING, 2 = PAUSED, 3 = BUFFERING, 5 = CUED
            if (e.data === 1) {
              clearKickTimers();
              setIsPlaying(true);
              setNeedsTapToPlay(false);
              shouldPlayRef.current = true;
              resumeAttemptsRef.current = 0;
              try {
                if (playbackSpeedRef.current !== 1) {
                  e.target.setPlaybackRate(playbackSpeedRef.current);
                }
              } catch {
                // ignore
              }
              updateMediaSessionPlaybackState('playing');
              if (bgPlaybackRef.current) startBackgroundKeepAlive();
            } else if (e.data === 3) {
              setNeedsTapToPlay(false);
            } else if (e.data === 5 && shouldPlayRef.current && activeVideoRef.current) {
              try {
                e.target.playVideo();
              } catch {
                // ignore
              }
            } else if (e.data === 2) {
              if (document.hidden && bgPlaybackRef.current && shouldPlayRef.current && resumeAttemptsRef.current < 3) {
                resumeAttemptsRef.current += 1;
                setTimeout(() => {
                  try {
                    if (shouldPlayRef.current && bgPlaybackRef.current) {
                      playerRef.current?.playVideo();
                    }
                  } catch {
                    // ignore
                  }
                }, 220 * resumeAttemptsRef.current);
                return;
              }
              setIsPlaying(false);
              if (!document.hidden) {
                shouldPlayRef.current = false;
              }
              updateMediaSessionPlaybackState('paused');
              pauseBackgroundKeepAlive();
            } else if (e.data === 0) {
              setIsPlaying(false);
              updateMediaSessionPlaybackState('paused');
              if (autoplayRef.current && activeVideoRef.current) {
                playNextRef.current();
              } else {
                shouldPlayRef.current = false;
                pauseBackgroundKeepAlive();
              }
            }
          },
        },
      });
    };

    if (window.YT && window.YT.Player) {
      mountPersistentPlayer(window.YT);
    } else {
      loadYouTubeIframeAPI().then((YT) => mountPersistentPlayer(YT));
    }

    return () => {
      unmounted = true;
      clearKickTimers();
      playerBridge.unregister();
      playerReadyRef.current = false;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // ignore
        }
        playerRef.current = null;
      }
    };
  }, []);

  // Fallback sync when activeVideo changes outside direct user click (e.g. URL ?v= deep-link)
  useEffect(() => {
    if (!activeVideo) {
      playerBridge.stopSync();
      return;
    }

    const recent = lastSyncedLoadRef.current;
    if (recent && recent.videoId === activeVideo.id && Date.now() - recent.at < 1500) {
      if (pendingStartSeconds) clearPendingStartSeconds();
      return;
    }

    const histEntry = history.find((h) => h.video.id === activeVideo.id);
    const startSec =
      pendingStartSeconds && pendingStartSeconds > 0
        ? pendingStartSeconds
        : histEntry &&
          histEntry.progressSeconds > 15 &&
          histEntry.durationSeconds > 60 &&
          histEntry.progressSeconds < histEntry.durationSeconds - 20
        ? Math.floor(histEntry.progressSeconds)
        : 0;
    if (pendingStartSeconds) {
      clearPendingStartSeconds();
    }

    playerBridge.loadAndPlaySync(activeVideo.id, startSec);
  }, [activeVideo?.id]);

  // Sync OS MediaSession metadata & Lock Screen / Control Center / AirPods handlers
  useEffect(() => {
    if (!activeVideo) {
      updateMediaSessionMetadata(null);
      stopBackgroundKeepAlive();
      return;
    }

    updateMediaSessionMetadata(detail || activeVideo);

    const unbind = bindMediaSessionHandlers({
      onPlay: () => {
        shouldPlayRef.current = true;
        resumeAttemptsRef.current = 0;
        if (bgPlaybackRef.current) startBackgroundKeepAlive();
        try {
          playerRef.current?.playVideo();
        } catch {
          // ignore
        }
        setIsPlaying(true);
        updateMediaSessionPlaybackState('playing');
      },
      onPause: () => {
        shouldPlayRef.current = false;
        pauseBackgroundKeepAlive();
        try {
          playerRef.current?.pauseVideo();
        } catch {
          // ignore
        }
        setIsPlaying(false);
        updateMediaSessionPlaybackState('paused');
      },
      onNext: () => {
        shouldPlayRef.current = true;
        playNextRef.current();
      },
      onPrev: () => {
        shouldPlayRef.current = true;
        playPrevRef.current();
      },
      onSeekTo: (secs) => {
        try {
          playerRef.current?.seekTo(secs, true);
        } catch {
          // ignore
        }
      },
      onSeekOffset: (delta) => {
        try {
          const cur = playerRef.current?.getCurrentTime?.() || 0;
          playerRef.current?.seekTo(Math.max(0, cur + delta), true);
        } catch {
          // ignore
        }
      },
    });

    return () => {
      unbind();
    };
  }, [activeVideo?.id, detail?.title]);

  // Keep playing when user switches apps or turns off screen (visibilitychange recovery)
  useEffect(() => {
    if (!activeVideo) return;

    const handleVisibilityChange = () => {
      if (document.hidden && bgPlaybackRef.current && shouldPlayRef.current) {
        startBackgroundKeepAlive();
        [150, 500, 1100].forEach((delay) => {
          setTimeout(() => {
            if (!shouldPlayRef.current || !bgPlaybackRef.current) return;
            try {
              const state = playerRef.current?.getPlayerState?.();
              if (state !== 1 && state !== 3) {
                playerRef.current?.playVideo();
              }
            } catch {
              // ignore
            }
          }, delay);
        });
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [activeVideo?.id]);

  // Periodically sync playback progress into Watch History & OS Lock Screen scrubber
  useEffect(() => {
    if (!activeVideo) return;
    let tick = 0;
    const interval = setInterval(() => {
      const p = playerRef.current;
      if (!p || typeof p.getCurrentTime !== 'function') return;
      try {
        const cur = p.getCurrentTime() || 0;
        const dur = p.getDuration() || activeVideoRef.current?.durationSeconds || 0;
        setCurrentTime(cur);
        if (dur > 0) {
          setDuration(dur);
          updateMediaSessionPosition(cur, dur, playbackSpeed);
        }
        tick += 1;
        if (tick % 3 === 0 && cur > 3 && activeVideoRef.current) {
          recordRef.current(activeVideoRef.current, cur, dur);
        }
      } catch {
        // ignore
      }
    }, audioMode ? 1000 : 3000);
    return () => clearInterval(interval);
  }, [activeVideo?.id, playbackSpeed, audioMode]);

  // Keep Screen Wake Lock active while in Audio / OLED Dim mode so music never cuts out
  useEffect(() => {
    if (!activeVideo || (!audioMode && !oledDimMode)) {
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {});
        wakeLockRef.current = null;
      }
      return;
    }
    let cancelled = false;
    const acquire = async () => {
      try {
        if ('wakeLock' in navigator && (navigator as any).wakeLock?.request) {
          const lock = await (navigator as any).wakeLock.request('screen');
          if (cancelled) {
            lock.release?.().catch(() => {});
          } else {
            wakeLockRef.current = lock;
          }
        }
      } catch {
        // ignore unsupported or battery-saver denial
      }
    };
    acquire();
    const onVis = () => {
      if (!document.hidden && (audioMode || oledDimMode)) acquire();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      if (wakeLockRef.current) {
        wakeLockRef.current.release?.().catch(() => {});
        wakeLockRef.current = null;
      }
    };
  }, [activeVideo?.id, audioMode, oledDimMode]);

  // Close Audio / OLED mode cleanly if player is closed or minimized
  useEffect(() => {
    if (!activeVideo || playerMinimized) {
      setAudioMode(false);
      setAudioQueueOpen(false);
      setQueueSelectMode(false);
      setSelectedQueueIndices([]);
      setOledDimMode(false);
    }
  }, [activeVideo, playerMinimized]);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepMinutes <= 0) return;
    const timer = setTimeout(() => {
      try {
        playerRef.current?.pauseVideo();
      } catch {
        // ignore
      }
      setSleepMinutes(0);
      showToast('Hẹn giờ tắt: Đã tạm dừng phát video');
    }, sleepMinutes * 60 * 1000);
    return () => clearTimeout(timer);
  }, [sleepMinutes, showToast]);

  // Clean up unlock timer on unmount
  useEffect(() => {
    return () => {
      if (unlockTimerRef.current) window.clearTimeout(unlockTimerRef.current);
    };
  }, []);

  const unlockVideoControlsTemporarily = () => {
    setControlsUnlocked(true);
    if (unlockTimerRef.current) window.clearTimeout(unlockTimerRef.current);
    unlockTimerRef.current = window.setTimeout(() => {
      setControlsUnlocked(false);
    }, 4500);
  };

  // Reset drag & re-arm swipe-down gesture whenever player expands or changes video
  useEffect(() => {
    setDragY(0);
    setIsDragging(false);
    setControlsUnlocked(false);
  }, [playerMinimized, activeVideo?.id]);

  // Attach non-passive touch listeners to the video gesture layer so iOS Safari
  // lets us drag smoothly downward without page rubber-banding.
  useEffect(() => {
    if (!activeVideo || playerMinimized || controlsUnlocked || !isPlaying) return;
    const el = videoGestureRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const t = e.touches[0];
      dragStateRef.current = {
        active: true,
        locked: false,
        fromVideo: true,
        startX: t.clientX,
        startY: t.clientY,
        startTime: Date.now(),
        lastDy: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - ds.startX;
      const dy = t.clientY - ds.startY;

      if (!ds.locked) {
        if (dy > 8 && dy > Math.abs(dx) * 1.1) {
          ds.locked = true;
          setIsDragging(true);
        } else if (Math.abs(dx) > 16 || dy < -12) {
          ds.active = false;
          return;
        }
      }

      if (ds.locked) {
        e.preventDefault();
        const clamped = Math.max(0, dy);
        ds.lastDy = clamped;
        setDragY(clamped);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      const ds = dragStateRef.current;
      if (!ds.active) return;
      const elapsed = Math.max(1, Date.now() - ds.startTime);
      const changed = e.changedTouches[0];
      const dx = changed ? changed.clientX - ds.startX : 0;
      const dy = changed ? changed.clientY - ds.startY : ds.lastDy;
      const velocity = ds.lastDy / elapsed;

      const wasLocked = ds.locked;
      ds.active = false;
      ds.locked = false;
      setIsDragging(false);

      if (wasLocked && (ds.lastDy > 80 || (ds.lastDy > 30 && velocity > 0.35))) {
        setDragY(0);
        setPlayerMinimized(true);
      } else if (!wasLocked && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
        // Quick tap on video -> unlock native YouTube controls for 4.5s
        setDragY(0);
        unlockVideoControlsTemporarily();
      } else {
        setDragY(0);
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [activeVideo?.id, playerMinimized, controlsUnlocked, isPlaying, setPlayerMinimized]);

  const v = activeVideo
    ? {
        ...activeVideo,
        ...(detail || {}),
        channelName:
          detail?.channelName && detail.channelName !== 'YouTube'
            ? detail.channelName
            : activeVideo.channelName,
        channelAvatar: detail?.channelAvatar || activeVideo.channelAvatar,
        channelId: detail?.channelId || activeVideo.channelId,
      }
    : null;
  const liked = v ? isLiked(v.id) : false;
  const inWatchLater = v ? isWatchLater(v.id) : false;
  const subscribed = v ? isSubscribed(v.channelId) : false;

  const formatClockTime = (secs: number) => {
    const s = Math.max(0, Math.floor(secs));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    return `${m}:${String(r).padStart(2, '0')}`;
  };

  const handleSkipNext = () => {
    const hasNextInQueue =
      queue.length > 1 && (queueIndex + 1 < queue.length || shuffle || repeatMode !== 'off');
    if (hasNextInQueue) {
      playNext();
    } else if (detail?.related && detail.related.length > 0) {
      const keepMin = playerMinimized;
      playVideo(detail.related[0], detail.related, 0);
      if (keepMin) setPlayerMinimized(true);
    } else {
      playNext();
    }
  };
  handleSkipNextRef.current = handleSkipNext;

  // Reset audio swipe visual state on track change or closing audio mode
  useEffect(() => {
    setAudioSwipeY(0);
    setIsAudioSwiping(false);
  }, [activeVideo?.id, audioMode]);

  // Vertical swipe up/down in Audio Mode to switch next/previous track
  useEffect(() => {
    if (!activeVideo || playerMinimized || !audioMode || oledDimMode || audioQueueOpen) return;
    const el = audioGestureRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('button, input, a')) return;
      const t = e.touches[0];
      audioSwipeRef.current = {
        active: true,
        locked: false,
        startX: t.clientX,
        startY: t.clientY,
        lastDy: 0,
      };
    };

    const onTouchMove = (e: TouchEvent) => {
      const st = audioSwipeRef.current;
      if (!st.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - st.startX;
      const dy = t.clientY - st.startY;

      if (!st.locked) {
        if (Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx) * 1.1) {
          st.locked = true;
          setIsAudioSwiping(true);
        } else if (Math.abs(dx) > 16) {
          st.active = false;
          return;
        } else {
          return;
        }
      }

      e.preventDefault();
      const clamped = Math.max(-120, Math.min(120, dy));
      st.lastDy = clamped;
      setAudioSwipeY(clamped);
    };

    const onTouchEnd = () => {
      const st = audioSwipeRef.current;
      if (!st.active) return;
      const dy = st.lastDy;
      st.active = false;
      st.locked = false;
      st.lastDy = 0;
      setIsAudioSwiping(false);
      setAudioSwipeY(0);

      if (dy <= -55) {
        handleSkipNextRef.current();
      } else if (dy >= 55) {
        playPrevRef.current();
      }
    };

    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });

    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [activeVideo?.id, playerMinimized, audioMode, oledDimMode, audioQueueOpen]);

  const togglePlayPause = () => {
    const p = playerRef.current;
    if (!p) return;
    try {
      if (isPlaying) {
        shouldPlayRef.current = false;
        pauseBackgroundKeepAlive();
        p.pauseVideo();
      } else {
        shouldPlayRef.current = true;
        if (settings.backgroundPlayback) startBackgroundKeepAlive();
        p.playVideo();
      }
    } catch {
      // ignore
    }
  };

  const seekTo = (seconds: number) => {
    try {
      playerRef.current?.seekTo(seconds, true);
      playerRef.current?.playVideo();
      showToast(`Chuyển tới ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`);
    } catch {
      // ignore
    }
  };

  const changeSpeed = (rate: number) => {
    setPlaybackSpeed(rate);
    playbackSpeedRef.current = rate;
    updateSettings({ defaultSpeed: rate });
    setShowSpeedMenu(false);
    try {
      playerRef.current?.setPlaybackRate(rate);
    } catch {
      // ignore
    }
    showToast(`Tốc độ phát: ${rate === 1 ? '1x (Chuẩn)' : `${rate}x`}`);
  };

  const handleShare = async () => {
    if (!v) return;
    const t = Math.floor(currentTime);
    const url = `https://www.youtube.com/watch?v=${v.id}${t > 5 ? `&t=${t}s` : ''}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: v.title, url });
      } else {
        await navigator.clipboard.writeText(url);
        showToast('Đã sao chép liên kết video YouTube');
      }
    } catch {
      await navigator.clipboard.writeText(url).catch(() => {});
      showToast('Đã sao chép liên kết video YouTube');
    }
  };

  const renderDescriptionWithTimestamps = (text: string) => {
    const regex = /(\b\d{1,2}:\d{2}(?::\d{2})?\b)/g;
    const parts = text.split(regex);
    return parts.map((part, idx) => {
      if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(part)) {
        return (
          <button
            key={idx}
            onClick={() => seekTo(parseTimestamp(part))}
            className="text-[#38a8ff] hover:underline font-medium cursor-pointer"
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  // Also support swipe-down on the top header bar & pull-down when scrolled to top
  const handleContainerTouchStart = (e: React.TouchEvent) => {
    if (playerMinimized) {
      miniTouchStartYRef.current = e.touches[0].clientY;
      return;
    }
    if (dragStateRef.current.active || e.touches.length !== 1) return;
    const scrollTop = overlayScrollRef.current?.scrollTop ?? 0;
    if (scrollTop > 2) return;
    const t = e.touches[0];
    dragStateRef.current = {
      active: true,
      locked: false,
      fromVideo: false,
      startX: t.clientX,
      startY: t.clientY,
      startTime: Date.now(),
      lastDy: 0,
    };
  };

  const handleContainerTouchMove = (e: React.TouchEvent) => {
    if (playerMinimized) return;
    const ds = dragStateRef.current;
    if (!ds.active || ds.fromVideo || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - ds.startX;
    const dy = t.clientY - ds.startY;
    const scrollTop = overlayScrollRef.current?.scrollTop ?? 0;

    if (!ds.locked) {
      if (scrollTop <= 0 && dy > 14 && dy > Math.abs(dx) * 1.25) {
        ds.locked = true;
        setIsDragging(true);
      } else if (dy < -8 || Math.abs(dx) > 18) {
        ds.active = false;
        return;
      }
    }

    if (ds.locked) {
      const clamped = Math.max(0, dy);
      ds.lastDy = clamped;
      setDragY(clamped);
    }
  };

  const handleContainerTouchEnd = (e: React.TouchEvent) => {
    if (playerMinimized) {
      if (miniTouchStartYRef.current !== null && e.changedTouches[0]) {
        const dy = e.changedTouches[0].clientY - miniTouchStartYRef.current;
        if (dy < -30) {
          setPlayerMinimized(false);
        }
      }
      miniTouchStartYRef.current = null;
      return;
    }
    const ds = dragStateRef.current;
    if (!ds.active || ds.fromVideo) return;
    const elapsed = Math.max(1, Date.now() - ds.startTime);
    const velocity = ds.lastDy / elapsed;
    const wasLocked = ds.locked;
    ds.active = false;
    ds.locked = false;
    setIsDragging(false);

    if (wasLocked && (ds.lastDy > 90 || (ds.lastDy > 35 && velocity > 0.4))) {
      setDragY(0);
      setPlayerMinimized(true);
    } else {
      setDragY(0);
    }
  };

  const dragScale = !playerMinimized && dragY > 0 ? Math.max(0.92, 1 - dragY / 1800) : 1;
  const dragRadius = !playerMinimized && dragY > 0 ? Math.min(28, dragY / 4) : 0;

  const isStandalonePwa =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as any)?.standalone === true);

  const isIOS =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  const targetWebUrl =
    v && typeof window !== 'undefined'
      ? `${window.location.origin}/?v=${encodeURIComponent(v.id)}&t=${Math.max(0, Math.floor(currentTime))}&bg=1`
      : v
      ? `/?v=${encodeURIComponent(v.id)}&bg=1`
      : '/';

  // On iOS Standalone Web App, same-origin https:// links stay trapped inside Web.app!
  // Using x-safari-https:// breaks out directly into the real Safari app where PiP works.
  const safariBackgroundUrl =
    isIOS && targetWebUrl.startsWith('https://')
      ? `x-safari-${targetWebUrl}`
      : targetWebUrl;

  const handleOpenSafariBackground = (e: React.MouseEvent<HTMLAnchorElement>) => {
    shouldPlayRef.current = false;
    pauseBackgroundKeepAlive();
    try {
      playerRef.current?.pauseVideo?.();
    } catch {
      // ignore
    }
    setIsPlaying(false);
    if (isIOS && safariBackgroundUrl.startsWith('x-safari-')) {
      e.preventDefault();
      window.location.href = safariBackgroundUrl;
    }
    showToast('Đang mở trong ứng dụng Safari...');
  };

  return (
    <>
      {/* Persistent Player Container — ALWAYS mounted (off-screen when idle) so YT.Player is pre-warmed BEFORE the very first video click! */}
      <div
        ref={overlayScrollRef}
        onTouchStart={v ? handleContainerTouchStart : undefined}
        onTouchMove={v ? handleContainerTouchMove : undefined}
        onTouchEnd={v ? handleContainerTouchEnd : undefined}
        style={
          v && !playerMinimized
            ? {
                transform: dragY > 0 ? `translate3d(0, ${dragY}px, 0) scale(${dragScale})` : undefined,
                borderRadius: dragRadius > 0 ? `${dragRadius}px` : undefined,
                transition: isDragging
                  ? 'none'
                  : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 240ms ease',
              }
            : undefined
        }
        className={
          !v
            ? 'fixed -left-[9999px] top-0 w-[320px] h-[180px] opacity-0 pointer-events-none overflow-hidden'
            : playerMinimized
            ? 'fixed bottom-[calc(env(safe-area-inset-bottom,0px)+78px)] lg:bottom-4 right-3 left-3 sm:left-auto sm:w-[390px] max-w-[calc(100vw-24px)] z-40 rounded-2xl bg-[#14161f]/95 backdrop-blur-2xl border border-white/[0.12] shadow-2xl shadow-black/70 overflow-hidden transition-all'
            : `fixed inset-0 w-full max-w-full z-50 bg-[#0b0c10] overflow-y-auto overflow-x-hidden overscroll-y-contain ${
                isDragging ? 'will-change-transform' : ''
              }`
        }
      >
        {/* Top bar when expanded (also draggable downward) */}
        {v && !playerMinimized && (
          <div className="relative lg:sticky lg:top-0 z-20 px-4 pt-[calc(env(safe-area-inset-top,0px)+14px)] pb-2.5 bg-[#0b0c10] border-b border-white/[0.06]">
            {/* Native iOS-style drag pill indicator */}
            <div className="flex justify-center mb-1.5 lg:hidden">
              <div className="w-10 h-1 rounded-full bg-white/25" />
            </div>

            <div className="flex items-center justify-between">
              <button
                onClick={() => setPlayerMinimized(true)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-sm font-medium text-white transition cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
                <span>Thu nhỏ</span>
              </button>

              <span className="text-xs font-medium text-[#8e929f] truncate max-w-[45%] hidden sm:block">
                {v.channelName}
              </span>

              <div className="flex items-center gap-2">
                {isStandalonePwa && (
                  <a
                    href={safariBackgroundUrl}
                    onClick={handleOpenSafariBackground}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full pill-active-blue text-xs font-semibold text-white transition active:scale-95"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Mở Safari (PiP)</span>
                  </a>
                )}
                <a
                  href={`https://www.youtube.com/watch?v=${v.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-[#d4d8e4] transition"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">YouTube</span>
                </a>
                <button
                  onClick={closePlayer}
                  className="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white cursor-pointer"
                  aria-label="Đóng trình phát"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Responsive Two-Column Layout on Desktop when expanded; Compact Horizontal Bar when minimized */}
        <div
          className={
            !v
              ? 'w-full h-full'
              : playerMinimized
              ? 'flex items-center gap-3 p-2 w-full min-w-0'
              : 'w-full max-w-7xl mx-auto lg:grid lg:grid-cols-12 lg:gap-6 lg:px-6 lg:py-5 pb-12 overflow-x-hidden'
          }
        >
          {/* Left Column: Video Frame + Metadata */}
          <div className={!v ? 'w-full h-full' : playerMinimized ? 'w-28 shrink-0' : 'w-full min-w-0 lg:col-span-8'}>
            {/* Persistent IFrame Container */}
            <div
              className={`relative bg-black overflow-hidden ${
                !v
                  ? 'w-full h-full'
                  : playerMinimized
                  ? 'w-28 aspect-video rounded-lg'
                  : 'w-full aspect-video lg:rounded-2xl ring-1 ring-white/[0.08] shadow-2xl shadow-black/60'
              }`}
            >
              <div ref={playerContainerRef} className="w-full h-full" />

              {/* Instant 1-tap recovery overlay if OS ever paused autoplay before iframe started */}
              {v && !playerMinimized && needsTapToPlay && !isPlaying && (
                <button
                  onClick={() => {
                    setNeedsTapToPlay(false);
                    shouldPlayRef.current = true;
                    try {
                      playerRef.current?.unMute?.();
                      playerRef.current?.playVideo?.();
                    } catch {
                      // ignore
                    }
                  }}
                  className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-black/55 backdrop-blur-[2px] cursor-pointer"
                >
                  <div className="w-16 h-16 rounded-full bg-[#ee272b] shadow-2xl flex items-center justify-center active:scale-95 transition">
                    <Play className="w-7 h-7 text-white fill-white ml-1" />
                  </div>
                  <span className="text-xs font-semibold text-white/90 bg-black/60 px-3 py-1 rounded-full">
                    Chạm để phát
                  </span>
                </button>
              )}

              {/* Mobile Swipe-Down Gesture Layer over main video area — only armed while playing so native Play button is never blocked if paused/unstarted */}
              {v && !playerMinimized && !controlsUnlocked && isPlaying && (
                <div
                  ref={videoGestureRef}
                  className="lg:hidden absolute inset-x-0 top-0 bottom-11 z-10 touch-none"
                  aria-label="Vuốt xuống để thu nhỏ video"
                >
                  {isDragging && dragY > 15 && (
                    <div className="absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/75 backdrop-blur-md border border-white/15 text-[11px] font-semibold text-white flex items-center gap-1.5 shadow-lg">
                      <ChevronDown className="w-3.5 h-3.5 text-[#38a8ff]" />
                      <span>{dragY > 80 ? 'Thả để thu nhỏ' : 'Kéo xuống để thu nhỏ'}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Expanded Video Metadata & Action Bar */}
            {v && !playerMinimized && (
              <div className="w-full min-w-0 px-4 lg:px-0 pt-4 space-y-4">
                <div className="min-w-0">
                  <h1 className="text-[17px] sm:text-[20px] font-bold text-white leading-snug break-words">
                    {v.title}
                  </h1>
                  <p className="text-[13px] text-[#8e929f] mt-1.5">
                    {[
                      v.viewsText ? `${v.viewsText} lượt xem` : '',
                      v.publishedText,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </p>
                </div>

                {/* Channel Row + Subscribe Button */}
                <div className="flex items-center justify-between gap-3 py-2 border-y border-white/[0.07]">
                  <div
                    onClick={() => openChannel(v.channelId, v.channelName, v.channelAvatar)}
                    className="flex items-center gap-3 min-w-0 cursor-pointer"
                  >
                    <ChannelAvatar src={v.channelAvatar} name={v.channelName} size="md" />
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-semibold text-white truncate">
                        {v.channelName}
                      </p>
                      <p className="text-[12px] text-[#8e929f] truncate">
                        {detail?.subscribersText || 'Kênh YouTube'}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() =>
                      toggleSubscribe({
                        id: v.channelId,
                        name: v.channelName,
                        avatar: v.channelAvatar,
                        subscribersText: detail?.subscribersText,
                      })
                    }
                    className={`shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold transition cursor-pointer active:scale-95 ${
                      subscribed
                        ? 'bg-white/[0.1] text-white border border-white/15 hover:bg-white/[0.15]'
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

                {/* Quick Action Pills */}
                <div className="w-full max-w-full flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                  <button
                    onClick={() => {
                      if (!settings.backgroundPlayback) {
                        updateSettings({ backgroundPlayback: true });
                      }
                      if (isPlaying) startBackgroundKeepAlive();
                      setAudioMode(true);
                    }}
                    className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full pill-active-blue text-[13px] font-semibold text-white transition active:scale-95 cursor-pointer"
                  >
                    <Headphones className="w-4 h-4" />
                    <span>Nhạc nền</span>
                  </button>

                  <button
                    onClick={() => toggleLike(v)}
                    className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium transition cursor-pointer ${
                      liked
                        ? 'bg-[#ee272b]/20 text-[#ff5c62] border border-[#ee272b]/40'
                        : 'pill-glass text-white'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${liked ? 'fill-[#ff5c62]' : ''}`} />
                    <span>{detail?.likesText || (liked ? 'Đã thích' : 'Thích')}</span>
                  </button>

                  <button
                    onClick={() => toggleWatchLater(v)}
                    className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium transition cursor-pointer ${
                      inWatchLater
                        ? 'bg-[#1d9bf0]/20 text-[#38a8ff] border border-[#1d9bf0]/40'
                        : 'pill-glass text-white'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>{inWatchLater ? 'Đã lưu Xem sau' : 'Xem sau'}</span>
                  </button>

                  <button
                    onClick={() => setSaveModalVideo(v)}
                    className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium pill-glass text-white cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" />
                    <span>Lưu Playlist</span>
                  </button>

                  <button
                    onClick={handleShare}
                    className="shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium pill-glass text-white cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Chia sẻ</span>
                  </button>

                  {/* Playback Speed */}
                  <button
                    onClick={() => {
                      setShowSpeedMenu(true);
                      setShowSleepMenu(false);
                    }}
                    className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium transition cursor-pointer ${
                      playbackSpeed !== 1
                        ? 'bg-[#1d9bf0]/20 text-[#38a8ff] border border-[#1d9bf0]/40'
                        : 'pill-glass text-white'
                    }`}
                  >
                    <Gauge className="w-4 h-4 text-[#38a8ff]" />
                    <span>{playbackSpeed}x</span>
                  </button>

                  {/* Sleep Timer */}
                  <button
                    onClick={() => {
                      setShowSleepMenu(true);
                      setShowSpeedMenu(false);
                    }}
                    className={`shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-medium transition cursor-pointer ${
                      sleepMinutes > 0
                        ? 'bg-[#1d9bf0]/20 text-[#38a8ff] border border-[#1d9bf0]/40'
                        : 'pill-glass text-white'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    <span>{sleepMinutes > 0 ? `${sleepMinutes}p` : 'Hẹn giờ'}</span>
                  </button>
                </div>

                {/* Queue Transport Bar */}
                {queue.length > 1 && (
                  <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-white/[0.04] border border-white/[0.07]">
                    <div className="flex items-center gap-2 text-xs text-[#9ba0ae]">
                      <ListMusic className="w-4 h-4 text-[#38a8ff]" />
                      <span>
                        Hàng chờ: <strong className="text-white">{queueIndex + 1}</strong> / {queue.length}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setShuffle(!shuffle)}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          shuffle ? 'bg-[#1d9bf0]/20 text-[#38a8ff]' : 'text-[#8e929f] hover:text-white'
                        }`}
                        title="Trộn bài"
                      >
                        <Shuffle className="w-4 h-4" />
                      </button>
                      <button
                        onClick={playPrev}
                        className="p-1.5 rounded-lg text-white hover:bg-white/10 cursor-pointer"
                        title="Video trước"
                      >
                        <SkipBack className="w-4 h-4" />
                      </button>
                      <button
                        onClick={playNext}
                        className="p-1.5 rounded-lg text-white hover:bg-white/10 cursor-pointer"
                        title="Video tiếp theo"
                      >
                        <SkipForward className="w-4 h-4" />
                      </button>
                      <button
                        onClick={cycleRepeatMode}
                        className={`p-1.5 rounded-lg transition cursor-pointer ${
                          repeatMode !== 'off'
                            ? 'bg-[#1d9bf0]/20 text-[#38a8ff]'
                            : 'text-[#8e929f] hover:text-white'
                        }`}
                        title="Lặp lại"
                      >
                        {repeatMode === 'one' ? (
                          <Repeat1 className="w-4 h-4" />
                        ) : (
                          <Repeat className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {/* Expandable Description with Clickable Timestamps */}
                <div className="w-full min-w-0 overflow-hidden rounded-2xl bg-white/[0.045] border border-white/[0.06] p-3.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-[#c2c6d4] uppercase tracking-wide">
                      Mô tả video
                    </span>
                    <button
                      onClick={() => setDescExpanded((e) => !e)}
                      className="text-xs font-semibold text-[#38a8ff] hover:underline cursor-pointer"
                    >
                      {descExpanded ? 'Thu gọn' : 'Xem thêm'}
                    </button>
                  </div>
                  <p
                    className={`text-[13px] text-[#cfd3de] whitespace-pre-line break-words [overflow-wrap:anywhere] leading-relaxed ${
                      descExpanded ? '' : 'line-clamp-3'
                    }`}
                  >
                    {detail?.description
                      ? renderDescriptionWithTimestamps(detail.description)
                      : loadingDetail
                      ? 'Đang tải mô tả video từ YouTube...'
                      : 'Không có mô tả cho video này.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Minimized Mini-Player Controls */}
          {v && playerMinimized && (
            <div className="flex-1 min-w-0 flex items-center gap-2 pr-1">
              <div
                onClick={() => setPlayerMinimized(false)}
                className="flex-1 min-w-0 cursor-pointer"
              >
                <p className="text-[13px] font-semibold text-white truncate">{v.title}</p>
                <p className="text-[11.5px] text-[#8e929f] truncate">{v.channelName}</p>
              </div>
              <button
                onClick={togglePlayPause}
                className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
              <button
                onClick={handleSkipNext}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white/85 hover:text-white active:scale-95 transition cursor-pointer"
                aria-label="Qua bài"
                title="Qua bài"
              >
                <SkipForward className="w-4 h-4" />
              </button>
              <button
                onClick={closePlayer}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9ba0ae] hover:text-white cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Right Column: Related Videos & Queue (Expanded only) */}
          {v && !playerMinimized && (
            <div className="w-full min-w-0 lg:col-span-4 px-4 lg:px-0 mt-6 lg:mt-0 space-y-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setSideTab('related')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    sideTab === 'related' ? 'pill-active-blue text-white' : 'pill-glass text-[#c7cbd6]'
                  }`}
                >
                  Video liên quan
                </button>
                <button
                  onClick={() => setSideTab('queue')}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    sideTab === 'queue' ? 'pill-active-blue text-white' : 'pill-glass text-[#c7cbd6]'
                  }`}
                >
                  Hàng chờ ({queue.length})
                </button>
              </div>

              {sideTab === 'related' ? (
                <div className="space-y-1">
                  {loadingDetail && !detail ? (
                    Array.from({ length: 6 }).map((_, i) => (
                      <div key={i} className="flex gap-3 p-2">
                        <div className="w-36 aspect-video rounded-lg skeleton shrink-0" />
                        <div className="flex-1 space-y-2 py-1">
                          <div className="h-3.5 w-full rounded skeleton" />
                          <div className="h-3 w-2/3 rounded skeleton" />
                        </div>
                      </div>
                    ))
                  ) : (detail?.related || []).length > 0 ? (
                    detail!.related.map((rv, idx) => (
                      <CompactVideoRow
                        key={rv.id}
                        video={rv}
                        queue={detail!.related}
                        index={idx}
                        isPlaying={rv.id === v.id}
                      />
                    ))
                  ) : (
                    <p className="text-sm text-[#8e929f] py-6 text-center">
                      Chưa có video liên quan.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1">
                  {queue.map((qv, idx) => (
                    <CompactVideoRow
                      key={`${qv.id}_${idx}`}
                      video={qv}
                      queue={queue}
                      index={idx}
                      isPlaying={idx === queueIndex}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Bottom blue progress line on Mini-Player */}
        {v && playerMinimized && (
          <div className="h-[2.5px] w-full bg-white/10">
            <div
              className="h-full bg-[#1d9bf0] transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </div>

      {/* Full-Screen Audio & Background Music Mode Overlay (keeps YouTube iframe running seamlessly underneath!) */}
      {v && !playerMinimized && audioMode && !oledDimMode && (
        <div className="fixed inset-0 z-[55] bg-[#0b0c10] flex flex-col overflow-hidden">
          {/* Blurred Album Art Ambient Backdrop */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden">
            <img
              src={v.thumbnail}
              alt=""
              className="w-full h-full object-cover scale-125 blur-3xl opacity-30"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-[#0b0c10]/85 to-[#0b0c10]" />
          </div>

          {/* Top Bar */}
          <div className="relative z-10 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] pb-3">
            <button
              onClick={() => setAudioMode(false)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white cursor-pointer"
            >
              <Video className="w-3.5 h-3.5 text-[#38a8ff]" />
              <span>Xem Video</span>
            </button>

            <span className="text-[11px] font-bold uppercase tracking-widest text-[#38a8ff] flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5" />
              Chế độ Nhạc nền
            </span>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSaveModalVideo(v)}
                className="w-8 h-8 rounded-full bg-white/[0.1] hover:bg-white/[0.16] flex items-center justify-center text-white cursor-pointer"
                aria-label="Thêm bài hát vào Playlist"
                title="Thêm bài hát vào Playlist"
              >
                <ListPlus className="w-4 h-4 text-[#38a8ff]" />
              </button>
              <button
                onClick={() => {
                  setAudioMode(false);
                  setPlayerMinimized(true);
                }}
                className="w-8 h-8 rounded-full bg-white/[0.1] hover:bg-white/[0.16] flex items-center justify-center text-white cursor-pointer"
                aria-label="Thu nhỏ"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Main Audio Player Body */}
          <div
            ref={audioGestureRef}
            className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 max-w-md w-full mx-auto gap-5"
          >
            {/* Album Cover Art & Title (swipe up/down to switch track) */}
            <div
              className="w-full flex flex-col items-center gap-5 touch-none select-none"
              style={{
                transform: audioSwipeY !== 0 ? `translateY(${audioSwipeY * 0.45}px)` : undefined,
                opacity: audioSwipeY !== 0 ? Math.max(0.65, 1 - Math.abs(audioSwipeY) / 260) : 1,
                transition: isAudioSwiping
                  ? 'none'
                  : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1), opacity 200ms ease',
              }}
            >
              <div className="w-full max-w-[300px] aspect-square rounded-3xl overflow-hidden shadow-2xl shadow-black/70 ring-1 ring-white/15 bg-[#151722] relative">
                <img src={v.thumbnail} alt={v.title} className="w-full h-full object-cover" />
                {isPlaying && (
                  <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md text-[11px] font-semibold text-[#38a8ff] flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#38a8ff] animate-pulse" />
                    Đang phát
                  </div>
                )}
                {Math.abs(audioSwipeY) > 14 && (
                  <div
                    className={`absolute inset-x-0 ${
                      audioSwipeY < 0 ? 'top-3' : 'bottom-3'
                    } flex justify-center pointer-events-none`}
                  >
                    <span
                      className={`px-3 py-1 rounded-full backdrop-blur-md border text-[11.5px] font-semibold shadow-lg ${
                        Math.abs(audioSwipeY) >= 55
                          ? 'bg-[#1d9bf0]/90 border-white/25 text-white'
                          : 'bg-black/75 border-white/15 text-[#d4d8e4]'
                      }`}
                    >
                      {audioSwipeY < 0
                        ? audioSwipeY <= -55
                          ? '↑ Thả để qua bài sau'
                          : '↑ Vuốt lên: Bài sau'
                        : audioSwipeY >= 55
                        ? '↓ Thả để về bài trước'
                        : '↓ Vuốt xuống: Bài trước'}
                    </span>
                  </div>
                )}
              </div>

              {/* Title & Channel */}
              <div className="w-full text-center space-y-1">
                <h2 className="text-[17px] font-bold text-white line-clamp-2 leading-snug">
                  {v.title}
                </h2>
                <p className="text-sm text-[#9ba0ae] truncate">{v.channelName}</p>
              </div>
            </div>

            {/* Live Interactive Scrubber */}
            <div className="w-full space-y-1.5">
              <input
                type="range"
                min={0}
                max={Math.max(1, Math.floor(duration || v.durationSeconds || 100))}
                value={Math.min(Math.floor(currentTime), Math.floor(duration || v.durationSeconds || 100))}
                onChange={(e) => {
                  const sec = Number(e.target.value);
                  setCurrentTime(sec);
                  try {
                    playerRef.current?.seekTo(sec, true);
                  } catch {
                    // ignore
                  }
                }}
                className="w-full accent-[#1d9bf0] h-1.5 bg-white/20 rounded-full cursor-pointer"
              />
              <div className="flex items-center justify-between text-[11.5px] text-[#8e929f] font-medium tabular-nums">
                <span>{formatClockTime(currentTime)}</span>
                <span>{formatClockTime(duration || v.durationSeconds || 0)}</span>
              </div>
            </div>

            {/* Transport Controls */}
            <div className="w-full flex items-center justify-between px-1">
              <button
                onClick={() => setShuffle(!shuffle)}
                className={`p-2 rounded-full cursor-pointer ${
                  shuffle ? 'text-[#38a8ff] bg-[#1d9bf0]/15' : 'text-[#8e929f] hover:text-white'
                }`}
                aria-label="Trộn bài"
              >
                <Shuffle className="w-5 h-5" />
              </button>

              <button
                onClick={playPrev}
                className="p-2.5 rounded-full text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
                aria-label="Bài trước"
              >
                <SkipBack className="w-6 h-6" />
              </button>

              <button
                onClick={() => seekTo(Math.max(0, currentTime - 15))}
                className="p-2 rounded-full text-[#c7cbd6] hover:text-white cursor-pointer"
                aria-label="Lùi 15 giây"
              >
                <RotateCcw className="w-5 h-5" />
              </button>

              <button
                onClick={togglePlayPause}
                className="w-16 h-16 rounded-full pill-active-blue flex items-center justify-center text-white shadow-xl shadow-[#1d9bf0]/35 active:scale-95 transition cursor-pointer"
                aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
              >
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-white" />
                ) : (
                  <Play className="w-7 h-7 fill-white ml-0.5" />
                )}
              </button>

              <button
                onClick={() => seekTo(currentTime + 15)}
                className="p-2 rounded-full text-[#c7cbd6] hover:text-white cursor-pointer"
                aria-label="Tua 15 giây"
              >
                <RotateCw className="w-5 h-5" />
              </button>

              <button
                onClick={handleSkipNext}
                className="p-2.5 rounded-full text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
                aria-label="Qua bài"
              >
                <SkipForward className="w-6 h-6" />
              </button>

              <button
                onClick={cycleRepeatMode}
                className={`p-2 rounded-full cursor-pointer ${
                  repeatMode !== 'off' ? 'text-[#38a8ff] bg-[#1d9bf0]/15' : 'text-[#8e929f] hover:text-white'
                }`}
                aria-label="Lặp lại"
              >
                {repeatMode === 'one' ? (
                  <Repeat1 className="w-5 h-5" />
                ) : (
                  <Repeat className="w-5 h-5" />
                )}
              </button>
            </div>

            {/* Bottom Utility Buttons: OLED Screen-Off, Speed, Sleep Timer, Add to Playlist, Queue List */}
            <div className="w-full grid grid-cols-5 gap-1.5 pt-2">
              <button
                onClick={() => {
                  setOledDimMode(true);
                  showToast('Đã bật tối màn hình OLED — chạm đúp để mở lại');
                }}
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.08] text-white cursor-pointer"
              >
                <EyeOff className="w-4 h-4 text-[#38a8ff]" />
                <span className="text-[10px] font-medium whitespace-nowrap">Tối OLED</span>
              </button>

              <button
                onClick={() => setShowSpeedMenu(true)}
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.08] text-white cursor-pointer"
              >
                <Gauge className="w-4 h-4 text-[#38a8ff]" />
                <span className="text-[10px] font-medium whitespace-nowrap">
                  Tốc độ {playbackSpeed}x
                </span>
              </button>

              <button
                onClick={() => setShowSleepMenu(true)}
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.08] text-white cursor-pointer"
              >
                <Moon className="w-4 h-4 text-[#38a8ff]" />
                <span className="text-[10px] font-medium whitespace-nowrap">
                  {sleepMinutes > 0 ? `${sleepMinutes} phút` : 'Hẹn giờ'}
                </span>
              </button>

              <button
                onClick={() => setSaveModalVideo(v)}
                className="flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.08] text-white cursor-pointer"
                aria-label="Thêm bài vào Playlist"
              >
                <ListPlus className="w-4 h-4 text-[#38a8ff]" />
                <span className="text-[10px] font-medium whitespace-nowrap">Thêm bài</span>
              </button>

              <button
                onClick={() => {
                  setQueueSelectMode(false);
                  setSelectedQueueIndices([]);
                  setAudioQueueOpen(true);
                }}
                className="relative flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-2xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.08] text-white cursor-pointer"
              >
                <div className="relative">
                  <ListMusic className="w-4 h-4 text-[#38a8ff]" />
                  {queue.length > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[15px] h-[14px] px-1 rounded-full bg-[#1d9bf0] text-[9px] font-bold text-white flex items-center justify-center leading-none">
                      {queue.length}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-medium whitespace-nowrap">Danh sách</span>
              </button>
            </div>

            <p className="text-[11px] text-[#7c8190] text-center leading-relaxed pb-[env(safe-area-inset-bottom)]">
              Đã bật giữ màn hình & tiết kiệm pin OLED. Trên iPhone, để nghe khi thoát hẳn app, mở <strong>Toàn màn hình video</strong> rồi vuốt thoát (PiP).
            </p>
          </div>
        </div>
      )}

      {/* Audio Queue / Up Next Overlay ("Danh sách phát" — matches reference music app design) */}
      {v && !playerMinimized && audioMode && audioQueueOpen && !oledDimMode && (() => {
        const upNextItems = [
          ...queue.slice(queueIndex + 1).map((item, offset) => ({
            item,
            origIdx: queueIndex + 1 + offset,
          })),
          ...queue.slice(0, queueIndex).map((item, offset) => ({
            item,
            origIdx: offset,
          })),
        ];

        const handleQueueReorderPointerMove = (clientX: number, clientY: number) => {
          if (draggingQueueIdx === null) return;
          const el = document.elementFromPoint(clientX, clientY);
          const row = el?.closest?.('[data-queue-orig-idx]') as HTMLElement | null;
          if (!row) return;
          const targetIdx = parseInt(row.dataset.queueOrigIdx || '', 10);
          if (!Number.isNaN(targetIdx) && targetIdx !== draggingQueueIdx) {
            moveQueueItem(draggingQueueIdx, targetIdx);
            setDraggingQueueIdx(targetIdx);
          }
        };

        const toggleSelectIdx = (origIdx: number) => {
          setSelectedQueueIndices((prev) =>
            prev.includes(origIdx) ? prev.filter((i) => i !== origIdx) : [...prev, origIdx]
          );
        };

        return (
          <div
            onPointerMove={(e) => {
              if (e.pointerType === 'mouse' && draggingQueueIdx !== null) {
                handleQueueReorderPointerMove(e.clientX, e.clientY);
              }
            }}
            onPointerUp={() => {
              if (draggingQueueIdx !== null) setDraggingQueueIdx(null);
            }}
            className="fixed inset-0 z-[57] bg-[#0b0d17] flex flex-col overflow-hidden"
          >
            {/* Ambient Album Backdrop with soft purple/indigo gradient */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
              <img
                src={v.thumbnail}
                alt=""
                className="w-full h-full object-cover scale-125 blur-3xl opacity-35"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-[#0b1622]/75 via-[#1b1640]/85 to-[#090d16]/95" />
            </div>

            {/* Header: X | Danh sách phát (N) | Chọn */}
            <div className="relative z-10 flex items-center justify-between px-4 pt-[calc(env(safe-area-inset-top,0px)+16px)] pb-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  onClick={() => {
                    setAudioQueueOpen(false);
                    setQueueSelectMode(false);
                    setSelectedQueueIndices([]);
                  }}
                  className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-white cursor-pointer shrink-0"
                  aria-label="Đóng danh sách phát"
                >
                  <X className="w-5 h-5" />
                </button>
                <h2 className="text-[17px] font-bold text-white truncate">
                  Danh sách phát ({queue.length})
                </h2>
              </div>

              <button
                onClick={() => {
                  setQueueSelectMode((prev) => !prev);
                  setSelectedQueueIndices([]);
                }}
                className={`px-3 py-1 rounded-full text-[13.5px] font-semibold transition cursor-pointer shrink-0 ${
                  queueSelectMode
                    ? 'bg-[#1d9bf0]/25 text-[#38a8ff]'
                    : 'text-white/90 hover:text-white hover:bg-white/10'
                }`}
              >
                {queueSelectMode ? 'Xong' : 'Chọn'}
              </button>
            </div>

            {/* Currently Playing Highlighted Glass Row */}
            <div className="relative z-10 px-4 pb-3">
              <div className="flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.11] backdrop-blur-md border border-white/[0.12] shadow-lg">
                <img
                  src={v.thumbnail}
                  alt={v.title}
                  className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#181b28]"
                />
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-semibold text-white truncate leading-snug">
                    {v.title}
                  </p>
                  <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-[#b4bad0]">
                    <span className="px-1 py-[1px] rounded border border-white/25 text-[9.5px] font-bold leading-none text-white/80">
                      HQ
                    </span>
                    <span className="truncate">{v.channelName}</span>
                  </div>
                </div>
                {/* Save Current Song to Playlist + Animated Equalizer Bars */}
                <button
                  onClick={() => setSaveModalVideo(v)}
                  className="w-8 h-8 rounded-full bg-white/[0.1] hover:bg-white/[0.18] flex items-center justify-center text-[#38a8ff] cursor-pointer shrink-0"
                  aria-label="Thêm bài hát vào Playlist"
                  title="Thêm bài hát vào Playlist"
                >
                  <ListPlus className="w-4 h-4" />
                </button>
                <div className="flex items-end gap-[2.5px] h-4 px-1.5 shrink-0" aria-hidden="true">
                  <span
                    className={`w-[3px] h-full rounded-full bg-white ${
                      isPlaying ? 'eq-bar-1' : 'scale-y-50 opacity-60'
                    }`}
                  />
                  <span
                    className={`w-[3px] h-full rounded-full bg-white ${
                      isPlaying ? 'eq-bar-2' : 'scale-y-75 opacity-60'
                    }`}
                  />
                  <span
                    className={`w-[3px] h-full rounded-full bg-white ${
                      isPlaying ? 'eq-bar-3' : 'scale-y-40 opacity-60'
                    }`}
                  />
                </div>
              </div>
            </div>

            {/* Section Title: Phát tiếp theo + Multi-select / Related Suggestion Actions */}
            <div className="relative z-10 flex items-center justify-between px-4 py-1.5">
              <h3 className="text-[15px] font-bold text-white">Phát tiếp theo</h3>

              {queueSelectMode ? (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      if (selectedQueueIndices.length === upNextItems.length) {
                        setSelectedQueueIndices([]);
                      } else {
                        setSelectedQueueIndices(upNextItems.map((x) => x.origIdx));
                      }
                    }}
                    className="text-xs font-semibold text-[#38a8ff] hover:underline cursor-pointer"
                  >
                    {selectedQueueIndices.length === upNextItems.length && upNextItems.length > 0
                      ? 'Bỏ chọn'
                      : 'Chọn tất cả'}
                  </button>
                  {selectedQueueIndices.length > 0 && (
                    <button
                      onClick={() => {
                        removeFromQueue(selectedQueueIndices);
                        setSelectedQueueIndices([]);
                        setQueueSelectMode(false);
                      }}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ee272b]/25 border border-[#ee272b]/45 text-xs font-semibold text-[#ff7c80] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Xóa ({selectedQueueIndices.length})</span>
                    </button>
                  )}
                </div>
              ) : (
                detail?.related &&
                detail.related.length > 0 && (
                  <button
                    onClick={() => appendVideosToQueue(detail.related.slice(0, 12))}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.14] text-[11.5px] font-semibold text-[#38a8ff] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm bài gợi ý</span>
                  </button>
                )
              )}
            </div>

            {/* Scrollable Up Next Tracks List */}
            <div className="relative z-10 flex-1 overflow-y-auto px-4 pb-3 space-y-1">
              {upNextItems.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <p className="text-sm text-[#9ba0ae]">
                    Chưa có bài hát tiếp theo trong danh sách phát.
                  </p>
                  {detail?.related && detail.related.length > 0 && (
                    <button
                      onClick={() => appendVideosToQueue(detail.related.slice(0, 12))}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full pill-active-blue text-xs font-semibold text-white cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Nạp {Math.min(12, detail.related.length)} bài liên quan</span>
                    </button>
                  )}
                </div>
              ) : (
                upNextItems.map(({ item, origIdx }) => {
                  const isSelected = selectedQueueIndices.includes(origIdx);
                  const isBeingDragged = draggingQueueIdx === origIdx;
                  return (
                    <div
                      key={`${item.id}_${origIdx}`}
                      data-queue-orig-idx={origIdx}
                      onClick={() => {
                        if (queueSelectMode) {
                          toggleSelectIdx(origIdx);
                        } else {
                          playVideo(item, queue, origIdx);
                        }
                      }}
                      className={`flex items-center gap-3 py-2 px-1.5 rounded-xl transition cursor-pointer ${
                        isBeingDragged
                          ? 'bg-white/[0.16] scale-[1.01] shadow-lg'
                          : isSelected
                          ? 'bg-[#1d9bf0]/15'
                          : 'hover:bg-white/[0.06]'
                      }`}
                    >
                      {queueSelectMode && (
                        <span
                          className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition ${
                            isSelected
                              ? 'bg-[#1d9bf0] border-[#1d9bf0] text-white'
                              : 'border-white/35'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3" />}
                        </span>
                      )}

                      <img
                        src={item.thumbnail}
                        alt={item.title}
                        loading="lazy"
                        className="w-12 h-12 rounded-xl object-cover shrink-0 bg-[#181b28]"
                      />

                      <div className="flex-1 min-w-0">
                        <p className="text-[14px] font-semibold text-white truncate leading-snug">
                          {item.title}
                        </p>
                        <div className="flex items-center gap-1.5 mt-0.5 text-[12px] text-[#9ba0ae]">
                          <span className="px-1 py-[1px] rounded border border-white/20 text-[9.5px] font-bold leading-none text-white/75 shrink-0">
                            HQ
                          </span>
                          <span className="truncate">
                            {item.channelName}
                            {item.duration ? ` • ${item.duration}` : ''}
                          </span>
                        </div>
                      </div>

                      {!queueSelectMode && (
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          onTouchStart={(e) => {
                            e.stopPropagation();
                            setDraggingQueueIdx(origIdx);
                          }}
                          onTouchMove={(e) => {
                            if (draggingQueueIdx === null) return;
                            e.preventDefault();
                            const t = e.touches[0];
                            if (t) handleQueueReorderPointerMove(t.clientX, t.clientY);
                          }}
                          onTouchEnd={() => setDraggingQueueIdx(null)}
                          onTouchCancel={() => setDraggingQueueIdx(null)}
                          onPointerDown={(e) => {
                            if (e.pointerType === 'mouse') {
                              e.stopPropagation();
                              setDraggingQueueIdx(origIdx);
                            }
                          }}
                          className="p-2 -mr-1 text-[#8e929f] hover:text-white touch-none cursor-grab active:cursor-grabbing shrink-0"
                          aria-label="Kéo để sắp xếp thứ tự"
                          title="Kéo lên xuống để sắp xếp"
                        >
                          <Menu className="w-5 h-5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Docked Bottom Transport Bar (matches reference Image 2) */}
            <div className="relative z-10 px-5 pt-2 pb-[calc(env(safe-area-inset-bottom)+14px)] bg-gradient-to-t from-black/80 via-black/45 to-transparent space-y-3">
              {/* Shuffle | Scrubber | Repeat */}
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShuffle(!shuffle)}
                  className={`p-1.5 rounded-full transition cursor-pointer ${
                    shuffle ? 'text-[#a855f7]' : 'text-[#9ba0ae] hover:text-white'
                  }`}
                  aria-label="Trộn bài"
                >
                  <Shuffle className="w-4 h-4" />
                </button>

                <input
                  type="range"
                  min={0}
                  max={Math.max(1, Math.floor(duration || v.durationSeconds || 100))}
                  value={Math.min(
                    Math.floor(currentTime),
                    Math.floor(duration || v.durationSeconds || 100)
                  )}
                  onChange={(e) => {
                    const sec = Number(e.target.value);
                    setCurrentTime(sec);
                    try {
                      playerRef.current?.seekTo(sec, true);
                    } catch {
                      // ignore
                    }
                  }}
                  className="flex-1 accent-white h-1 bg-white/25 rounded-full cursor-pointer"
                />

                <button
                  onClick={cycleRepeatMode}
                  className={`p-1.5 rounded-full transition cursor-pointer ${
                    repeatMode !== 'off' ? 'text-[#38a8ff]' : 'text-[#9ba0ae] hover:text-white'
                  }`}
                  aria-label="Lặp lại"
                >
                  {repeatMode === 'one' ? (
                    <Repeat1 className="w-4 h-4" />
                  ) : (
                    <Repeat className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Sleep Timer | Prev | Play/Pause | Next | Active Queue Toggle */}
              <div className="flex items-center justify-between px-1">
                <button
                  onClick={() => setShowSleepMenu(true)}
                  className={`relative p-2 rounded-xl transition cursor-pointer ${
                    sleepMinutes > 0 ? 'text-[#38a8ff]' : 'text-[#c7cbd6] hover:text-white'
                  }`}
                  aria-label="Hẹn giờ tắt"
                >
                  <Moon className="w-5 h-5" />
                  {sleepMinutes > 0 && (
                    <span className="absolute -top-0.5 -right-1 px-1 rounded-full bg-[#1d9bf0] text-[9px] font-bold text-white">
                      {sleepMinutes}p
                    </span>
                  )}
                </button>

                <button
                  onClick={playPrev}
                  className="p-2.5 rounded-full text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
                  aria-label="Bài trước"
                >
                  <SkipBack className="w-6 h-6 fill-white" />
                </button>

                <button
                  onClick={togglePlayPause}
                  className="w-14 h-14 rounded-full border-2 border-white/85 hover:bg-white/10 flex items-center justify-center text-white active:scale-95 transition cursor-pointer"
                  aria-label={isPlaying ? 'Tạm dừng' : 'Phát'}
                >
                  {isPlaying ? (
                    <Pause className="w-6 h-6 fill-white" />
                  ) : (
                    <Play className="w-6 h-6 fill-white ml-0.5" />
                  )}
                </button>

                <button
                  onClick={handleSkipNext}
                  className="p-2.5 rounded-full text-white hover:bg-white/10 active:scale-95 transition cursor-pointer"
                  aria-label="Qua bài"
                >
                  <SkipForward className="w-6 h-6 fill-white" />
                </button>

                <button
                  onClick={() => setAudioQueueOpen(false)}
                  className="p-2 rounded-xl bg-white/[0.16] text-white border border-white/15 cursor-pointer"
                  aria-label="Quay lại trình phát nhạc"
                  title="Đóng danh sách phát"
                >
                  <ListMusic className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Pure Black OLED Battery-Saver Dim Screen Mode (double-tap anywhere to wake) */}
      {v && !playerMinimized && oledDimMode && (
        <div
          onClick={() => {
            const now = Date.now();
            if (now - lastDimTapRef.current < 360) {
              setOledDimMode(false);
            } else {
              lastDimTapRef.current = now;
            }
          }}
          className="fixed inset-0 z-[58] bg-black flex flex-col items-center justify-center px-6 text-center select-none cursor-pointer"
        >
          <p className="text-sm font-medium text-white/25 line-clamp-1 max-w-xs">{v.title}</p>
          <p className="text-xs text-white/15 mt-1">{formatClockTime(currentTime)}</p>
          <p className="text-[11px] text-white/20 mt-8">Chạm đúp 2 lần để sáng màn hình</p>
        </div>
      )}

      {/* Bottom Sheet: Playback Speed (renders outside overflow-x-auto so never clipped!) */}
      {v && showSpeedMenu && (
        <div
          onClick={() => setShowSpeedMenu(false)}
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xs rounded-t-3xl sm:rounded-2xl bg-[#151722] border border-white/[0.1] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-[#38a8ff]" />
                <h3 className="text-sm font-bold text-white">Tốc độ phát</h3>
              </div>
              <button
                onClick={() => setShowSpeedMenu(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9ba0ae] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 max-h-[60vh] overflow-y-auto space-y-0.5">
              {SPEED_OPTIONS.map((r) => {
                const active = playbackSpeed === r;
                return (
                  <button
                    key={r}
                    onClick={() => changeSpeed(r)}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition cursor-pointer ${
                      active ? 'bg-[#1d9bf0]/15 text-[#38a8ff]' : 'text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{r === 1 ? '1x (Chuẩn)' : `${r}x`}</span>
                    {active && <Check className="w-4 h-4 text-[#38a8ff]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sheet: Sleep Timer (renders outside overflow-x-auto so never clipped!) */}
      {v && showSleepMenu && (
        <div
          onClick={() => setShowSleepMenu(false)}
          className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-xs rounded-t-3xl sm:rounded-2xl bg-[#151722] border border-white/[0.1] overflow-hidden shadow-2xl pb-[env(safe-area-inset-bottom)]"
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Moon className="w-4 h-4 text-[#38a8ff]" />
                <h3 className="text-sm font-bold text-white">Hẹn giờ tắt phát</h3>
              </div>
              <button
                onClick={() => setShowSleepMenu(false)}
                className="w-8 h-8 rounded-full hover:bg-white/10 flex items-center justify-center text-[#9ba0ae] cursor-pointer"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-2 space-y-0.5">
              {SLEEP_OPTIONS.map((opt) => {
                const active = sleepMinutes === opt.mins;
                return (
                  <button
                    key={opt.mins}
                    onClick={() => {
                      setSleepMinutes(opt.mins);
                      setShowSleepMenu(false);
                      showToast(
                        opt.mins > 0
                          ? `Đã đặt hẹn giờ tắt sau ${opt.mins} phút`
                          : 'Đã tắt hẹn giờ'
                      );
                    }}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition cursor-pointer ${
                      active ? 'bg-[#1d9bf0]/15 text-[#38a8ff]' : 'text-white hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {active && <Check className="w-4 h-4 text-[#38a8ff]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
