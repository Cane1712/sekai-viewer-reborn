// The sites the share sheet offers. Each opens the site's own share page in a new tab: nothing
// from those sites loads on ours. The order follows the server (where its players are).
import type { Region } from "@platform/sekai-domain";

export const shareTargets = ["x", "line", "facebook", "reddit", "bluesky", "weibo"] as const;
export type ShareTarget = (typeof shareTargets)[number];

export const shareTargetNames: Record<ShareTarget, string> = {
  x: "X",
  line: "LINE",
  facebook: "Facebook",
  reddit: "Reddit",
  bluesky: "Bluesky",
  weibo: "Weibo"
};

const orders: Record<Region, readonly ShareTarget[]> = {
  jp: ["x", "line", "bluesky", "facebook", "reddit", "weibo"],
  en: ["x", "reddit", "bluesky", "facebook", "line", "weibo"],
  tw: ["line", "facebook", "x", "reddit", "bluesky", "weibo"],
  kr: ["x", "facebook", "line", "reddit", "bluesky", "weibo"],
  cn: ["weibo", "x", "bluesky", "facebook", "reddit", "line"]
};

/** Every target, in the order that suits `region`'s players. */
export const shareTargetsFor = (region: Region): readonly ShareTarget[] =>
  orders[region] ?? shareTargets;

/** The site's page for sharing `url` (with `title`, where it takes a text). */
export const shareTargetUrl = (target: ShareTarget, title: string, url: string): string => {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  switch (target) {
    case "x":
      return `https://x.com/intent/tweet?text=${t}&url=${u}`;
    case "line":
      return `https://social-plugins.line.me/lineit/share?url=${u}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case "reddit":
      return `https://www.reddit.com/submit?url=${u}&title=${t}`;
    case "bluesky":
      return `https://bsky.app/intent/compose?text=${encodeURIComponent(`${title} ${url}`)}`;
    case "weibo":
      return `https://service.weibo.com/share/share.php?url=${u}&title=${t}`;
  }
};

/** A mail with the title as subject and the link as body. */
export const shareMailUrl = (title: string, url: string): string =>
  `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(url)}`;
