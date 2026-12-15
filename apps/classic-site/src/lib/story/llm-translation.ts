// A scenario's lines, sent in batches to the visitor's provider and kept per scenario under the
// keys the player's text resolver reads.

import {
  callWithStructuredOutput,
  toLlmApiConfig,
  type LlmApiConfig
} from "#classic/story/llm-client.js";
import type { LlmTranslationSettings } from "#classic/story/llm-settings.js";
import {
  SnippetAction,
  SpecialEffectType,
  type IScenarioData
} from "#media-lab/lib/story/scenario-types.js";

export type TranslationItemType = "talk" | "fullscreen" | "telop";

export interface TranslationItem {
  type: TranslationItemType;
  refIdx: number;
  text: string;
  speaker?: string;
  motions?: string[];
  facials?: string[];
  monologue?: boolean;
}

export const TRANSLATION_CHUNK_SIZE = 40;

const CACHE_KEY_PREFIX: Record<TranslationItemType, string> = {
  talk: "talk_",
  fullscreen: "fullscreen_texts_",
  telop: "telop_"
};

export const translationKey = (item: Pick<TranslationItem, "type" | "refIdx">): string =>
  `${CACHE_KEY_PREFIX[item.type]}${item.refIdx}`;

/** Every translatable line in snippet order, so scene headers precede their dialogue. */
export const collectTranslationItems = (scenario: IScenarioData): TranslationItem[] => {
  const items: TranslationItem[] = [];
  for (const snippet of scenario.Snippets ?? []) {
    const refIdx = snippet.ReferenceIndex;
    if (snippet.Action === SnippetAction.Talk) {
      const talk = scenario.TalkData?.[refIdx];
      if (!talk?.Body?.trim()) continue;
      const named = (name: "MotionName" | "FacialName"): string[] =>
        (talk.Motions ?? [])
          .map((motion) => motion[name]?.trim())
          .filter((value): value is string => Boolean(value));
      const motions = named("MotionName");
      const facials = named("FacialName");
      items.push({
        type: "talk",
        refIdx,
        text: talk.Body,
        speaker: talk.WindowDisplayName?.trim() || undefined,
        motions: motions.length ? motions : undefined,
        facials: facials.length ? facials : undefined,
        monologue: talk.LipSync === 2
      });
    } else if (snippet.Action === SnippetAction.SpecialEffect) {
      const effect = scenario.SpecialEffectData?.[refIdx];
      if (!effect?.StringVal?.trim()) continue;
      if (effect.EffectType === SpecialEffectType.FullScreenText) {
        items.push({ type: "fullscreen", refIdx, text: effect.StringVal });
      } else if (effect.EffectType === SpecialEffectType.Telop) {
        items.push({ type: "telop", refIdx, text: effect.StringVal });
      }
    }
  }
  return items;
};

export const formatItemLine = (item: TranslationItem, index: number): string => {
  const context: string[] = [];
  if (item.speaker) context.push(item.speaker);
  if (item.motions?.length) context.push(`motion: ${item.motions.join(", ")}`);
  if (item.facials?.length) context.push(`face: ${item.facials.join(", ")}`);
  if (item.monologue) context.push("monologue");
  const contextText = context.length ? ` (${context.join(" | ")})` : "";
  return `[${index + 1}] [${item.type.toUpperCase()}]${contextText} ${item.text}`;
};

export const createUserMessage = (items: TranslationItem[]): string =>
  items.map(formatItemLine).join("\n\n");

export const buildTranslationSchema = (expectedCount: number) => ({
  type: "object",
  properties: {
    translations: {
      type: "array",
      items: { type: "string" },
      minItems: expectedCount,
      maxItems: expectedCount
    }
  },
  required: ["translations"],
  additionalProperties: false
});

