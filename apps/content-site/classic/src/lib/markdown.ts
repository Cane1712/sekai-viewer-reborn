// A small Markdown reader for announcements. It returns a tree, not HTML, so nothing in an
// announcement can inject markup; raw HTML in the source stays visible text. `+++ Summary` ...
// `+++` makes a collapsible block.

import { withBase } from "#classic/paths.js";

export type MdInline =
  | { type: "text"; text: string }
  | { type: "strong"; children: MdInline[] }
  | { type: "em"; children: MdInline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; children: MdInline[] }
  | { type: "image"; src: string; alt: string }
  | { type: "break" };

export type MdHeadingLevel = 1 | 2 | 3 | 4 | 5 | 6;

export type MdBlock =
  | { type: "heading"; level: MdHeadingLevel; children: MdInline[] }
  | { type: "paragraph"; children: MdInline[] }
  | { type: "list"; ordered: boolean; start: number; items: MdBlock[][] }
  | { type: "code"; text: string }
  | { type: "quote"; children: MdBlock[] }
  | { type: "rule" }
  | { type: "details"; summary: MdInline[]; open: boolean; children: MdBlock[] };

const MAX_DEPTH = 12;

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}(?:(?:\*[ \t]*){3,}|(?:-[ \t]*){3,}|(?:_[ \t]*){3,})$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const QUOTE = /^ {0,3}>[ ]?(.*)$/;
const LIST_ITEM = /^( {0,3})([-*+]|(\d{1,9})[.)])([ \t]+|$)(.*)$/;
const DETAILS_OPEN = /^ {0,3}(\+\+\+|\+\+>)[ \t]+(.+)$/;
const DETAILS_CLOSE = /^ {0,3}\+\+\+[ \t]*$/;
const BLANK = /^[ \t]*$/;

const PATH_ORIGIN = "https://path.invalid";

/**
 * A root-relative path under the base path. Dot segments (also `%2e` and `\`) are resolved
 * first, as the browser would, so `/../x` cannot climb out of the base.
 */
const sameSitePath = (href: string): string | null => {
  let url: URL;
  try {
    url = new URL(href, PATH_ORIGIN);
  } catch {
    return null;
  }
  // `//host` and `/\host` name another host; a path that only resolves to `//...` would do so
  // without a base path.
  if (url.origin !== PATH_ORIGIN || url.pathname.startsWith("//")) return null;
  return withBase(`${url.pathname}${url.search}${url.hash}`);
};

/**
 * Only web and mail links, and same-site paths under the classic base; anything else is shown as
 * text.
 */
export const safeMarkdownHref = (raw: string): string | null => {
  const href = raw.trim();
  if (href.length === 0) return null;
  // Browsers drop tabs and newlines from a URL and read `\` as `/`, so `/\t/host` and `/\host`
  // would name another host.
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1F\x7F]/.test(href)) return null;
  if (href.startsWith("/")) return sameSitePath(href);
  if (href.startsWith("#")) return href;
  try {
    const url = new URL(href);
    return url.protocol === "http:" || url.protocol === "https:" || url.protocol === "mailto:"
      ? url.href
      : null;
  } catch {
    return null;
  }
};

