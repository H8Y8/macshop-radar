import { XMLParser } from "fast-xml-parser";
import type { AtomEntry, FetchResult, PostIntent, RawPost } from "./types";
import { AtomParseError } from "./types";

// Requirement refs: 4.1, 4.2, 6.5
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: true,
  parseTagValue: true,
  processEntities: true,
  isArray: (name) => name === "entry" || name === "link" || name === "category",
});

interface AtomFeedRoot {
  feed?: {
    title?: string;
    updated?: string;
    entry?: AtomEntry[];
  };
}

const DEFAULT_FEED_ENDPOINT = "https://www.ptt.cc/atom/MACSHOP.xml";

export function parseMacshopAtomFeed(xml: string): RawPost[] {
  if (!xml.trim()) {
    throw new AtomParseError("Empty XML payload");
  }

  let root: AtomFeedRoot;
  try {
    root = parser.parse(xml);
  } catch (error) {
    throw new AtomParseError(`Failed to parse Atom feed: ${(error as Error).message}`);
  }

  const entries = root.feed?.entry;
  if (!entries || entries.length === 0) {
    return [];
  }

  const seenIds = new Set<string>();

  return entries
    .map((entry) => transformEntry(entry))
    .filter((post): post is RawPost => {
      if (!post) {
        return false;
      }
      if (seenIds.has(post.id)) {
        return false;
      }
      seenIds.add(post.id);
      return true;
    });
}

export async function fetchMacshopAtomFeed(endpoint = DEFAULT_FEED_ENDPOINT, init?: RequestInit): Promise<FetchResult> {
  const response = await fetch(endpoint, {
    headers: {
      "User-Agent": "macshop-radar/0.0 (+https://github.com/macshop-radar)",
      Accept: "application/atom+xml, application/xml;q=0.9, */*;q=0.8",
    },
    ...init,
  });

  if (!response.ok) {
    throw new AtomParseError(`Failed to fetch Atom feed (${response.status} ${response.statusText})`);
  }

  const xml = await response.text();
  return {
    xml,
    fetchedAt: new Date(),
  };
}

function transformEntry(entry: AtomEntry): RawPost | null {
  const id = chooseId(entry);
  const title = entry.title?.trim() ?? null;

  if (!id || !title) {
    return null;
  }

  const url = chooseLink(entry) ?? id;
  const author = normalizeAuthor(entry);
  const category = normalizeCategory(entry);
  const summary = normalizeSummary(entry.summary);
  const intent = detectIntent(title);

  return {
    id,
    title,
    url,
    author,
    category,
    summary,
    intent,
    publishedAt: parseIsoDate(entry.published),
    updatedAt: parseIsoDate(entry.updated),
  };
}

function chooseId(entry: AtomEntry): string | null {
  if (entry.id && entry.id.trim().length > 0) {
    return entry.id.trim();
  }
  const link = chooseLink(entry);
  return link ?? null;
}

function chooseLink(entry: AtomEntry): string | null {
  const links = toArray(entry.link);
  const alternate = links.find((link) => readAttr(link, "rel") === "alternate" && Boolean(readAttr(link, "href")));
  if (alternate) {
    const href = readAttr(alternate, "href");
    if (href) {
      return href;
    }
  }
  const anyLink = links.find((link) => Boolean(readAttr(link, "href")));
  return anyLink ? readAttr(anyLink, "href") : null;
}

function normalizeAuthor(entry: AtomEntry): string | null {
  if (!entry.author) {
    return null;
  }
  if (Array.isArray(entry.author)) {
    const first = entry.author.find((item) => Boolean(item?.name?.trim()));
    return first?.name?.trim() ?? null;
  }
  return entry.author.name?.trim() ?? null;
}

function normalizeCategory(entry: AtomEntry): string | null {
  const categories = toArray(entry.category);
  const first = categories.find((cat) => Boolean(readAttr(cat, "term")));
  return first ? readAttr(first, "term") : null;
}

function normalizeSummary(summary: unknown): string | null {
  if (!summary) {
    return null;
  }
  if (typeof summary === "string") {
    return summary.trim() || null;
  }
  if (typeof summary === "object" && summary !== null) {
    const text = (summary as Record<string, unknown>)["#text"];
    if (typeof text === "string" && text.trim()) {
      return text.trim();
    }
  }
  return null;
}

function detectIntent(title: string): PostIntent {
  const normalized = title.toLowerCase();
  if (/\[(販售|出售|sale)\]/i.test(title) || /\bfor\s?sale\b/i.test(normalized)) {
    return "sell";
  }
  if (/\[(徵求|求購|buy)\]/i.test(title) || /\bwtb\b/i.test(normalized)) {
    return "buy";
  }
  if (/\[(閒聊|討論)\]/i.test(title)) {
    return "discussion";
  }
  return "unknown";
}

function parseIsoDate(value?: string): Date | null {
  if (!value) {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toArray<T>(value: T | T[] | null | undefined): T[] {
  if (value === undefined || value === null) {
    return [];
  }
  return Array.isArray(value) ? value : [value];
}

type AttributeCarrier = Record<string, unknown> | undefined | null;

function readAttr(source: AttributeCarrier, key: string): string | null {
  if (!source) {
    return null;
  }
  const record = source as Record<string, unknown>;
  const direct = record[key];
  if (typeof direct === "string" && direct.trim()) {
    return direct.trim();
  }
  const attribute = record[`@_${key}`];
  if (typeof attribute === "string" && attribute.trim()) {
    return attribute.trim();
  }
  return null;
}

export const MacshopAtom = {
  DEFAULT_ENDPOINT: DEFAULT_FEED_ENDPOINT,
  parse: parseMacshopAtomFeed,
  fetch: fetchMacshopAtomFeed,
};
