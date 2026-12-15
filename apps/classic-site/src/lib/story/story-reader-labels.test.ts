import type { I18nTranslator } from "@platform/i18n-runtime";
import { describe, expect, it } from "vitest";
import { getEnglishMessages } from "#classic/i18n/runtime.js";
import {
  categoryLabels,
  live2dLabels,
  mysekaiTalkLabels,
  playerControlLabels,
  readerExtraLabels,
  readerNavLabels,
  readerStateLabels,
  selectorFilterLabels,
  selectorLabels,
  snippetLabels,
  storyHeaderLabels
} from "./story-reader-labels.js";

// Records every key looked up and answers with a marker, so unresolved keys can be told apart.
const recordingTranslator = (): { translate: I18nTranslator; keys: string[] } => {
  const keys: string[] = [];
  return {
    keys,
    translate: (key) => {
      keys.push(key);
      return `<${key}>`;
    }
  };
};

const leaves = (value: unknown): unknown[] =>
  value !== null && typeof value === "object" ? Object.values(value).flatMap(leaves) : [value];

const englishFor = (pathname: string): I18nTranslator => {
  const messages = getEnglishMessages(pathname);
  return (key, fallback) => (key in messages ? messages[key] : (fallback ?? `MISSING:${key}`));
};

const labelSets = (translate: I18nTranslator) => ({
  categoryLabels: categoryLabels(translate),
  selectorLabels: selectorLabels(translate),
  readerStateLabels: readerStateLabels(translate),
  snippetLabels: snippetLabels(translate),
  storyHeaderLabels: storyHeaderLabels(translate),
  live2dLabels: live2dLabels(translate),
  mysekaiTalkLabels: mysekaiTalkLabels(translate),
  readerNavLabels: readerNavLabels(translate),
  readerExtraLabels: readerExtraLabels(translate),
  playerControlLabels: playerControlLabels(translate)
});

describe("story reader labels", () => {
  it.each([["/story-reader"], ["/live2d/story-reader/jp/eventStory/1"]])(
    "resolve every key in the bundled English of %s",
    (pathname) => {
      const missing = leaves(labelSets(englishFor(pathname))).filter(
        (value) => typeof value === "string" && value.startsWith("MISSING:")
      );
      expect(missing).toEqual([]);
    }
  );

  it("labels each story category", () => {
    const { translate } = recordingTranslator();
    expect(categoryLabels(translate)).toEqual({
      eventStory: "<storyReader.selectValue.eventStory>",
      unitStory: "<storyReader.selectValue.unitStory>",
      charaStory: "<storyReader.selectValue.charaStory>",
      cardStory: "<storyReader.selectValue.cardStory>",
      areaTalk: "<storyReader.selectValue.areaTalk>",
      specialStory: "<storyReader.selectValue.specialStory>",
      mysekaiTalk: "<storyReader.selectValue.mysekaiTalk>",
      liveTalk: "<storyReader.selectValue.liveTalk>"
    });
  });

  it("nests the filter labels in the selector labels", () => {
    const { translate } = recordingTranslator();
    const labels = selectorLabels(translate);
    expect(labels.title).toBe("<shared.nav.storyReader>");
    expect(labels.grid.empty).toBe("<storyReader.state.notFound>");
    expect(labels.filter.eventTypes.world_bloom).toBe("<shared.game.eventType.worldLink>");
  });
});

describe("selectorFilterLabels", () => {
  const filter = selectorFilterLabels(englishFor("/story-reader"), "en");

  it("counts events and cards with plurals", () => {
    expect(filter.eventCount(1)).toBe("1 event");
    expect(filter.eventCount(3)).toBe("3 events");
    expect(filter.cardCount(1)).toBe("1 card");
    expect(filter.cardCount(0)).toBe("0 cards");
  });

  it("formats counts in the given locale", () => {
    const german = selectorFilterLabels(englishFor("/story-reader"), "de");
    expect(german.eventCount(1200)).toContain("1.200");
  });

  it("labels each attribute and skill filter", () => {
    expect(Object.keys(filter.attrs)).toEqual(["cute", "mysterious", "cool", "happy", "pure"]);
    expect(Object.keys(filter.skills)).toEqual([
      "score_up",
      "judgment_up",
      "life_recovery",
      "perfect_score_up",
      "life_score_up"
    ]);
  });
});
