// The visitor's account (DESIGN.md › Account), reactive: who is signed in, the sync's state, and
// the actions Settings and Me offer. `start()` runs once in the browser from the root layout.
import { browser } from "$app/env";
import { PUBLIC_OIDC_CLIENT_ID, PUBLIC_OIDC_ISSUER_URL } from "$app/env/public";
import { localDataKeys } from "#lib/local/local-data.js";
import { uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
import { local } from "#lib/local/local-store.svelte.js";
import {
  SETTINGS_STAMP_STORAGE_KEY,
  syncedSettingStorageKeys,
  writeStorage
} from "#lib/prefs/prefs.js";
import { prefs } from "#lib/prefs/prefs.svelte.js";
import {
  isAdminToken,
  oidcConfig,
  passkeysUrl,
  returnUri,
  type OidcConfig,
  type Profile
} from "./oidc.js";
import { AUTH_STORAGE_KEY, Session } from "./session.js";
import { SETTINGS_KEY, type Entries, type Settings } from "./sync-doc.js";
import { supporter } from "./supporter.svelte.js";
import { SyncEngine, accountApi, type SyncSide, type SyncStatus } from "./sync.js";

const SYNC_LOCK = "neo_sync";
/** How long a sync waits for one in another tab, which may be suspended, before it fails. */
const LOCK_TIMEOUT_MS = 30_000;

const storage = (kind: "localStorage" | "sessionStorage"): Storage | null => {
  try {
    return window[kind];
  } catch {
    return null;
  }
};

const readStored = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

/** One sync at a time across tabs; without Web Locks (no secure context) each tab runs its own. */
const exclusive = async (run: () => Promise<void>): Promise<void> => {
  if (!navigator.locks) return run();
  await navigator.locks.request(SYNC_LOCK, { signal: AbortSignal.timeout(LOCK_TIMEOUT_MS) }, run);
};

/** This device's side of the sync: the local data store and the synced settings. */
export const deviceSide: SyncSide = {
  settingKeys: syncedSettingStorageKeys,
  entries(): Entries {
    const entries: Entries = {};
    for (const key of localDataKeys) {
      entries[key] = { value: $state.snapshot(local.data[key]), updatedAt: local.stampOf(key) };
    }
    const settings: Settings = {};
    for (const key of syncedSettingStorageKeys) {
      const value = readStored(key);
      if (value !== null) settings[key] = value;
    }
    const stamp = Number(readStored(SETTINGS_STAMP_STORAGE_KEY));
    entries[SETTINGS_KEY] = {
      value: settings,
      updatedAt: Number.isFinite(stamp) && stamp > 0 ? stamp : 0
    };
    return entries;
  },
  readBase: () => local.readSyncBase(),
  apply(entries, base, mark) {
    const { [SETTINGS_KEY]: settings, ...values } = entries;
    if (settings) {
      const stored = settings.value as Settings;
      for (const key of syncedSettingStorageKeys) writeStorage(key, stored[key] ?? null);
      writeStorage(SETTINGS_STAMP_STORAGE_KEY, String(settings.updatedAt));
      prefs.load();
    }
    return local.applySynced(values, base, mark);
  }
};

const api = accountApi((...args) => globalThis.fetch(...args));

class AccountState {
  readonly config: OidcConfig | null = oidcConfig(PUBLIC_OIDC_ISSUER_URL, PUBLIC_OIDC_CLIENT_ID);
  /** Who is signed in; null when nobody is. */
  profile = $state<Profile | null>(null);
  status = $state<SyncStatus>("idle");
  /** The visitor may use /admin. */
  admin = $state(false);
  /** When the last sync finished. */
  syncedAt = $state<number | null>(null);
  /** The last sign-in came back without one (cancelled or refused). */
  signInFailed = $state(false);
  /** Deleting the account's data: under way, or failed the last time. */
  deletion = $state<"idle" | "busy" | "failed">("idle");
  #session: Session | null = null;
  #engine: SyncEngine | null = null;
  #started: Promise<void> | null = null;

  /** Whether this deployment offers sign-in (its Keycloak realm and client are set). */
  get enabled(): boolean {
    return this.config !== null;
  }

  #sessionOf(config: OidcConfig): Session {
    this.#session ??= new Session({
      config,
      local: storage("localStorage"),
      session: storage("sessionStorage"),
      fetch: (...args) => globalThis.fetch(...args),
      now: () => Date.now(),
      go: (url) => window.location.assign(url)
    });
    return this.#session;
  }

  /** Reads the sign-in, finishes one coming back from Keycloak, and starts syncing (once). */
  start(): Promise<void> {
    this.#started ??= this.#start();
    return this.#started;
  }

  async #start(): Promise<void> {
    if (!browser || !this.config) return;
    const session = this.#sessionOf(this.config);
    const result = await session.completeSignIn();
    if (result !== "none") this.signInFailed = result === "failed";
    this.#refresh();
    window.addEventListener("storage", (event) => {
      if (event.key === AUTH_STORAGE_KEY) this.#refresh();
    });
    local.onChange(() => this.#engine?.changed());
    prefs.onSyncedChange(() => this.#engine?.changed());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") this.#engine?.hidden();
      else this.#engine?.visible();
    });
  }

  /** Follows the stored sign-in: starts the sync for a new one, stops it when it is gone. */
  #refresh(): void {
    const profile = this.#session?.profile() ?? null;
    // Also when nobody was signed in to begin with: what an ended sign-in left goes.
    if (!profile) supporter.leave();
    if (profile?.sub === this.profile?.sub && (profile === null) === (this.#engine === null)) {
      this.profile = profile;
      return;
    }
    this.#engine?.stop();
    this.#engine = null;
    this.profile = profile;
    this.admin = false;
    this.deletion = "idle";
    this.status = "idle";
    this.syncedAt = null;
    const session = this.#session;
    if (!profile || !session) return;
    const token = async (): Promise<string | null> => {
      const current = await session.accessToken();
      if (!current) this.#refresh();
      else if (this.profile?.sub === profile.sub) this.admin = isAdminToken(current);
      return current;
    };
    supporter.follow({ sub: profile.sub, token });
    const engine = new SyncEngine({
      api,
      side: deviceSide,
      sub: profile.sub,
      signedIn: () => session.profile()?.sub === profile.sub,
      token,
      signInId: () => session.signInId(),
      onDeleted: this.forget,
      now: () => Date.now(),
      newId: () => crypto.randomUUID(),
      exclusive,
      onStatus: (status, syncedAt) => {
        if (this.#engine !== engine) return;
        this.status = status;
        if (syncedAt !== null) this.syncedAt = syncedAt;
        if (status === "synced") void supporter.refresh();
      },
      setTimer: (run, ms) => window.setTimeout(run, ms),
      clearTimer: (timer) => window.clearTimeout(timer as number)
    });
    this.#engine = engine;
    local.whenLoaded(() => void engine.run());
  }

  /** Off to Keycloak, and back to this page or to `path`. */
  signIn = (path?: string): void => {
    if (!this.config) return;
    this.signInFailed = false;
    const back = new URL(path ?? "", window.location.href).href;
    void this.#sessionOf(this.config).signIn(back, uiLocaleState.current);
  };

  /** Goes to Keycloak's page for adding and removing passkeys. */
  openPasskeys = (): void => {
    if (!this.config) return;
    window.location.assign(passkeysUrl(this.config, returnUri(window.location.href)));
  };

  /** Signs out here and at Keycloak; this device's data stays. */
  signOut = (): void => {
    if (!this.#session) return;
    this.#stopSync();
    this.#session.signOut(window.location.href);
  };

  /** Signs out on this device only (before its local data is cleared). */
  forget = (): void => {
    if (!this.#session) return;
    this.#stopSync();
    this.#session.forget();
  };

  /**
   * Deletes the data kept with the account and signs out; this device's data stays. It takes
   * its turn with the syncs of every tab, so none writes the data back in between.
   */
  deleteSynced = async (): Promise<void> => {
    const session = this.#session;
    if (!session || this.deletion === "busy") return;
    this.deletion = "busy";
    const sub = this.profile?.sub;
    const signInId = session.signInId();
    try {
      await exclusive(async () => {
        // Another tab may have signed in as someone else, unseen here or while this one waited.
        if (session.signInId() !== signInId || session.profile()?.sub !== sub)
          throw new Error("another sign-in took over");
        const token = await session.accessToken();
        if (!token) {
          this.#refresh();
          throw new Error("signed out");
        }
        await api.remove(token);
        if (session.signInId() === signInId) this.signOut();
      });
      this.deletion = "idle";
    } catch {
      this.deletion = "failed";
    }
  };

  syncNow = (): void => {
    void this.#engine?.run();
  };

  #stopSync(): void {
    supporter.leave();
    this.#engine?.stop();
    this.#engine = null;
    this.profile = null;
    this.admin = false;
    this.status = "idle";
    this.syncedAt = null;
    this.deletion = "idle";
  }
}

export const account = new AccountState();