export const createSystemPrompt = (
  targetLanguage: string,
  sourceLanguage: string,
  additionalSystemPrompt: string,
  ragContext = ""
): string => {
  const base = `You are a professional translator specializing in ${sourceLanguage} to ${targetLanguage} translation for Project Sekai: Colorful Stage (プロセカ), a mobile rhythm game featuring Hatsune Miku and Virtual Singers.
${ragContext ? `\n${ragContext}\n` : ""}

SAFETY GUIDELINES:
- Only translate the provided text content, do not generate new content
- If you encounter inappropriate content, translate it objectively without enhancement
- Do not add personal opinions, commentary, or interpretations
- Maintain professional neutrality in all translations
- Do not translate content that could be political, harmful, illegal, or violate platform policies
- If uncertain about content appropriateness, provide a conservative translation or skip the problematic section

CRITICAL FORMATTING REQUIREMENTS:
- Preserve the emotional tone and dramatic impact of the original dialogue
- Maintain character voice consistency throughout the conversation
- Keep the natural flow and rhythm of speech appropriate for ${targetLanguage}
- If unsure about specific game context, prioritize natural ${targetLanguage} expression while preserving emotional intent

RESPONSE FORMAT:
Respond with a JSON object matching the provided schema. The "translations" array must contain exactly one string per input line, in the same order as the numbered inputs ([1], [2], ...). Do not add explanations, notes, or any text outside the JSON object.

INPUT FORMAT:
Each input line is one of three labelled forms, given in story order:
  [n] [TALK] (Speaker | motion: <names> | face: <names> | monologue) text
  [n] [FULLSCREEN] text
  [n] [TELOP] text

The bracket tag and any parenthesised context are metadata only — do NOT echo them in the translation. Use them as cues for register, voice, tone, and scene state:
- Speaker names disambiguate pronouns and choose register; keep character voice consistent across lines that share the same speaker.
- "motion" / "face" tokens are raw Live2D motion/expression names (e.g. smile_01, ang_03_a). They describe the actor's pose and emotion; use them to pick wording but never reproduce them.
- "monologue" marks an unvoiced inner thought (in-game wrapped in parentheses). Use an inner-thought register in the translation if the target language has one.
- FULLSCREEN lines are usually scene titles / intertitles; TELOP lines are usually location superscripts. When a FULLSCREEN or TELOP line precedes a run of TALK lines, treat it as context (a scene header) for the dialogue that follows — never as dialogue itself.

Example response for 3 inputs:
{
  "translations": [
    "translated text for input 1",
    "translated text for input 2",
    "translated text for input 3"
  ]
}`;
  const userPrompt = additionalSystemPrompt.trim();
  if (!userPrompt) return base;
  return `${base}

ADDITIONAL INSTRUCTIONS FROM THE USER (apply on top of the above; never override the response format):
${userPrompt}`;
};

// The player draws the translation above the original and moves the original down by the
// translation's height, so a long translation pushes the original out of the dialog box. On the
// player's 400-unit-high landscape stage the text starts 35 units into an 85-unit box; three
// original lines take 39 to 48 units, which leaves room for three translated lines of 12 units.
// A translated row holds about 72 half-width characters at the narrowest (portrait) wrap width.
export const TRANSLATION_MAX_LINES = 3;
export const TRANSLATION_LINE_COLUMNS = 72;

// East Asian wide and full-width characters, and astral symbols such as emoji, take two columns.
const WIDE_CHARACTER =
  /[ᄀ-ᅟ⺀-〾ぁ-㏿㐀-䶿一-鿿ꀀ-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]|[\u{1F000}-\u{3FFFD}]/u;

const columns = (character: string): number => (WIDE_CHARACTER.test(character) ? 2 : 1);

/**
 * A translation the dialog box can show with the original below it: blank lines and runs of
 * spaces collapsed, lines past the last allowed one joined onto it, and text past the estimated
 * room cut with an ellipsis.
 */
export const fitTranslationToDialog = (text: string): string => {
  const lines = text
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  if (lines.length > TRANSLATION_MAX_LINES) {
    lines.splice(
      TRANSLATION_MAX_LINES - 1,
      Infinity,
      lines.slice(TRANSLATION_MAX_LINES - 1).join(" ")
    );
  }
  const fitted: string[] = [];
  let rowsLeft = TRANSLATION_MAX_LINES;
  for (const line of lines) {
    const characters = [...line];
    const width = characters.reduce((sum, character) => sum + columns(character), 0);
    const rows = Math.max(1, Math.ceil(width / TRANSLATION_LINE_COLUMNS));
    if (rows <= rowsLeft) {
      fitted.push(line);
      rowsLeft -= rows;
      if (rowsLeft === 0) break;
      continue;
    }
    // Room for the ellipsis, which can be a wide character in some fonts.
    let room = rowsLeft * TRANSLATION_LINE_COLUMNS - 2;
    let cut = "";
    for (const character of characters) {
      room -= columns(character);
      if (room < 0) break;
      cut += character;
    }
    fitted.push(`${cut.trimEnd()}…`);
    break;
  }
  return fitted.join("\n");
};

