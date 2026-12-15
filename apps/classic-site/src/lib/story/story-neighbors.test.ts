import { describe, expect, it } from "vitest";
import type { StoryMasterCollections } from "#media-lab/lib/story/story-identity.js";
import { noStoryNeighbors, resolveStoryNeighbors } from "#classic/story/story-neighbors.js";

const episode = (episodeNo: number, title: string) => ({
  id: episodeNo,
  chapterNo: 0,
  episodeNo,
  title,
  assetbundleName: `ep${episodeNo}`,
  scenarioId: `sc${episodeNo}`
});

const collections = {
  unitStories: [
    {
      unit: "light_sound",
      seq: 1,
      // Deliberately out of order to prove the sort.
      chapters: [
        {
          id: 2,
          unit: "light_sound",
          chapterNo: 2,
          title: "Chapter 2",
          assetbundleName: "c2",
          episodes: [episode(1, "Second chapter opener")]
        },
        {
          id: 1,
          unit: "light_sound",
          chapterNo: 1,
          title: "Chapter 1",
          assetbundleName: "c1",
          episodes: [episode(2, "Middle"), episode(1, "Opening")]
        }
      ]
    }
  ]
} as unknown as StoryMasterCollections;

describe("resolveStoryNeighbors", () => {
  it("has no previous neighbour for the first episode", () => {
    expect(resolveStoryNeighbors("unit", "light_sound-1-1", collections)).toEqual({
      previous: null,
      next: { storyId: "light_sound-1-2", title: "Chapter 1 · Middle" }
    });
  });

  it("links across a chapter boundary in chapter order", () => {
    expect(resolveStoryNeighbors("unit", "light_sound-1-2", collections)).toEqual({
      previous: { storyId: "light_sound-1-1", title: "Chapter 1 · Opening" },
      next: { storyId: "light_sound-2-1", title: "Chapter 2 · Second chapter opener" }
    });
  });

  it("has no next neighbour for the last episode", () => {
    expect(resolveStoryNeighbors("unit", "light_sound-2-1", collections).next).toBeNull();
  });

  it("orders event, special, card, profile and area talk neighbours within their own list", () => {
    const more = {
      ...collections,
      eventStories: [
        {
          id: 1,
          eventId: 7,
          assetbundleName: "e7",
          eventStoryEpisodes: [episode(2, "Two"), episode(1, "One"), episode(3, "Three")]
        }
      ],
      specialStories: [
        {
          id: 4,
          title: "Special",
          assetbundleName: "s4",
          episodes: [episode(1, "A"), episode(2, "B")]
        }
      ],
      cardEpisodes: [
        { id: 11, cardId: 5, title: "Front", scenarioId: "c11" },
        { id: 12, cardId: 5, title: "Back", scenarioId: "c12" },
        { id: 13, cardId: 6, title: "Other card", scenarioId: "c13" }
      ],
      characterProfiles: [
        { characterId: 2, scenarioId: "p2" },
        { characterId: 1, scenarioId: "p1" }
      ],
      actionSets: [
        { id: 30, areaId: 3, scenarioId: "a30" },
        { id: 31, areaId: 3 },
        { id: 32, areaId: 3, scenarioId: "a32" },
        { id: 40, areaId: 4, scenarioId: "a40" }
      ]
    } as unknown as StoryMasterCollections;

    expect(resolveStoryNeighbors("event", "7-2", more)).toEqual({
      previous: { storyId: "7-1", title: "1 - One" },
      next: { storyId: "7-3", title: "3 - Three" }
    });
    expect(resolveStoryNeighbors("special", "4-2", more).previous?.storyId).toBe("4-1");
    expect(resolveStoryNeighbors("card", "11", more)).toEqual({
      previous: null,
      next: { storyId: "12", title: "Back" }
    });
    expect(resolveStoryNeighbors("character", "1", more).next?.storyId).toBe("2");
    expect(resolveStoryNeighbors("area-talk", "30", more)).toEqual({
      previous: null,
      next: { storyId: "32", title: "#32" }
    });
  });

  it("returns no neighbours for unknown ids, units and other story types", () => {
    expect(resolveStoryNeighbors("unit", "light_sound-9-9", collections)).toEqual(noStoryNeighbors);
    expect(resolveStoryNeighbors("unit", "idol-1-1", collections)).toEqual(noStoryNeighbors);
    expect(resolveStoryNeighbors("unit", "not-an-id", collections)).toEqual(noStoryNeighbors);
    expect(resolveStoryNeighbors("event", "1-1", collections)).toEqual(noStoryNeighbors);
  });
});
