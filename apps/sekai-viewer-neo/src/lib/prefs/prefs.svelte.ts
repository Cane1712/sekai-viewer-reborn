import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import { MediaQuery } from "svelte/reactivity";
import {
  levelFx,
  motionAttributes,
  resolveFx,
  resolveLevel,
  speedScale,
  type MotionFx,
  type MotionLevel
} from "#lib/motion/fx.js";
import { effectOrigin } from "#lib/motion/motion-on.js";
import {
  autoAccent,
  type Accent,
  chromeColor,
  derivePalette,
  paletteCss,
  PALETTE_VERSION,
  seedOf,
  type ThemePalette
} from "#lib/theme/palette.js";
import {
  changedPrefCount,
  defaultPrefs,
  readPrefs,
  resolveDark,
  samePref,
  savePref,
  SETTINGS_STAMP_STORAGE_KEY,
  syncedPrefKeys,
  THEME_CSS_STORAGE_KEY,
  writeStorage,
  type Prefs
} from "./prefs.js";

const systemDark = new MediaQuery("prefers-color-scheme: dark", false);
const systemReduce = new MediaQuery("prefers-reduced-motion: reduce", false);

const THEME_STYLE_ID = "neo-theme";

/**
 * The visitor's settings as reactive state. `load()` reads them once in the browser; `set()`
 * saves one and applies it to <html> right away (see `apply`).
 */
class PrefsState {
  #spreading = false;
  #appliedCss: string | null = null;
  /** The first apply only syncs what the head script already painted: no animation. */
  #applied = false;

  current = $state<Prefs>({ ...defaultPrefs });
  /** Whether `current` holds the saved settings yet (they are read once the layout mounts). */
  loaded = $state(false);

  dark = $derived(resolveDark(this.current.themeMode, systemDark.current));
  level: MotionLevel = $derived(resolveLevel(this.current.motion, systemReduce.current));
  fx: MotionFx = $derived(resolveFx(this.level, this.current.customFx));
  reducedMotion = $derived(this.level === "off");
  /** Whether the launch animation or the page-change panel is on (settings › Animations › Loading screens). */
  loadingScreens = $derived(this.fx.intro !== "off" || this.fx.page === "wipe");
  /** How much longer every animation takes (settings › Animation speed). */
  scale = $derived(speedScale[this.current.speed]);
  seed = $derived(seedOf(this.current.theme));
  palette: ThemePalette = $derived(derivePalette(this.seed));
  /** The "now" accent in use: the visitor's, or on Auto the one farthest from the theme color. */
  accent: Accent = $derived(
    this.current.accent === "auto" ? autoAccent(this.seed) : this.current.accent
  );

  /** How many settings differ from the defaults (settings › Restore defaults). */
  changed = $derived(changedPrefCount(this.current));

  load(): void {
    this.current = readPrefs();
    this.loaded = true;
    this.#appliedCss = document.getElementById(THEME_STYLE_ID)?.textContent ?? null;
  }

  set<K extends keyof Prefs>(key: K, value: Prefs[K]): void {
    if (this.current[key] === value) return;
    this.current[key] = value;
    savePref(key, value, PUBLIC_SHARED_COOKIE_DOMAIN);
    if (syncedPrefKeys.includes(key)) this.syncedChanged();
  }

  readonly #syncedListeners = new Set<() => void>();

  /**
   * Calls `listener` each time a setting that follows the account changes in this tab. Returns
   * the unsubscribe function.
   */
  onSyncedChange(listener: () => void): () => void {
    this.#syncedListeners.add(listener);
    return () => this.#syncedListeners.delete(listener);
  }

