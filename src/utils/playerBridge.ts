type LoadHandler = (videoId: string, startSeconds: number) => boolean;
type StopHandler = () => void;

let loadHandler: LoadHandler | null = null;
let stopHandler: StopHandler | null = null;

/**
 * Synchronous bridge allowing `playVideo()` (inside the user's direct click/tap
 * event stack) to invoke `YT.Player.loadVideoById()` + `playVideo()` immediately
 * without losing iOS Safari's user-gesture autoplay authorization.
 */
export const playerBridge = {
  register(onLoad: LoadHandler, onStop: StopHandler) {
    loadHandler = onLoad;
    stopHandler = onStop;
  },
  unregister() {
    loadHandler = null;
    stopHandler = null;
  },
  loadAndPlaySync(videoId: string, startSeconds = 0): boolean {
    if (!loadHandler) return false;
    try {
      return loadHandler(videoId, startSeconds);
    } catch {
      return false;
    }
  },
  stopSync() {
    try {
      stopHandler?.();
    } catch {
      // ignore
    }
  },
};
