import type { VideoItem } from '../types';

/**
 * Generates a tiny 1-second silent PCM WAV Blob URL so iOS/Android
 * maintains an active OS Media Session (Lock Screen, Control Center,
 * Dynamic Island, AirPods) while YouTube audio is playing.
 */
function createSilentWavUrl(): string {
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second
  const dataSize = numSamples; // 8-bit mono PCM
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // 1 channel (mono)
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate, true); // byte rate
  view.setUint16(32, 1, true); // block align
  view.setUint16(34, 8, true); // 8-bit unsigned
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  // 128 = silence for unsigned 8-bit PCM
  for (let i = 44; i < 44 + dataSize; i++) {
    view.setUint8(i, 128);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

let silentAudio: HTMLAudioElement | null = null;
let silentUrl: string | null = null;

function ensureSilentAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!silentAudio) {
    silentUrl = createSilentWavUrl();
    const audio = new Audio(silentUrl);
    audio.loop = true;
    audio.volume = 0.01;
    audio.preload = 'auto';
    audio.setAttribute('playsinline', 'true');
    audio.setAttribute('webkit-playsinline', 'true');
    silentAudio = audio;
  }
  return silentAudio;
}

export function startBackgroundKeepAlive(): void {
  const audio = ensureSilentAudio();
  if (!audio) return;
  if (audio.paused) {
    audio.play().catch(() => {
      // Autoplay restriction until next user interaction
    });
  }
}

export function pauseBackgroundKeepAlive(): void {
  if (silentAudio && !silentAudio.paused) {
    silentAudio.pause();
  }
}

export function stopBackgroundKeepAlive(): void {
  if (silentAudio) {
    silentAudio.pause();
    silentAudio.currentTime = 0;
  }
}

export interface MediaSessionCallbacks {
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeekTo: (seconds: number) => void;
  onSeekOffset: (deltaSeconds: number) => void;
}

export function updateMediaSessionMetadata(video: VideoItem | null): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (!video) {
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = 'none';
    return;
  }

  const thumb = video.thumbnail || `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;
  try {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: video.title,
      artist: video.channelName || 'YTube',
      album: 'YTube',
      artwork: [
        { src: thumb, sizes: '320x180', type: 'image/jpeg' },
        { src: `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' },
        { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      ],
    });
  } catch {
    // ignore unsupported MediaMetadata environments
  }
}

export function updateMediaSessionPlaybackState(state: 'playing' | 'paused' | 'none'): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = state;
  } catch {
    // ignore
  }
}

export function updateMediaSessionPosition(
  position: number,
  duration: number,
  playbackRate = 1
): void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  if (typeof navigator.mediaSession.setPositionState !== 'function') return;
  if (!duration || duration <= 0 || !Number.isFinite(duration)) return;
  try {
    navigator.mediaSession.setPositionState({
      duration,
      playbackRate: playbackRate || 1,
      position: Math.min(Math.max(0, position), duration),
    });
  } catch {
    // ignore out-of-range errors during track transitions
  }
}

export function bindMediaSessionHandlers(callbacks: MediaSessionCallbacks): () => void {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) {
    return () => {};
  }

  const ms = navigator.mediaSession;
  const safeSet = (action: MediaSessionAction, handler: MediaSessionActionHandler | null) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      // ignore actions unsupported by current browser
    }
  };

  safeSet('play', () => callbacks.onPlay());
  safeSet('pause', () => callbacks.onPause());
  safeSet('nexttrack', () => callbacks.onNext());
  safeSet('previoustrack', () => callbacks.onPrev());
  safeSet('seekbackward', (details) => callbacks.onSeekOffset(-(details?.seekOffset || 10)));
  safeSet('seekforward', (details) => callbacks.onSeekOffset(details?.seekOffset || 10));
  safeSet('seekto', (details) => {
    if (typeof details?.seekTime === 'number') {
      callbacks.onSeekTo(details.seekTime);
    }
  });

  return () => {
    safeSet('play', null);
    safeSet('pause', null);
    safeSet('nexttrack', null);
    safeSet('previoustrack', null);
    safeSet('seekbackward', null);
    safeSet('seekforward', null);
    safeSet('seekto', null);
  };
}
