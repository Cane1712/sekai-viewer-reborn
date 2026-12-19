<script lang="ts">
  // The story reader (spec III.7): a chapter's text or its Live2D stage, its progress and the way
  // to the chapters around it. The browser reads the scenario from the storage host; each chapter
  // (and its text once loaded) gets a fresh body, so its position and playback start over.
  // A virtual live's MC part is read from its own script (text only): its speakers are 3D
  // models, named through `/api/character3d`.
  import {
    mcTalks,
    mcVoicePath,
    scenarioLines,
    type McTalk,
    type StoryLine
  } from "@platform/sekai-domain";
  import { characterName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { useText } from "#lib/i18n/context.js";
  import type { StoryData } from "#lib/server/loaders/stories.js";
  import { useView } from "../view-context.js";
  import ReaderBody from "./ReaderBody.svelte";

  let { data }: { data: StoryData } = $props();
  const text = useText();
  const view = useView();

  const sourceTitle = $derived(
    data.source.kind === "character"
      ? characterName(text(), data.source.id)
      : (data.source.title ?? "")
  );
  const chapterTitle = $derived(
    data.source.kind === "character"
      ? text().t("reader.selfIntro")
      : data.source.kind === "live"
        ? text().f("reader.mcN", { n: data.chapter.no })
        : data.chapter.title
  );

  /** An MC part's lines: its speakers by name (`cast`: 3D model → game character). */
  const mcLines = (
    talks: readonly McTalk[],
    cast: Readonly<Record<string, number>>,
    bundle: string
  ): StoryLine[] =>
    talks.map((talk) => {
      const characterId = talk.character3dId === null ? null : (cast[talk.character3dId] ?? null);
      const name = characterId === null ? (talk.name ?? "") : characterName(text(), characterId);
      const voice = talk.voiceKey ? [mcVoicePath(bundle, talk.voiceKey)] : [];
      return name === ""
        ? { kind: "narration", text: talk.text, voice }
        : { kind: "talk", name, text: talk.text, characterId, voice, monologue: false };
    });

  /** The game characters of an MC part's speakers; none when they cannot be looked up. */
  const readCast = async (talks: readonly McTalk[]): Promise<Record<string, number>> => {
    const ids = [...new Set(talks.flatMap((talk) => talk.character3dId ?? []))];
    if (ids.length === 0) return {};
    try {
      const response = await fetch(`/api/character3d/${data.region}?ids=${ids.join(",")}`);
      return response.ok ? ((await response.json()) as Record<string, number>) : {};
    } catch {
      return {};
    }
  };

  type Script = {
    readonly key: string;
    readonly lines: StoryLine[] | null;
    /** The scenario document, for the stage. */
    readonly scenario: unknown;
    readonly failed: boolean;
  };
  let script = $state.raw<Script>({ key: "", lines: null, scenario: null, failed: false });
  const current = $derived<Script>(
    script.key === data.chapter.readingKey
      ? script
      : { key: data.chapter.readingKey, lines: null, scenario: null, failed: false }
  );

  $effect(() => {
    const key = data.chapter.readingKey;
    const url = assets.url(data.region, data.scenarioPath);
    const isCardStory = data.kind === "card";
    const mc = data.mc;
    let active = true;
    // The storage host fails a request now and then: try once more before giving up.
    const read = (): Promise<unknown> =>
      fetch(url).then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<unknown>;
      });
    read()
      .catch(read)
      .then(async (scenario) => {
        if (mc) {
          const talks = mcTalks(scenario, mc.format);
          const cast = await readCast(talks);
          if (active)
            script = {
              key,
              lines: mcLines(talks, cast, mc.assetBundleName),
              scenario: null,
              failed: false
            };
          return;
        }
        if (active)
          script = {
            key,
            lines: scenarioLines(scenario, { isCardStory }),
            scenario,
            failed: false
          };
      })
      .catch(() => {
        if (active) script = { key, lines: null, scenario: null, failed: true };
      });
    return () => {
      active = false;
    };
  });
</script>

<svelte:head>
  {#if view.mode === "page"}
    <title>{text().f("page.title", { page: `${sourceTitle} · ${chapterTitle}` })}</title>
  {/if}
</svelte:head>

{#key `${current.key}:${current.lines === null ? (current.failed ? "failed" : "loading") : "ready"}`}
  <ReaderBody
    {data}
    lines={current.lines}
    scenario={current.scenario}
    failed={current.failed}
    {sourceTitle}
    {chapterTitle}
  />
{/key}
