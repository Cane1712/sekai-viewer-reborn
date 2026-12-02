import type {
  ILive2DModelData,
  ILive2DModelDataCollection,
  ILive2DStoryModelSource
} from "@platform/live2d-story-player";
import { live2dFetch } from "@platform/live2d-story-player/core";

/**
 * Client-side Live2D model data source for story playback.
 *
 * The app's own endpoint resolves each costume's model data on the server
 * (see `#lib/story/story-model-resolver.ts`), so the player makes one request
 * per costume. Requests go through `live2dFetch`, whose scheduler retries the
 * site ingress' per-IP 429 responses.
 */

export interface StoryModelSourceOptions {
  /** Cancels model data requests with the player load. */
  signal?: AbortSignal;
}

const throwIfAborted = (signal?: AbortSignal): void => {
  if (!signal?.aborted) return;
  const error = new Error("Live2D model loading was aborted", { cause: signal.reason });
  error.name = "AbortError";
  throw error;
};

/** Same-origin endpoint path for one costume's model data. */
export const storyLive2dModelEndpoint = (costume: string): string =>
  `/story-reader/api/live2d-models/${encodeURIComponent(costume)}`;

export const createStoryModelSource = (
  options: StoryModelSourceOptions = {}
): ILive2DStoryModelSource => ({
  getModelDataForCostume: async (
    costume: string,
    character2dId: number,
    requestSignal?: AbortSignal
  ): Promise<ILive2DModelDataCollection | null> => {
    const activeSignal = requestSignal ?? options.signal;
    throwIfAborted(activeSignal);
    const response = await live2dFetch(
      storyLive2dModelEndpoint(costume),
      activeSignal ? { signal: activeSignal } : undefined,
      activeSignal
    );
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(`Failed to load Live2D model data: ${response.status}`);
    }
    const data = (await response.json()) as ILive2DModelData;
    throwIfAborted(activeSignal);
    return { costume, cid: character2dId, data };
  }
});
