// A song's length is not in the master data: it is its full audio's length less the lead-in
// (`musicLength`). The browser reads an audio file's length from its first bytes
// (`preload="metadata"`, a range request), so the full file is never downloaded.

const known = new Map<string, number | null>();

/** The length in seconds of the audio at `src`, or null when it cannot be read. */
export const audioLength = (src: string, signal: AbortSignal): Promise<number | null> => {
  if (known.has(src)) return Promise.resolve(known.get(src) ?? null);
  return new Promise((resolve) => {
    const audio = new Audio();
    let done = false;
    const finish = (seconds: number | null, remember: boolean): void => {
      if (done) return;
      done = true;
      audio.removeAttribute("src");
      audio.load();
      if (remember) known.set(src, seconds);
      resolve(seconds);
    };
    audio.preload = "metadata";
    audio.addEventListener(
      "loadedmetadata",
      () => finish(Number.isFinite(audio.duration) ? audio.duration : null, true),
      { once: true }
    );
    audio.addEventListener("error", () => finish(null, true), { once: true });
    signal.addEventListener("abort", () => finish(null, false), { once: true });
    audio.src = src;
  });
};
