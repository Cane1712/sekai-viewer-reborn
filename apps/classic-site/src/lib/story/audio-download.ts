/** `m:ss`, or `h:mm:ss` past an hour; negative and non-finite values read as 0. */
export const formatPlaybackTime = (seconds: number): string => {
  const total = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = String(total % 60).padStart(2, "0");
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}` : `${minutes}:${rest}`;
};

export const fileNameOf = (url: string, fallback: string): string => {
  const name = url.split("?")[0]?.split("#")[0]?.split("/").at(-1) ?? "";
  return name ? decodeURIComponent(name) : fallback;
};

/**
 * Fetches `url` into a Blob, calling `onProgress(loaded, total)` as chunks arrive (`total` is
 * null without a Content-Length). Throws on an HTTP error or when `signal` aborts.
 */
export const downloadWithProgress = async (
  url: string,
  onProgress: (loaded: number, total: number | null) => void,
  options: { signal?: AbortSignal; fetch?: typeof fetch } = {}
): Promise<Blob> => {
  const response = await (options.fetch ?? fetch)(url, { signal: options.signal });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  const length = Number(response.headers.get("content-length"));
  const total = Number.isFinite(length) && length > 0 ? length : null;
  const type = response.headers.get("content-type") ?? "application/octet-stream";
  if (!response.body) {
    const blob = await response.blob();
    onProgress(blob.size, total ?? blob.size);
    return blob;
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  onProgress(0, total);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.byteLength;
    onProgress(loaded, total);
  }
  return new Blob(chunks as BlobPart[], { type });
};

export const saveBlob = (blob: Blob, fileName: string): void => {
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = fileName;
  anchor.rel = "noopener";
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(href), 0);
};
