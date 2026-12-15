import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ASSET_LISTING_MAX_PREFIX_LENGTH,
  assetServerForBucketName,
  buildAssetListingUrl,
  canonicalAssetViewerQuery,
  clearAssetListingCache,
  fetchAssetListing,
  normalizeAssetPrefix,
  parseAssetListingInput,
  parseListBucketResult,
  resolveServerAssetBaseUrl
} from "./asset-listing";

const xml = (body: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<ListBucketResult xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Name>sekai-jp-assets</Name><Prefix>music/</Prefix>${body}</ListBucketResult>`;

describe("parseListBucketResult", () => {
  it("reads folders, files, truncation and the continuation token", () => {
    const result = parseListBucketResult(
      xml(
        "<MaxKeys>500</MaxKeys><Delimiter>/</Delimiter><IsTruncated>true</IsTruncated>" +
          "<Contents><Key>music/a&amp;b.png</Key><ETag>&#34;abc&#34;</ETag><Size>970107</Size>" +
          "<LastModified>2026-10-31T19:56:22.000Z</LastModified></Contents>" +
          "<Contents><Key>music/c.json</Key><Size>12</Size></Contents>" +
          "<CommonPrefixes><Prefix>music/jacket/</Prefix></CommonPrefixes>" +
          "<CommonPrefixes><Prefix>music/long/</Prefix></CommonPrefixes>" +
          "<NextContinuationToken>music/long/</NextContinuationToken><KeyCount>4</KeyCount>"
      )
    );
    expect(result).toEqual({
      folders: ["music/jacket/", "music/long/"],
      files: [
        { key: "music/a&b.png", size: 970107, lastModified: "2026-10-31T19:56:22.000Z" },
        { key: "music/c.json", size: 12, lastModified: null }
      ],
      isTruncated: true,
      nextToken: "music/long/"
    });
  });

  it("ignores a token when the listing is not truncated and tolerates empty elements", () => {
    const result = parseListBucketResult(
      xml(
        "<IsTruncated>false</IsTruncated><CommonPrefixes><Prefix/></CommonPrefixes>" +
          "<Contents><Key>x/&#x41;.txt</Key><Size>oops</Size></Contents>" +
          "<NextContinuationToken>left-over</NextContinuationToken>"
      )
    );
    expect(result).toEqual({
      folders: [],
      files: [{ key: "x/A.txt", size: null, lastModified: null }],
      isTruncated: false,
      nextToken: null
    });
  });

  it("rejects a document cut short and a truncated listing without a token", () => {
    expect(() => parseListBucketResult("<ListBucketResult><Contents>")).toThrowError();
    expect(() =>
      parseListBucketResult(xml("<Contents><Key>a</Key>").replace("</ListBucketResult>", ""))
    ).toThrowError();
    expect(() => parseListBucketResult(xml("<Contents><Key>a</Key><Size>1</Size>"))).toThrowError();
    expect(() => parseListBucketResult(xml("<IsTruncated>true</IsTruncated>"))).toThrowError();
  });

  it("rejects a document that is not a bucket listing", () => {
    expect(() => parseListBucketResult("<Error><Code>NoSuchBucket</Code></Error>")).toThrowError();
    expect(() => parseListBucketResult("<html>gateway error</html>")).toThrowError();
  });
});

describe("normalizeAssetPrefix", () => {
  it("normalises slashes and adds the trailing slash", () => {
    expect(normalizeAssetPrefix("")).toBe("");
    expect(normalizeAssetPrefix(null)).toBe("");
    expect(normalizeAssetPrefix("/")).toBe("");
    expect(normalizeAssetPrefix("music/jacket")).toBe("music/jacket/");
    expect(normalizeAssetPrefix("//music//jacket/jacket_s_001/")).toBe(
      "music/jacket/jacket_s_001/"
    );
    expect(normalizeAssetPrefix(" live2d/model/Some Name ")).toBe("live2d/model/Some Name/");
  });

  it("rejects traversal, schemes, query characters, backslashes and control characters", () => {
    expect(normalizeAssetPrefix("music/../secret/")).toBeNull();
    expect(normalizeAssetPrefix("..")).toBeNull();
    expect(normalizeAssetPrefix("./music/")).toBeNull();
    expect(normalizeAssetPrefix("https://evil.example/")).toBeNull();
    expect(normalizeAssetPrefix("file:etc/")).toBeNull();
    expect(normalizeAssetPrefix("music/?list-type=1")).toBeNull();
    expect(normalizeAssetPrefix("music/#x")).toBeNull();
    expect(normalizeAssetPrefix("music\\jacket")).toBeNull();
    expect(normalizeAssetPrefix("music/\njacket")).toBeNull();
  });

  it("rejects an oversized prefix", () => {
    expect(normalizeAssetPrefix("a".repeat(ASSET_LISTING_MAX_PREFIX_LENGTH))).toBeNull();
    expect(normalizeAssetPrefix("a".repeat(ASSET_LISTING_MAX_PREFIX_LENGTH - 1))).toBe(
      `${"a".repeat(ASSET_LISTING_MAX_PREFIX_LENGTH - 1)}/`
    );
    expect(normalizeAssetPrefix(`${"a/".repeat(600)}`)).toBeNull();
  });
});

describe("parseAssetListingInput", () => {
  it("uses the default bucket and accepts every known bucket", () => {
    expect(parseAssetListingInput(new URLSearchParams(""), "en")).toEqual({
      ok: true,
      value: { bucket: "en", prefix: "", token: null }
    });
    expect(
      parseAssetListingInput(new URLSearchParams("bucket=live2d&path=model&token=t1"), "jp")
    ).toEqual({ ok: true, value: { bucket: "live2d", prefix: "model/", token: "t1" } });
  });

  it("rejects an unknown bucket, a bad prefix and a bad token", () => {
    expect(parseAssetListingInput(new URLSearchParams("bucket=sekai-jp-assets"), "jp")).toEqual({
      ok: false,
      error: "bucket"
    });
    expect(parseAssetListingInput(new URLSearchParams("bucket=toString"), "jp")).toEqual({
      ok: false,
      error: "bucket"
    });
    expect(parseAssetListingInput(new URLSearchParams("path=a/../b"), "jp")).toEqual({
      ok: false,
      error: "prefix"
    });
    expect(parseAssetListingInput(new URLSearchParams({ token: "t".repeat(1025) }), "jp")).toEqual({
      ok: false,
      error: "token"
    });
  });
});

describe("resolveServerAssetBaseUrl", () => {
  it("prefers the internal base, then an absolute public base", () => {
    expect(
      resolveServerAssetBaseUrl({
        internalBase: "http://127.0.0.1:8290/storage/",
        publicBase: "https://cdn.example/storage",
        dev: false
      })
    ).toBe("http://127.0.0.1:8290/storage");
    expect(
      resolveServerAssetBaseUrl({
        internalBase: "",
        publicBase: "https://cdn.example/storage",
        dev: false
      })
    ).toBe("https://cdn.example/storage");
  });

  it("falls back to the dev proxy target only in development", () => {
    expect(
      resolveServerAssetBaseUrl({ internalBase: null, publicBase: "/storage", dev: false })
    ).toBeNull();
    expect(
      resolveServerAssetBaseUrl({
        internalBase: null,
        publicBase: "/storage",
        dev: true,
        devProxyTarget: "https://proxy.example"
      })
    ).toBe("https://proxy.example");
    expect(
      resolveServerAssetBaseUrl({ internalBase: null, publicBase: "/storage", dev: true })
    ).toBe("https://storage.sekai.best");
  });
});

describe("buildAssetListingUrl", () => {
  it("builds an encoded ListObjectsV2 request for the bucket", () => {
    expect(
      buildAssetListingUrl("http://gw/storage/", {
        bucket: "tw",
        prefix: "music/a b/",
        token: "next&1"
      })
    ).toBe(
      "http://gw/storage/sekai-tc-assets/?list-type=2&delimiter=%2F&max-keys=500&prefix=music%2Fa+b%2F&continuation-token=next%261"
    );
  });
});

describe("fetchAssetListing", () => {
  beforeEach(() => clearAssetListingCache());

  it("returns the folder's entries and caches the result", async () => {
    const fetcher = vi.fn(
      async () =>
        new Response(
          xml(
            "<IsTruncated>false</IsTruncated>" +
              "<Contents><Key>music/</Key><Size>0</Size></Contents>" +
              "<Contents><Key>music/a.mp3</Key><Size>3</Size></Contents>" +
              "<CommonPrefixes><Prefix>music/jacket/</Prefix></CommonPrefixes>"
          )
        )
    );
    const input = { bucket: "jp" as const, prefix: "music/", token: null };
    const first = await fetchAssetListing("http://gw", input, fetcher as typeof fetch);
    const second = await fetchAssetListing("http://gw", input, fetcher as typeof fetch);
    expect(first).toEqual({
      bucket: "jp",
      prefix: "music/",
      folders: ["music/jacket/"],
      files: [{ key: "music/a.mp3", size: 3, lastModified: null }],
      nextToken: null
    });
    expect(second).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("keeps a prefix and a token holding the key separator apart", async () => {
    const fetcher = vi.fn(async (url: string) => {
      const query = new URL(url).searchParams;
      return new Response(
        xml(
          `<IsTruncated>false</IsTruncated><Contents><Key>${query.get("prefix")}${query.get("continuation-token") ?? ""}file</Key></Contents>`
        )
      );
    });
    const first = await fetchAssetListing(
      "http://gw",
      { bucket: "jp", prefix: "a/|b/", token: null },
      fetcher as unknown as typeof fetch
    );
    const second = await fetchAssetListing(
      "http://gw",
      { bucket: "jp", prefix: "a/", token: "b/|" },
      fetcher as unknown as typeof fetch
    );
    expect(first.prefix).toBe("a/|b/");
    expect(second.prefix).toBe("a/");
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("does not cache a document cut short as an empty folder", async () => {
    const fetcher = vi.fn(async () => new Response("<ListBucketResult><Contents>"));
    const input = { bucket: "jp" as const, prefix: "", token: null };
    await expect(fetchAssetListing("http://gw", input, fetcher as typeof fetch)).rejects.toThrow();
    await expect(fetchAssetListing("http://gw", input, fetcher as typeof fetch)).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("stops reading a response past the size limit", async () => {
    let pulled = 0;
    const chunk = new Uint8Array(1024 * 1024);
    const body = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled += 1;
        controller.enqueue(chunk);
      }
    });
    const fetcher = vi.fn(async () => new Response(body));
    await expect(
      fetchAssetListing(
        "http://gw",
        { bucket: "jp", prefix: "big/", token: null },
        fetcher as typeof fetch
      )
    ).rejects.toThrow("too large");
    expect(pulled).toBeLessThan(10);
  });

  it("reports an upstream status", async () => {
    const fetcher = vi.fn(async () => new Response("nope", { status: 404 }));
    await expect(
      fetchAssetListing(
        "http://gw",
        { bucket: "jp", prefix: "x/", token: null },
        fetcher as typeof fetch
      )
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("asset viewer addresses that name a storage bucket", () => {
  const canonical = (query: string): string | null =>
    canonicalAssetViewerQuery(new URLSearchParams(query))?.toString() ?? null;

  it("opens the bucket a path starts with, and the folder inside it", () => {
    expect(canonical("path=sekai-jp-assets%2Fcharacter%2F")).toBe("bucket=jp&path=character%2F");
    expect(canonical("bucket=en&path=sekai-tc-assets%2F")).toBe("bucket=tw");
  });

  it("maps a full bucket name in `bucket` to its key", () => {
    expect(canonical("bucket=sekai-music-charts&path=x%2F")).toBe("bucket=musicChart&path=x%2F");
    expect(assetServerForBucketName("sekai-comics")).toBe("comic");
    expect(assetServerForBucketName("tc")).toBeNull();
  });

  it("leaves classic's own addresses and unknown buckets alone", () => {
    expect(canonical("path=character%2F")).toBeNull();
    expect(canonical("bucket=jp&path=character%2F")).toBeNull();
    expect(canonical("bucket=tc&path=character%2F")).toBeNull();
  });
});