/**
 * The batch's translations in input order, fitted to the dialog box; null when the reply is
 * unusable or has the wrong length, so no translation lands on the wrong line.
 */
export const parseBatchResponse = (response: string, expectedCount: number): string[] | null => {
  if (!response) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(response);
  } catch {
    const start = response.indexOf("{");
    const end = response.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      parsed = JSON.parse(response.slice(start, end + 1));
    } catch {
      return null;
    }
  }
  const translations =
    parsed !== null && typeof parsed === "object" && "translations" in parsed
      ? (parsed as { translations: unknown }).translations
      : undefined;
  if (!Array.isArray(translations) || translations.length !== expectedCount) return null;
  return translations.map((value: unknown) =>
    typeof value === "string" ? fitTranslationToDialog(value) : ""
  );
};

export type StructuredCall = (
  config: LlmApiConfig,
  systemPrompt: string,
  userMessage: string,
  schema: object,
  options: { signal?: AbortSignal }
) => Promise<string>;

/** Keyed like the player's text resolver. */
export type ScenarioTranslations = Map<string, string>;

/**
 * Throws when the provider fails or returns nothing usable. `complete` is false when a batch's
 * reply was unusable, so its lines stay in the original.
 */
export const translateScenario = async (
  scenario: IScenarioData,
  settings: LlmTranslationSettings,
  options: {
    signal?: AbortSignal;
    call?: StructuredCall;
    sourceLanguage?: string;
    ragContext?: string;
  } = {}
): Promise<{ translations: ScenarioTranslations; complete: boolean }> => {
  const result: ScenarioTranslations = new Map();
  let complete = true;
  const items = collectTranslationItems(scenario);
  if (items.length === 0) return { translations: result, complete };
  const provider = settings.llmTranslationProvider;
  const config = toLlmApiConfig(provider, settings.llmConfigs[provider]);
  const call = options.call ?? callWithStructuredOutput;
  const systemPrompt = createSystemPrompt(
    settings.targetLanguage,
    options.sourceLanguage ?? "Japanese",
    settings.additionalSystemPrompt,
    options.ragContext
  );
  for (let start = 0; start < items.length; start += TRANSLATION_CHUNK_SIZE) {
    options.signal?.throwIfAborted();
    const batch = items.slice(start, start + TRANSLATION_CHUNK_SIZE);
    const response = await call(
      config,
      systemPrompt,
      createUserMessage(batch),
      buildTranslationSchema(batch.length),
      { signal: options.signal }
    );
    const translations = parseBatchResponse(response, batch.length);
    if (!translations) {
      complete = false;
      continue;
    }
    translations.forEach((translation, index) => {
      const item = batch[index];
      if (translation && translation !== item.text) result.set(translationKey(item), translation);
    });
  }
  options.signal?.throwIfAborted();
  if (result.size === 0)
    throw new Error("The translation provider returned no usable translations");
  return { translations: result, complete };
};

// Per-scenario cache for this page session: revisiting a story reuses its translation until
// the visitor asks for a new one. Keyed by every setting that changes the translation.
const cache = new Map<string, ScenarioTranslations>();

export const translationCacheKey = (
  scenarioId: string,
  settings: LlmTranslationSettings
): string => {
  const provider = settings.llmTranslationProvider;
  const { model, endpoint } = settings.llmConfigs[provider];
  return JSON.stringify([
    scenarioId,
    provider,
    model,
    endpoint,
    settings.targetLanguage,
    settings.additionalSystemPrompt
  ]);
};

export const getCachedTranslations = (key: string): ScenarioTranslations | undefined =>
  cache.get(key);
export const setCachedTranslations = (key: string, value: ScenarioTranslations): void => {
  cache.set(key, value);
};
export const clearCachedTranslations = (key: string): void => {
  cache.delete(key);
};

/**
 * With "show original" on, the original stays the main line and the translation sits above it;
 * off, the translation replaces the original.
 */
export const resolveTranslatedText = (
  translations: ScenarioTranslations | null,
  showOriginalText: boolean,
  key: string,
  original: string
): { displayText: string; translatedText: string | null } => {
  const translated = translations?.get(key) ?? null;
  if (!translated) return { displayText: original, translatedText: null };
  return showOriginalText
    ? { displayText: original, translatedText: translated }
    : { displayText: translated, translatedText: null };
};
