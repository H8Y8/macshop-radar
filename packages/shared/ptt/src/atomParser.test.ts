import { describe, expect, it } from "vitest";
import { parseMacshopAtomFeed } from "./atomParser";

const SAMPLE_FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>PTT MacShop</title>
  <updated>2024-04-10T04:42:00+08:00</updated>
  <entry>
    <title>[販售] MacBook Pro 14 M2 16G/512G</title>
    <link rel="alternate" type="text/html" href="https://www.ptt.cc/bbs/MACSHOP/M.1712714400.A.123.html" />
    <id>https://www.ptt.cc/bbs/MACSHOP/M.1712714400.A.123.html</id>
    <updated>2024-04-10T04:42:00+08:00</updated>
    <published>2024-04-10T04:10:00+08:00</published>
    <category term="sell" />
    <author><name>seller123</name></author>
    <summary type="html">&lt;p&gt;幾乎全新，台灣公司貨&lt;/p&gt;</summary>
  </entry>
  <entry>
    <title>[徵求] 收購 MacBook Air M1</title>
    <link rel="alternate" type="text/html" href="https://www.ptt.cc/bbs/MACSHOP/M.1712718800.A.456.html" />
    <id>https://www.ptt.cc/bbs/MACSHOP/M.1712718800.A.456.html</id>
    <updated>2024-04-10T05:53:00+08:00</updated>
    <published>2024-04-10T05:52:00+08:00</published>
    <author><name>buyer888</name></author>
    <summary type="html">&lt;p&gt;預算 24k，希望自取&lt;/p&gt;</summary>
  </entry>
  <entry>
    <title>[販售] MacBook Pro 14 M2 16G/512G</title>
    <link rel="alternate" type="text/html" href="https://www.ptt.cc/bbs/MACSHOP/M.1712714400.A.123.html" />
    <id>https://www.ptt.cc/bbs/MACSHOP/M.1712714400.A.123.html</id>
    <updated>2024-04-10T04:42:00+08:00</updated>
    <published>2024-04-10T04:10:00+08:00</published>
  </entry>
</feed>`;

describe("parseMacshopAtomFeed", () => {
  it("extracts posts with intent, author, and summary", () => {
    const posts = parseMacshopAtomFeed(SAMPLE_FEED);
    expect(posts).toHaveLength(2);

    const sellPost = posts[0];
    expect(sellPost.id).toBe("https://www.ptt.cc/bbs/MACSHOP/M.1712714400.A.123.html");
    expect(sellPost.intent).toBe("sell");
    expect(sellPost.author).toBe("seller123");
    expect(sellPost.summary).toContain("幾乎全新");
    expect(sellPost.category).toBe("sell");
    expect(sellPost.publishedAt?.toISOString()).toBe("2024-04-09T20:10:00.000Z");

    const buyPost = posts[1];
    expect(buyPost.intent).toBe("buy");
    expect(buyPost.category).toBeNull();
    expect(buyPost.summary).toContain("預算 24k");
  });

  it("throws for empty xml", () => {
    expect(() => parseMacshopAtomFeed("   ")).toThrowError(/empty xml/i);
  });
});
