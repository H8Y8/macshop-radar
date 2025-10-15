export type PostIntent = "sale" | "wanted" | "discussion" | "unknown";

export type Category = "iphone" | "ipad" | "mac" | "watch" | "airpods";

export interface ParsedPost {
  // Basic metadata
  postUrl: string;
  postId: string;
  title: string;
  author: string | null;
  postTime: Date | null;

  // Extracted fields
  postIntent: PostIntent;
  category: Category | null;
  priceTwd: number | null;

  // Capacity (for iPhone, iPad, Mac)
  capacityGb: number | null;

  // Color hints
  colorRaw: string | null;

  // Mac-specific
  chip: string | null;
  ramGb: number | null;
  ssdGb: number | null;
  year: number | null;

  // Trading info
  tradeType: "face_to_face" | "shipping" | "both" | null;
  location: string | null;

  // Raw content for downstream processing
  cleanBody: string;
  rawContent: string;
}

export interface ParserInput {
  postUrl: string;
  postId: string;
  title: string;
  author: string | null;
  content: string;
  postTime?: Date | null;
}

export interface PriceExtractionResult {
  candidates: number[];
  selectedPrice: number | null;
}