const safeImageSrc = (raw: string): string | null => {
  try {
    const url = new URL(raw.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
};

const indentWidth = (line: string): number => {
  let width = 0;
  for (const char of line) {
    if (char === " ") width += 1;
    else if (char === "\t") width += 4 - (width % 4);
    else break;
  }
  return width;
};

const removeIndent = (line: string, amount: number): string => {
  let removed = 0;
  let index = 0;
  while (index < line.length && removed < amount) {
    const char = line[index];
    if (char === " ") removed += 1;
    else if (char === "\t") removed += 4 - (removed % 4);
    else break;
    index += 1;
  }
  return line.slice(index);
};

const startsBlock = (line: string): boolean =>
  HEADING.test(line) ||
  RULE.test(line) ||
  FENCE.test(line) ||
  QUOTE.test(line) ||
  LIST_ITEM.test(line) ||
  DETAILS_OPEN.test(line) ||
  DETAILS_CLOSE.test(line);

const parseBlocks = (lines: string[], depth: number): MdBlock[] => {
  const blocks: MdBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]!;

    if (BLANK.test(line)) {
      index += 1;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const marker = fence[1]!;
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !lines[index]!.trimStart().startsWith(marker)) {
        body.push(lines[index]!);
        index += 1;
      }
      index += 1;
      blocks.push({ type: "code", text: body.join("\n") });
      continue;
    }

    if (indentWidth(line) >= 4) {
      const body: string[] = [];
      while (
        index < lines.length &&
        (indentWidth(lines[index]!) >= 4 || BLANK.test(lines[index]!))
      ) {
        body.push(removeIndent(lines[index]!, 4));
        index += 1;
      }
      while (body.length > 0 && BLANK.test(body[body.length - 1]!)) body.pop();
      blocks.push({ type: "code", text: body.join("\n") });
      continue;
    }

    const detailsOpen = DETAILS_OPEN.exec(line);
    if (detailsOpen) {
      const body: string[] = [];
      let nesting = 1;
      index += 1;
      while (index < lines.length) {
        const current = lines[index]!;
        if (DETAILS_OPEN.test(current)) nesting += 1;
        else if (DETAILS_CLOSE.test(current)) {
          nesting -= 1;
          if (nesting === 0) break;
        }
        body.push(current);
        index += 1;
      }
      index += 1;
      blocks.push({
        type: "details",
        open: detailsOpen[1] === "++>",
        summary: parseInlines(detailsOpen[2]!.trim(), depth + 1),
        children: depth < MAX_DEPTH ? parseBlocks(body, depth + 1) : []
      });
      continue;
    }

    if (DETAILS_CLOSE.test(line)) {
      index += 1;
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      blocks.push({
        type: "heading",
        level: heading[1]!.length as MdHeadingLevel,
        children: parseInlines((heading[2] ?? "").trim(), depth + 1)
      });
      index += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ type: "rule" });
      index += 1;
      continue;
    }

    if (QUOTE.test(line)) {
      const body: string[] = [];
      while (index < lines.length && !BLANK.test(lines[index]!)) {
        const quoted = QUOTE.exec(lines[index]!);
        body.push(quoted ? quoted[1]! : lines[index]!);
        index += 1;
      }
      blocks.push({
        type: "quote",
        children: depth < MAX_DEPTH ? parseBlocks(body, depth + 1) : []
      });
      continue;
    }

    const firstItem = LIST_ITEM.exec(line);
    if (firstItem) {
      const ordered = firstItem[3] !== undefined;
      const start = ordered ? Number(firstItem[3]) : 1;
      const items: MdBlock[][] = [];
      while (index < lines.length) {
        const item = LIST_ITEM.exec(lines[index]!);
        if (!item || (item[3] !== undefined) !== ordered) break;
        const contentIndent = item[1]!.length + item[2]!.length + Math.max(1, item[4]!.length);
        const body: string[] = [item[5]!];
        index += 1;
        while (index < lines.length) {
          const current = lines[index]!;
          if (BLANK.test(current)) {
            const next = lines[index + 1];
            if (next !== undefined && indentWidth(next) >= contentIndent) {
              body.push("");
              index += 1;
              continue;
            }
            break;
          }
          if (indentWidth(current) >= contentIndent) {
            body.push(removeIndent(current, contentIndent));
            index += 1;
            continue;
          }
          // A lazy continuation line: plain text that does not start another block.
          if (!startsBlock(current)) {
            body.push(current.trimStart());
            index += 1;
            continue;
          }
          break;
        }
        items.push(depth < MAX_DEPTH ? parseBlocks(body, depth + 1) : []);
        while (index < lines.length && BLANK.test(lines[index]!)) {
          const next = lines[index + 1];
          if (next !== undefined && LIST_ITEM.test(next)) index += 1;
          else break;
        }
      }
      blocks.push({ type: "list", ordered, start, items });
      continue;
    }

    const paragraph: string[] = [line.trim()];
    index += 1;
    while (
      index < lines.length &&
      !BLANK.test(lines[index]!) &&
      !startsBlock(lines[index]!) &&
      indentWidth(lines[index]!) < 4
    ) {
      paragraph.push(lines[index]!);
      index += 1;
    }
    blocks.push({ type: "paragraph", children: parseInlines(paragraph.join("\n"), depth + 1) });
  }

  return blocks;
};

