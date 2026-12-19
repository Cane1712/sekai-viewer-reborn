/**
 * Model files the preload downloaded, kept in memory by URL so building a model reads them
 * instead of downloading them again: moc and motion files carry no cache lifetime, and on a phone
 * building the models could otherwise fetch the whole set a second time after the progress said
 * 100%. The Live2D layer serves them through a loader middleware (`readKeptModelFile`).
 */
const kept = new Map<string, { blob: Blob; holders: number }>();

const keyOf = (url: string): string => {
  try {
    return new URL(url, globalThis.location?.href).href;
  } catch {
    return url;
  }
};

/** The kept file at `url`, if a preload holds one. */
export const keptModelFile = (url: string): Blob | undefined => kept.get(keyOf(url))?.blob;

/** Frees the model files a preload kept in memory. */
export type ReleaseModelFiles = () => void;

/** A set of kept files that one preload adds to and releases together. */
export const keptModelFiles = () => {
  const keys: string[] = [];
  return {
    keep: async (url: string, response: Response): Promise<void> => {
      const blob = await response.blob();
      const key = keyOf(url);
      const entry = kept.get(key);
      // The newest download wins; every holder keeps it until the last one releases.
      if (entry) {
        entry.blob = blob;
        entry.holders++;
      } else kept.set(key, { blob, holders: 1 });
      keys.push(key);
    },
    release: (): void => {
      for (const key of keys.splice(0)) {
        const entry = kept.get(key);
        if (!entry) continue;
        entry.holders--;
        if (entry.holders <= 0) kept.delete(key);
      }
    }
  };
};

type LoaderContext = {
  url: string;
  type?: string;
  result?: unknown;
  settings?: { resolveURL(path: string): string };
};

/** Live2DLoader middleware: answers from the kept files, or passes the request on. */
export const readKeptModelFile = async (
  context: LoaderContext,
  next: () => Promise<void>
): Promise<void> => {
  const url = context.settings ? context.settings.resolveURL(context.url) : context.url;
  const blob = keptModelFile(url);
  if (!blob) return next();
  try {
    switch (context.type) {
      case "json":
        context.result = JSON.parse(await blob.text());
        return;
      case "arraybuffer":
        context.result = await blob.arrayBuffer();
        return;
      case "text":
        context.result = await blob.text();
        return;
      case "blob":
        context.result = blob;
        return;
    }
  } catch {
    // An unreadable kept file falls back to the network.
  }
  return next();
};
