// Tagged audio downloads: the download endpoint writes the title, artist and cover into the file
// while a progress endpoint streams the task's stage over server-sent events.

export type AudioDownloadStageLabels = {
  preparing: string;
  fetchingAudio: string;
  fetchingCover: string;
  writingMetadata: string;
  finalizing: string;
  ready: string;
  failed: string;
  cancelled: string;
};

type ProgressSnapshot = { state: string; progress: number; detail: string };

/** The stage text for a progress snapshot's `detail` (unknown details are shown as they are). */
export const audioDownloadStageText = (detail: string, labels: AudioDownloadStageLabels): string =>
  ({
    preparing: labels.preparing,
    "fetching-audio": labels.fetchingAudio,
    "fetching-cover": labels.fetchingCover,
    "writing-metadata": labels.writingMetadata,
    finalizing: labels.finalizing,
    ready: labels.ready,
    failed: labels.failed,
    cancelled: labels.cancelled
  })[detail] ?? detail;

/** The file name from a `Content-Disposition` header (RFC 5987 form first), else `fallback`. */
export const fileNameFromDisposition = (disposition: string | null, fallback: string): string => {
  const value = disposition ?? "";
  const encoded = value.split("filename*=UTF-8''")[1]?.split(";")[0];
  if (encoded) {
    try {
      return decodeURIComponent(encoded);
    } catch {
      // Fall through to the plain name.
    }
  }
  return value.split('filename="')[1]?.split('"')[0] ?? fallback;
};

/**
 * The music download's query. The endpoint picks the vocal from the set the page shows, so it
 * takes the page's spoiler setting too.
 */
export const musicDownloadQuery = (options: {
  format: string;
  vocalId: string;
  mode: "short" | "long";
  trim: boolean;
  spoiler: boolean;
}): string =>
  // eslint-disable-next-line svelte/prefer-svelte-reactivity -- a one-off query string, not state
  new URLSearchParams({
    format: options.format,
    vocalId: options.vocalId,
    mode: options.mode,
    ...(options.mode === "long" && options.trim ? { trim: "1" } : {}),
    ...(options.spoiler ? { spoiler: "true" } : {})
  }).toString();

const withTaskId = (href: string, taskId: string): string => {
  const url = new URL(href, window.location.href);
  url.searchParams.set("taskId", taskId);
  return url.toString();
};

const newTaskId = (): string =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export class AudioDownload {
  active = $state(false);
  /** 0 to 100, from the progress stream. */
  progress = $state(0);
  /** The latest stage (`preparing`, `fetching-audio`, ...); empty before the first event. */
  detail = $state("");

  #source: EventSource | null = null;
  #request: AbortController | null = null;

  /**
   * Fetches `href` (with a task id), following its progress at `progressHref`, and saves the
   * file. Resolves to false when the download failed; a second call while one runs is ignored.
   */
  run = async (href: string, progressHref: string, fallbackName: string): Promise<boolean> => {
    if (this.active) return true;
    const taskId = newTaskId();
    const request = new AbortController();
    this.#request = request;
    this.active = true;
    this.progress = 0;
    this.detail = "preparing";
    this.#listen(progressHref, taskId);
    try {
      const response = await fetch(withTaskId(href, taskId), { signal: request.signal });
      if (!response.ok) throw new Error(`Download failed: ${response.status}`);
      const blob = await response.blob();
      const name = fileNameFromDisposition(
        response.headers.get("content-disposition"),
        fallbackName
      );
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = name;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return true;
    } catch {
      // A download abandoned through `dispose` is not a failure to report.
      return request.signal.aborted;
    } finally {
      if (this.#request === request) this.#stop();
    }
  };

  /**
   * Abandons the download in progress and closes its progress stream. The component that owns
   * this download calls it when it is destroyed, so leaving the page ends both.
   */
  dispose = (): void => {
    this.#request?.abort();
    this.#stop();
  };

  #stop(): void {
    this.#source?.close();
    this.#source = null;
    this.#request = null;
    this.active = false;
    this.progress = 0;
    this.detail = "";
  }

  #listen(progressHref: string, taskId: string): void {
    this.#source?.close();
    this.#source = null;
    if (typeof EventSource === "undefined") return;
    let source: EventSource;
    try {
      source = new EventSource(withTaskId(progressHref, taskId));
    } catch {
      // Without a progress stream the download still runs; only the stage text stays put.
      return;
    }
    this.#source = source;
    source.onmessage = (event: MessageEvent<string>) => {
      try {
        const snapshot = JSON.parse(event.data) as ProgressSnapshot;
        this.progress = Math.max(0, Math.min(100, Number(snapshot.progress) || 0));
        if (snapshot.detail) this.detail = snapshot.detail;
        if (snapshot.state === "done" || snapshot.state === "error") source.close();
      } catch {
        // A malformed event leaves the last progress shown.
      }
    };
    source.onerror = () => source.close();
  }
}