const ESCAPABLE = "!\"#$%&'()*+,-./:;<=>?@[\\]^_`{|}~";
const BARE_URL = /^https?:\/\/[^\s<>"]+/;
const TRAILING_PUNCTUATION = /[.,:;!?)'"]+$/;

const pushText = (nodes: MdInline[], text: string): void => {
  if (text.length === 0) return;
  const last = nodes[nodes.length - 1];
  if (last?.type === "text") last.text += text;
  else nodes.push({ type: "text", text });
};

/** Finds the `)` that closes a link destination opened just before `from`. */
const findDestinationEnd = (source: string, from: number): number => {
  let nesting = 0;
  for (let index = from; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\\") {
      index += 1;
    } else if (char === "(") {
      nesting += 1;
    } else if (char === ")") {
      if (nesting === 0) return index;
      nesting -= 1;
    } else if (char === "\n" && source[index + 1] === "\n") {
      return -1;
    }
  }
  return -1;
};

/** Finds the `]` that closes a link label opened just before `from`. */
const findLabelEnd = (source: string, from: number): number => {
  let nesting = 0;
  for (let index = from; index < source.length; index += 1) {
    const char = source[index];
    if (char === "\\") {
      index += 1;
    } else if (char === "`") {
      const close = source.indexOf("`", index + 1);
      if (close !== -1) index = close;
    } else if (char === "[") {
      nesting += 1;
    } else if (char === "]") {
      if (nesting === 0) return index;
      nesting -= 1;
    }
  }
  return -1;
};

const splitDestination = (raw: string): string => {
  const trimmed = raw.trim();
  if (trimmed.startsWith("<")) {
    const close = trimmed.indexOf(">");
    return close === -1 ? trimmed : trimmed.slice(1, close);
  }
  const space = trimmed.search(/\s/);
  return space === -1 ? trimmed : trimmed.slice(0, space);
};

