/**
 * Wall-clock based so it stays accurate when the tab is throttled, and
 * auto-pauses when the app is backgrounded (iOS suspends timers anyway, and
 * without this the elapsed time would jump on return).
 */
export class GameTimer {
  private elapsed = 0;
  private startedAt: number | null = null;
  private raf: number | null = null;
  private onTick: (secs: number) => void;

  constructor(onTick: (secs: number) => void) {
    this.onTick = onTick;
    document.addEventListener('visibilitychange', this.handleVisibility);
  }

  private handleVisibility = () => {
    if (document.hidden) this.pause();
    else if (this.wasRunning) this.resume();
  };

  private wasRunning = false;

  private loop = () => {
    this.onTick(this.seconds);
    this.raf = window.setTimeout(this.loop, 250);
  };

  get seconds(): number {
    const live = this.startedAt != null ? Date.now() - this.startedAt : 0;
    return Math.floor((this.elapsed + live) / 1000);
  }

  start() {
    this.stop();
    this.elapsed = 0;
    this.startedAt = Date.now();
    this.wasRunning = true;
    this.onTick(0);
    this.loop();
  }

  pause() {
    if (this.startedAt == null) return;
    this.elapsed += Date.now() - this.startedAt;
    this.startedAt = null;
    if (this.raf != null) clearTimeout(this.raf);
    this.raf = null;
  }

  resume() {
    if (this.startedAt != null || !this.wasRunning) return;
    this.startedAt = Date.now();
    this.loop();
  }

  stop() {
    this.pause();
    this.wasRunning = false;
  }

  destroy() {
    this.stop();
    document.removeEventListener('visibilitychange', this.handleVisibility);
  }
}
