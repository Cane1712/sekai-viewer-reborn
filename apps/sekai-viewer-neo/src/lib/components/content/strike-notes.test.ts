import { describe, expect, it } from "vitest";
import { landingDelay, LOOP } from "./StrikeNotes.svelte";

describe("landingDelay", () => {
  it("lands each note on its beat after the playhead's ping, without waiting to start", () => {
    for (let beat = 0; beat < 8; beat += 1) {
      const delay = landingDelay(beat);
      expect(delay).toBeLessThanOrEqual(0);
      expect(delay).toBeGreaterThan(-LOOP);
      const lands = (((delay + 0.4 * LOOP) % LOOP) + LOOP) % LOOP;
      expect(lands).toBeCloseTo((0.728 + (beat * LOOP) / 8) % LOOP, 6);
    }
  });
});
