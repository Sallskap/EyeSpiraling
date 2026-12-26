import type { Cutscene } from './cutscenes';

/** How long the lids take to fall, and to lift again, and how long they rest shut so that what is behind them can change. */
export const LID_MS = 420, SHUT_MS = 90;
/** The whole screen, or only the ritual chamber. */
export type EyeArea = 'screen' | 'chamber';
export interface EyeView {
  readonly area: EyeArea; readonly shut: boolean; readonly scene: Cutscene | null; readonly panel: number;
  /** Lids are moving or a cutscene is up. The game waits, and nothing else takes a click. */
  readonly busy: boolean;
}
export const EYES_OPEN: EyeView = { area: 'screen', shut: false, scene: null, panel: 0, busy: false };

/** Closes the eyes, changes what is behind them, and opens them again. Cutscenes sit between two of those. */
export class EyeDirector {
  private current = EYES_OPEN;
  private waiting: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private advance: (() => void) | null = null;
  constructor(private readonly onChange: (view: EyeView) => void) {}

  get view(): EyeView { return this.current; }
  get busy(): boolean { return this.current.busy; }

  /** Shut, do it, open. While the eyes are busy, a second call waits its turn. */
  blink(area: EyeArea, change: () => void): void {
    this.start(() => { this.put({ area, busy: true }); this.close(change, () => this.finish()); });
  }
  /** Shut, open on the cutscene, let it be clicked through, shut, carry on, open. Without a scene it is a blink. */
  play(area: EyeArea, scene: Cutscene | null, then: () => void): void {
    if (!scene?.panels.length) { this.blink(area, then); return; }
    this.start(() => {
      this.put({ area, busy: true });
      this.close(() => this.put({ scene, panel: 0 }), () => {
        this.advance = () => {
          if (this.current.panel + 1 < scene.panels.length) { this.put({ panel: this.current.panel + 1 }); return; }
          this.advance = null;
          this.close(() => { this.put({ scene: null, panel: 0 }); then(); }, () => this.finish());
        };
      });
    });
  }
  /** A click on the cutscene. It does nothing until the eyes are fully open. */
  next(): void { this.advance?.(); }
  dispose(): void { clearTimeout(this.timer); this.waiting = []; this.advance = null; this.current = EYES_OPEN; }

  private start(run: () => void): void { if (this.busy) this.waiting.push(run); else run(); }
  private finish(): void { this.put({ busy: false }); this.waiting.shift()?.(); }
  private put(part: Partial<EyeView>): void { this.current = { ...this.current, ...part }; this.onChange(this.current); }
  private close(change: () => void, opened: () => void): void {
    this.put({ shut: true });
    this.timer = setTimeout(() => {
      // Whatever goes wrong behind them, the eyes open again.
      try { change(); } finally {
        this.timer = setTimeout(() => { this.put({ shut: false }); this.timer = setTimeout(opened, LID_MS); }, SHUT_MS);
      }
    }, LID_MS);
  }
}

/** Both lids on a 100 by 100 field. `open` runs from 0, shut, to 1, clean out of view. */
export function lidPaths(open: number): { readonly upper: string; readonly lower: string } {
  const k = Math.min(1, Math.max(0, open)), side = 62 * k, middle = 140 * k, line = (n: number) => n.toFixed(2);
  return { upper: `M-10 -20H110V${line(50 - side)}Q50 ${line(50 - middle)} -10 ${line(50 - side)}Z`, lower: `M-10 120H110V${line(50 + side)}Q50 ${line(50 + middle)} -10 ${line(50 + side)}Z` };
}
