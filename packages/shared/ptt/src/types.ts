export interface AtomAuthor {
  name?: string;
}

export interface AtomLink {
  rel?: string;
  href?: string;
  type?: string;
  "@_rel"?: string;
  "@_href"?: string;
  "@_type"?: string;
}

export interface AtomCategory {
  term?: string;
  label?: string;
  "@_term"?: string;
  "@_label"?: string;
}

export interface AtomEntry {
  id?: string;
  title?: string;
  updated?: string;
  published?: string;
  summary?: unknown;
  author?: AtomAuthor | AtomAuthor[];
  category?: AtomCategory | AtomCategory[];
  link?: AtomLink | AtomLink[];
}

export interface ParsedAtomFeed {
  title?: string;
  updated?: string;
  entry: AtomEntry[];
}

export interface RawPost {
  id: string;
  title: string;
  url: string;
  category: string | null;
  intent: PostIntent;
  author: string | null;
  summary: string | null;
  publishedAt: Date | null;
  updatedAt: Date | null;
}

export type PostIntent = "sell" | "buy" | "discussion" | "unknown";

export interface FetchResult {
  xml: string;
  fetchedAt: Date;
}

export class AtomParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AtomParseError";
  }
}
