import { describe, expect, it } from "vitest";
import { buildAttachmentContentDisposition } from "./content-disposition";

const expectValidHeader = (value: string): void => {
  expect(new Headers({ "content-disposition": value }).get("content-disposition")).toBe(value);
  expect(new Response(null, { headers: { "content-disposition": value } }).status).toBe(200);
};

describe("buildAttachmentContentDisposition", () => {
  it("sends a Japanese name as filename* next to an ASCII fallback", () => {
    const value = buildAttachmentContentDisposition({
      fallbackName: "1-jp-2-long.mp3",
      fileName: "1-セカイver.-jp.mp3"
    });

    expect(value).toBe(
      `attachment; filename="1-jp-2-long.mp3"; filename*=UTF-8''1-${encodeURIComponent("セカイver.")}-jp.mp3`
    );
    expectValidHeader(value);
  });

  it("percent-encodes the characters encodeURIComponent leaves in filename*", () => {
    const value = buildAttachmentContentDisposition({
      fallbackName: "a.mp3",
      fileName: "it's (a) *song*.mp3"
    });

    expect(value).toContain("filename*=UTF-8''it%27s%20%28a%29%20%2Asong%2A.mp3");
    expectValidHeader(value);
  });

  it("replaces quotes, backslashes and non-ASCII characters in the fallback", () => {
    const value = buildAttachmentContentDisposition({
      fallbackName: 'a"b\\c セカイ.mp3',
      fileName: "x.mp3"
    });

    expect(value).toBe(`attachment; filename="a-b-c ---.mp3"; filename*=UTF-8''x.mp3`);
    expectValidHeader(value);
  });

  it("accepts a name cut in the middle of a surrogate pair", () => {
    const value = buildAttachmentContentDisposition({
      fallbackName: "a.mp3",
      fileName: "\u{1F3B5}".slice(0, 1) + ".mp3"
    });

    expect(value).toBe(`attachment; filename="a.mp3"; filename*=UTF-8''%EF%BF%BD.mp3`);
    expectValidHeader(value);
  });
});
