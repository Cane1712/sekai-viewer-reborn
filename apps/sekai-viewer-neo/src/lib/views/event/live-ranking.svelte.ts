// The live ranking (DESIGN.md › Event › Ranking): while the event runs and the tab is visible,
// the page asks for a newer snapshot every minute and keeps the one before it, so the list can
// show who moved and whose score changed.
import type { RankingTier } from "#lib/server/loaders/events.js";

/** How often the page asks for a newer snapshot. */
export const LIVE_CHECK_MS = 60_000;

type Snapshot = { readonly updatedAt: number; readonly tiers: readonly RankingTier[] };

const isSnapshot = (value: unknown): value is Snapshot =>
  typeof value === "object" &&
  value !== null &&
  typeof (value as Snapshot).updatedAt === "number" &&
  Array.isArray((value as Snapshot).tiers);

/** The latest snapshot and the one before it, refreshed while `start` runs. */
export class LiveRanking {
  updatedAt = $state(0);
  tiers = $state.raw<readonly RankingTier[]>([]);
  /** The snapshot before the latest one, after the first refresh. */
  previous = $state.raw<readonly RankingTier[] | null>(null);
  /** When the page last asked, for the bar that fills toward the next check. */
  checkedAt = $state(0);

  constructor(initial: Snapshot) {
    this.updatedAt = initial.updatedAt;
    this.tiers = initial.tiers;
  }

  /** Asks once: "newer" when a newer snapshot came in, "ended" once the event is over. */
  async check(url: string): Promise<"newer" | "same" | "ended"> {
    this.checkedAt = Date.now();
    let response: Response;
    try {
      response = await fetch(`${url}?after=${this.updatedAt}`);
    } catch {
      return "same";
    }
    if (response.status === 404) return "ended";
    if (response.status !== 200) return "same";
    const body: unknown = await response.json().catch(() => null);
    if (!isSnapshot(body) || body.updatedAt <= this.updatedAt) return "same";
    this.previous = this.tiers;
    this.tiers = body.tiers;
    this.updatedAt = body.updatedAt;
    return "newer";
  }

  /**
   * Asks every `LIVE_CHECK_MS` while the tab is visible, and at once when it comes back after a
   * check was due. Returns the stop function.
   */
  start(url: string, onNewer: () => void = () => {}): () => void {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = (delay: number) => {
      clearTimeout(timer);
      timer = setTimeout(run, delay);
    };
    const run = async () => {
      if (stopped) return;
      if (document.hidden) return; // resumes on `visibilitychange`
      const result = await this.check(url);
      if (stopped || result === "ended") return;
      if (result === "newer") onNewer();
      schedule(LIVE_CHECK_MS);
    };
    const onVisible = () => {
      if (document.hidden || stopped) return;
      const due = this.checkedAt + LIVE_CHECK_MS - Date.now();
      schedule(Math.max(0, due));
    };
    this.checkedAt = Date.now();
    schedule(LIVE_CHECK_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }
}
