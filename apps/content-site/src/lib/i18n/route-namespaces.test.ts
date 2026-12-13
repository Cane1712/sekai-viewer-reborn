import { describe, expect, it } from "vitest";
import { getRouteI18nNamespaces } from "./route-namespaces";

describe("getRouteI18nNamespaces", () => {
  it.each([
    ["/", ["shared", "common", "home", "event", "error", "server"]],
    ["/cards/jp", ["shared", "common", "card", "event", "error"]],
    ["/card/jp/1", ["shared", "common", "card", "event", "error", "server"]],
    ["/musics/jp", ["shared", "common", "music", "error"]],
    ["/music/jp/1", ["shared", "common", "music", "error", "server"]],
    ["/events/jp", ["shared", "common", "event", "error"]],
    ["/event/jp/1", ["shared", "common", "event", "error", "server"]],
    ["/gachas/jp", ["shared", "common", "gacha", "error"]],
    ["/gacha/jp/1", ["shared", "common", "gacha", "error", "server"]],
    ["/virtual-lives/jp", ["shared", "common", "virtual-live", "music", "error"]],
    ["/virtual-live/jp/1", ["shared", "common", "virtual-live", "music", "error", "server"]],
    ["/characters/jp", ["shared", "common", "character", "card", "error"]],
    ["/character/jp/1", ["shared", "common", "character", "card", "error"]],
    ["/unit/jp/idol", ["shared", "common", "unit", "error"]],
    ["/news/jp", ["shared", "common", "home", "error"]],
    ["/support", ["shared", "common", "home", "error"]],
    ["/missions/jp", ["shared", "common", "mission", "error"]],
    ["/honors/jp", ["shared", "common", "honor", "error"]],
    ["/mysekai/fixture/jp/7", ["shared", "common", "mysekai", "error"]],
    ["/stamps/jp", ["shared", "common", "stamp", "error"]],
    ["/comics/jp", ["shared", "common", "comic", "error"]],
    ["/costumes/jp", ["shared", "common", "costume", "error"]],
    ["/costume/jp/11", ["shared", "common", "costume", "error"]],
    ["/updates", ["shared", "common", "error"]]
  ])("renders %s with %j", (pathname, namespaces) => {
    expect(getRouteI18nNamespaces(pathname)).toEqual(namespaces);
  });
});