  /** Records that a synced setting changed now (`neo_settings_at`) and tells the listeners. */
  syncedChanged(now = Date.now()): void {
    writeStorage(SETTINGS_STAMP_STORAGE_KEY, String(now));
    for (const listener of this.#syncedListeners) listener();
  }

  /** Puts every setting back to its default (not the local data: oshi, favorites, history…). */
  reset(): void {
    for (const key of Object.keys(defaultPrefs) as (keyof Prefs)[]) {
      // My servers is an answer about the visitor's games, kept like the local data.
      if (key === "playedRegions" || key === "declinedRegions") continue;
      if (!samePref(this.current[key], defaultPrefs[key])) {
        this.set(key, structuredClone(defaultPrefs[key]));
      }
    }
  }

  /** Chooses a motion level; "custom" starts from the effects of the level in use. */
  setLevel(level: MotionLevel | "auto"): void {
    if (level === "custom" && this.level !== "custom") {
      this.set("customFx", { ...this.fx });
    }
    this.set("motion", level);
  }

  setFx<K extends keyof MotionFx>(key: K, value: MotionFx[K]): void {
    this.set("customFx", { ...this.current.customFx, [key]: value });
  }

  /**
   * Turns the launch animation and the page-change panel on or off together. Off keeps a slide
   * or no page change as chosen and swaps the panel for a fade. Ends on Standard when the
   * effects match it, else on Custom.
   */
  setLoadingScreens(on: boolean): void {
    const next: MotionFx = {
      ...this.fx,
      intro: on ? "load" : "off",
      page: on ? "wipe" : this.fx.page === "wipe" ? "fade" : this.fx.page
    };
    if (samePref(next, levelFx.standard)) {
      this.set("motion", "standard");
      return;
    }
    this.set("customFx", next);
    this.set("motion", "custom");
  }

  /**
   * Mirrors the settings onto <html>. A change of color mode or theme color spreads in a
   * circle from where it was made (a view transition), when that effect is on.
   */
  apply(root: HTMLElement): void {
    const dark = this.dark;
    const css = paletteCss(this.palette);
    const attributes = motionAttributes(this.level, this.fx);
    root.dataset.motion = attributes.motion;
    root.dataset.fx = attributes.fx;
    root.dataset.page = attributes.page;
    root.dataset.intro = attributes.intro;
    root.style.setProperty("--motion-scale", String(this.scale));
    const accent = this.accent;
    const setAccent = () => {
      if (accent === "rose") delete root.dataset.accent;
      else root.dataset.accent = accent;
    };

    const darkChanged = root.classList.contains("dark") !== dark;
    const themeChanged = this.#appliedCss !== css;
    if (darkChanged || themeChanged) {
      // On Auto the accent follows the theme color, so it changes inside the same spread.
      const update = () => {
        root.classList.toggle("dark", dark);
        this.#writeTheme(css);
        setAccent();
      };
      if (this.#applied) this.#change(root, update);
      else update();
    } else {
      setAccent();
    }
    this.#applied = true;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", chromeColor(this.palette, dark));
  }

  #writeTheme(css: string): void {
    this.#appliedCss = css;
    const isDefault = this.seed === seedOf(defaultPrefs.theme);
    let style = document.getElementById(THEME_STYLE_ID);
    if (isDefault) {
      style?.remove();
      writeStorage(THEME_CSS_STORAGE_KEY, null);
      return;
    }
    if (!style) {
      style = document.createElement("style");
      style.id = THEME_STYLE_ID;
      document.head.append(style);
    }
    style.textContent = css;
    writeStorage(
      THEME_CSS_STORAGE_KEY,
      JSON.stringify({
        v: PALETTE_VERSION,
        css,
        light: chromeColor(this.palette, false),
        dark: chromeColor(this.palette, true),
        accent: autoAccent(this.seed)
      })
    );
  }

  #change(root: HTMLElement, update: () => void): void {
    if (this.reducedMotion) {
      update();
      return;
    }
    if (
      !this.fx.spread ||
      !document.startViewTransition ||
      this.#spreading ||
      root.dataset.navDir
    ) {
      root.classList.add("theme-fading");
      update();
      window.setTimeout(() => root.classList.remove("theme-fading"), 240);
      return;
    }
    const { x, y } = effectOrigin(performance.now());
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.style.setProperty("--spread-x", `${x}px`);
    root.style.setProperty("--spread-y", `${y}px`);
    root.style.setProperty("--spread-r", `${radius}px`);
    root.dataset.themeSpread = "";
    this.#spreading = true;
    const transition = document.startViewTransition(update);
    // Skipped when the page is hidden; the update still runs.
    transition.ready.catch(() => {});
    void transition.finished.finally(() => {
      delete root.dataset.themeSpread;
      this.#spreading = false;
    });
  }
}

export const prefs = new PrefsState();
