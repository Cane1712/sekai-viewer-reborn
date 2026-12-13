import { describe, expect, it } from "vitest";
import {
  createCardListRequestQuery,
  getDefaultCardListFilterMeta,
  parseCardListQueryState
} from "./card-list";

describe("card list API query", () => {
  it("does not forward the presentation view to the API", () => {
    const queryState = parseCardListQueryState(
      new URLSearchParams("view=agenda&sort_by=id&character=123")
    );
    const query = createCardListRequestQuery(queryState, 2, 24);

    expect(query).toMatchObject({
      page: 2,
      page_size: 24,
      sort_by: "id",
      character: "123"
    });
    expect(query).not.toHaveProperty("view");
  });
});

describe("card list filter metadata", () => {
  it("labels characters with their names", () => {
    const meta = getDefaultCardListFilterMeta(
      {},
      new Map([
        ["1", "Ichika Hoshino"],
        ["21", "Hatsune Miku"]
      ])
    );

    expect(meta.character).toHaveLength(26);
    expect(meta.character[0]).toEqual({ value: "1", label: "Ichika Hoshino" });
    expect(meta.character[20]).toEqual({ value: "21", label: "Hatsune Miku" });
  });

  it("falls back to the ID when a name is missing", () => {
    const meta = getDefaultCardListFilterMeta({}, new Map([["1", "Ichika Hoshino"]]));

    expect(meta.character[1]).toEqual({ value: "2", label: "Character 2" });
    expect(getDefaultCardListFilterMeta().character[0]).toEqual({
      value: "1",
      label: "Character 1"
    });
  });
});
