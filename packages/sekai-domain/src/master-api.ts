import { obj, type Json } from "./values.js";

const API_PREFIX = "/api/v1";

/** The `/api/v1` base of a configured master API URL, with or without the prefix. */
export const masterApiV1BaseUrl = (baseUrl: string): string => {
  let end = baseUrl.length;
  while (end > 0 && baseUrl[end - 1] === "/") end -= 1;
  const trimmed = baseUrl.slice(0, end);
  return trimmed.endsWith(API_PREFIX) ? trimmed : `${trimmed}${API_PREFIX}`;
};

/** A failed master API request; `status` is the HTTP status, 0 when the request failed. */
export class MasterApiError extends Error {
  readonly status: number;
  readonly path: string;

  constructor(path: string, status: number, message?: string) {
    super(message ?? `Master API request failed (${status}): ${path}`);
    this.name = "MasterApiError";
    this.status = status;
    this.path = path;
  }
}

export type Query = Readonly<Record<string, string | number | boolean | null | undefined>>;

export type MasterApi = {
  /** The JSON object at `path` (relative to `/api/v1`). Throws `MasterApiError`. */
  readonly get: (path: string, query?: Query) => Promise<Json>;
};

export type MasterApiOptions = {
  readonly baseUrl: string;
  readonly fetch: typeof globalThis.fetch;
};

export const buildMasterApiUrl = (baseUrl: string, path: string, query: Query = {}): string => {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === null || value === undefined || value === "") continue;
    params.set(key, String(value));
  }
  const search = params.toString();
  const cleanPath = path.replace(/^\/+/, "");
  return `${masterApiV1BaseUrl(baseUrl)}/${cleanPath}${search ? `?${search}` : ""}`;
};

export const createMasterApi = ({ baseUrl, fetch }: MasterApiOptions): MasterApi => ({
  get: async (path, query) => {
    if (!baseUrl) throw new MasterApiError(path, 0, "The master API URL is not configured.");
    let response: Response;
    try {
      response = await fetch(buildMasterApiUrl(baseUrl, path, query), {
        headers: { accept: "application/json" }
      });
    } catch (error) {
      throw new MasterApiError(path, 0, error instanceof Error ? error.message : undefined);
    }
    if (!response.ok) throw new MasterApiError(path, response.status);
    const body = obj(await response.json());
    if (body === null) throw new MasterApiError(path, response.status, "Unexpected response.");
    return body;
  }
});

/** Whether an error means the entity does not exist. */
export const isNotFound = (error: unknown): boolean =>
  error instanceof MasterApiError && error.status === 404;
