// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ACCENT_STORAGE_KEY, CUSTOM_FX_STORAGE_KEY, SPEED_STORAGE_KEY } from "#lib/prefs/prefs.js";
import { BACKUP_FORMAT, emptyLocalData } from "./local-data.js";

const prefsLoad = vi.hoisted(() => vi.fn());
const prefsSyncedChanged = vi.hoisted(() => vi.fn());
vi.mock("#lib/prefs/prefs.svelte.js", () => ({
  prefs: { load: prefsLoad, syncedChanged: prefsSyncedChanged }
}));

const modules = async () => {
  vi.resetModules();
  const { local } = await import("./local-store.svelte.js");
  const backup = await import("./backup.js");
  return { local, ...backup };
};

const backupText = (data: object, settings?: object): string =>
  JSON.stringify({ format: BACKUP_FORMAT, version: 1, data, ...(settings && { settings }) });

beforeEach(() => {
  localStorage.clear();
  prefsLoad.mockReset();
  prefsSyncedChanged.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("exportBackup", () => {
  const download = () => {
    const created: Blob[] = [];
    const createObjectURL = vi.fn((blob: Blob) => {
      created.push(blob);
      return "blob:backup";
    });
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const clicked: HTMLAnchorElement[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement
    ) {
      clicked.push(this);
    });
    return { created, clicked, revokeObjectURL };
  };

  it("downloads one dated JSON file with the local data and the settings that are set", async () => {
    const { local, exportBackup } = await modules();
    local.merge({ data: { oshi: [4, 9] } });
    localStorage.setItem(SPEED_STORAGE_KEY, "fast");
    localStorage.setItem(ACCENT_STORAGE_KEY, "amber");
    const { created, clicked } = download();
    const now = new Date(2026, 11, 15, 12).getTime();

    const result = exportBackup(now);

    expect(result.name).toBe("sekai-viewer-neo-backup-2026-12-15.json");
    expect(clicked).toHaveLength(1);
    expect(clicked[0]?.download).toBe(result.name);
    expect(clicked[0]?.href).toBe("blob:backup");
    expect(created[0]?.type).toBe("application/json");
    expect(result.size).toBe(created[0]?.size);
    const file = JSON.parse(await created[0]!.text()) as Record<string, unknown>;
    expect(file).toMatchObject({
      format: BACKUP_FORMAT,
      exportedAt: new Date(now).toISOString(),
      settings: { [SPEED_STORAGE_KEY]: "fast", [ACCENT_STORAGE_KEY]: "amber" }
    });
    expect((file.data as { oshi: number[] }).oshi).toEqual([4, 9]);
  });

  it("frees the file's address a second later", async () => {
    const { exportBackup } = await modules();
    vi.useFakeTimers();
    const { revokeObjectURL } = download();
    exportBackup(0);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:backup");
  });

  it("carries the data alone when storage cannot be read", async () => {
    const { created } = download();
    const { exportBackup } = await modules();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    exportBackup(0);
    const file = JSON.parse(await created[0]!.text()) as { settings: object };
    expect(file.settings).toEqual({});
  });
});

describe("restoreBackup", () => {
  it("refuses text that is not a backup and changes nothing", async () => {
    const { local, restoreBackup } = await modules();
    expect(restoreBackup("{broken")).toBe(false);
    expect(restoreBackup(JSON.stringify([1, 2]))).toBe(false);
    expect(restoreBackup(JSON.stringify({ format: "other", data: { oshi: [1] } }))).toBe(false);
    expect(local.data).toEqual(emptyLocalData());
    expect(prefsLoad).not.toHaveBeenCalled();
  });

  it("merges the data into what is here", async () => {
    const { local, restoreBackup } = await modules();
    local.toggleOshi(1);
    expect(restoreBackup(backupText({ oshi: [1, 2], accounts: { jp: { owned: [8] } } }))).toBe(
      true
    );
    expect(local.data.oshi).toEqual([1, 2]);
    expect(local.data.accounts.jp?.owned).toEqual([8]);
    expect(prefsLoad).not.toHaveBeenCalled();
  });

  it("keeps each server's account on its server", async () => {
    const { local, restoreBackup } = await modules();
    const text = JSON.stringify({
      format: BACKUP_FORMAT,
      version: 1,
      data: { accounts: { jp: { owned: [1] }, en: { wanted: [2] } } }
    });
    expect(restoreBackup(text)).toBe(true);
    expect(local.data.accounts.jp?.owned).toEqual([1]);
    expect(local.data.accounts.en?.wanted).toEqual([2]);
    expect(local.data.accounts.tw).toBeUndefined();
  });

  it("takes a setting only where none is set, and reloads the settings once", async () => {
    const { restoreBackup } = await modules();
    localStorage.setItem(ACCENT_STORAGE_KEY, "coral");
    const ok = restoreBackup(
      backupText(
        {},
        {
          [ACCENT_STORAGE_KEY]: "amber",
          [SPEED_STORAGE_KEY]: "fast",
          [CUSTOM_FX_STORAGE_KEY]: 5,
          notASetting: "x"
        }
      )
    );
    expect(ok).toBe(true);
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("coral");
    expect(localStorage.getItem(SPEED_STORAGE_KEY)).toBe("fast");
    expect(localStorage.getItem(CUSTOM_FX_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem("notASetting")).toBeNull();
    expect(prefsLoad).toHaveBeenCalledTimes(1);
    expect(prefsSyncedChanged).toHaveBeenCalledTimes(1);
  });

  it("does not reload the settings when every one was already set", async () => {
    const { restoreBackup } = await modules();
    localStorage.setItem(SPEED_STORAGE_KEY, "slow");
    expect(restoreBackup(backupText({}, { [SPEED_STORAGE_KEY]: "fast" }))).toBe(true);
    expect(localStorage.getItem(SPEED_STORAGE_KEY)).toBe("slow");
    expect(prefsLoad).not.toHaveBeenCalled();
  });

  it("writes no setting over storage that cannot be read", async () => {
    const { restoreBackup } = await modules();
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    expect(restoreBackup(backupText({}, { [SPEED_STORAGE_KEY]: "fast" }))).toBe(true);
    expect(setItem).not.toHaveBeenCalled();
    expect(prefsLoad).not.toHaveBeenCalled();
  });
});