// Inside a link label no other link is parsed: a nested anchor is invalid HTML, which the browser
// rewrites and hydration then trips over.
const parseInlines = (source: string, depth: number, inLink = false): MdInline[] => {
  const nodes: MdInline[] = [];
  if (depth > MAX_DEPTH) {
    pushText(nodes, source);
    return nodes;
  }
  let index = 0;

  while (index < source.length) {
    const char = source[index]!;
    const rest = source.slice(index);

    if (char === "\\" && index + 1 < source.length) {
      const next = source[index + 1]!;
      if (next === "\n") {
        nodes.push({ type: "break" });
        index += 2;
        continue;
      }
      if (ESCAPABLE.includes(next)) {
        pushText(nodes, next);
        index += 2;
        continue;
      }
    }

    if (char === "\n") {
      const before = source.slice(0, index);
      if (before.endsWith("  ")) {
        const last = nodes[nodes.length - 1];
        if (last?.type === "text") last.text = last.text.replace(/ +$/, "");
        nodes.push({ type: "break" });
      } else {
        pushText(nodes, " ");
      }
      index += 1;
      while (source[index] === " " || source[index] === "\t") index += 1;
      continue;
    }

    if (char === "`") {
      const run = /^`+/.exec(rest)![0];
      const close = source.indexOf(run, index + run.length);
      if (close !== -1) {
        let text = source.slice(index + run.length, close).replace(/\n/g, " ");
        if (text.startsWith(" ") && text.endsWith(" ") && text.trim().length > 0) {
          text = text.slice(1, -1);
        }
        nodes.push({ type: "code", text });
        index = close + run.length;
        continue;
      }
      pushText(nodes, run);
      index += run.length;
      continue;
    }

    if (char === "!" && source[index + 1] === "[") {
      const labelEnd = findLabelEnd(source, index + 2);
      if (labelEnd !== -1 && source[labelEnd + 1] === "(") {
        const destinationEnd = findDestinationEnd(source, labelEnd + 2);
        if (destinationEnd !== -1) {
          const alt = source.slice(index + 2, labelEnd);
          const src = safeImageSrc(splitDestination(source.slice(labelEnd + 2, destinationEnd)));
          if (src) nodes.push({ type: "image", src, alt });
          else pushText(nodes, alt);
          index = destinationEnd + 1;
          continue;
        }
      }
    }

    if (char === "[" && !inLink) {
      const labelEnd = findLabelEnd(source, index + 1);
      if (labelEnd !== -1 && source[labelEnd + 1] === "(") {
        const destinationEnd = findDestinationEnd(source, labelEnd + 2);
        if (destinationEnd !== -1) {
          const children = parseInlines(source.slice(index + 1, labelEnd), depth + 1, true);
          const href = safeMarkdownHref(
            splitDestination(source.slice(labelEnd + 2, destinationEnd))
          );
          if (href) nodes.push({ type: "link", href, children });
          else nodes.push(...children);
          index = destinationEnd + 1;
          continue;
        }
      }
    }

    if (char === "<" && !inLink) {
      const autolink = /^<((?:https?:\/\/|mailto:)[^\s<>]+)>/.exec(rest);
      if (autolink) {
        const href = safeMarkdownHref(autolink[1]!);
        if (href) {
          nodes.push({ type: "link", href, children: [{ type: "text", text: autolink[1]! }] });
          index += autolink[0].length;
          continue;
        }
      }
    }

    if (!inLink && (char === "h" || char === "H") && !/[A-Za-z0-9]/.test(source[index - 1] ?? "")) {
      const bare = BARE_URL.exec(rest);
      if (bare) {
        const url = bare[0].replace(TRAILING_PUNCTUATION, "");
        const href = safeMarkdownHref(url);
        if (href) {
          nodes.push({ type: "link", href, children: [{ type: "text", text: url }] });
          index += url.length;
          continue;
        }
      }
    }

    if (char === "*" || char === "_") {
      const double = source[index + 1] === char;
      const marker = double ? char + char : char;
      const opensWord = source[index + marker.length];
      const previous = index > 0 ? source[index - 1]! : " ";
      // An underscore inside a word (snake_case) is text, as in CommonMark.
      const intraword = char === "_" && /[A-Za-z0-9]/.test(previous);
      if (opensWord !== undefined && !/\s/.test(opensWord) && !intraword) {
        let close = source.indexOf(marker, index + marker.length + 1);
        while (close !== -1) {
          const before = source[close - 1]!;
          const after = source[close + marker.length];
          const closesIntraword = char === "_" && after !== undefined && /[A-Za-z0-9]/.test(after);
          const singleInsideDouble = !double && after === char;
          if (!/\s/.test(before) && !closesIntraword && !singleInsideDouble) break;
          close = source.indexOf(marker, close + 1);
        }
        if (close !== -1) {
          const children = parseInlines(
            source.slice(index + marker.length, close),
            depth + 1,
            inLink
          );
          nodes.push(double ? { type: "strong", children } : { type: "em", children });
          index = close + marker.length;
          continue;
        }
      }
      pushText(nodes, marker);
      index += marker.length;
      continue;
    }

    pushText(nodes, char);
    index += 1;
  }

  return nodes;
};

export const parseMarkdown = (source: string): MdBlock[] =>
  parseBlocks(source.replace(/\r\n?/g, "\n").split("\n"), 0);

/** Parses one line of inline Markdown (used for tests and short fields). */
export const parseMarkdownInline = (source: string): MdInline[] => parseInlines(source, 0);
