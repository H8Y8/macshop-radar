import { describe, expect, it } from "vitest";
import { parsePost } from "./parser";
import {
  normalizePriceToken,
  extractPrice,
  extractPriceCandidates,
} from "./price";
import { extractCapacityGb, extractRamGb, extractSsdGb } from "./capacity";
import { extractColor, extractColorRaw } from "./color";
import { detectCategory, detectIntent, extractChip, extractYear } from "./category";

describe("Price extraction", () => {
  it("normalizes price tokens correctly", () => {
    expect(normalizePriceToken("25000")).toBe(25000);
    expect(normalizePriceToken("2.5k")).toBe(2500);
    expect(normalizePriceToken("3萬")).toBe(30000);
    expect(normalizePriceToken("50千")).toBe(50000);
    expect(normalizePriceToken("5百")).toBe(500);
    expect(normalizePriceToken("30,000")).toBe(30000);
  });

  it("extracts prices from sale blocks", () => {
    const lines = [
      "商品狀況：九成新",
      "售價：28,000",
      "交易方式：面交",
    ];
    const price = extractPrice(lines);
    expect(price).toBe(28000);
  });

  it("handles k and 萬 formats", () => {
    const lines = ["售價 2.5k"];
    expect(extractPrice(lines)).toBe(2500);

    const lines2 = ["價格 3萬"];
    expect(extractPrice(lines2)).toBe(30000);
  });

  it("extracts multiple candidates correctly", () => {
    const lines = [
      "售價：25000",
      "價格：5000",
      "保固還有 180 天",
    ];
    const candidates = extractPriceCandidates(lines);
    expect(candidates).toContain(25000);
    expect(candidates).toContain(5000);
    expect(candidates).not.toContain(180); // Too small
  });
});

describe("Capacity extraction", () => {
  it("extracts capacity in GB", () => {
    expect(extractCapacityGb("iPhone 15 Pro 256GB")).toBe(256);
    expect(extractCapacityGb("512G 黑色")).toBe(512);
    expect(extractCapacityGb("1TB 容量")).toBe(1024);
    expect(extractCapacityGb("1.5T SSD")).toBe(1536);
  });

  it("extracts RAM for Mac", () => {
    expect(extractRamGb("16GB RAM")).toBe(16);
    expect(extractRamGb("32G 統一記憶體")).toBe(32);
    expect(extractRamGb("記憶體：8GB")).toBe(8);
  });

  it("extracts SSD for Mac", () => {
    expect(extractSsdGb("512GB SSD")).toBe(512);
    expect(extractSsdGb("1TB 硬碟")).toBe(1024);
    expect(extractSsdGb("2T PCIe")).toBe(2048);
  });

  it("ignores implausibly small values", () => {
    expect(extractCapacityGb("含 5g 鹽")).toBeNull();
    expect(extractCapacityGb("僅 32g")).toBeNull();
    // Note: 200GB is a valid capacity, so we test with smaller value
    expect(extractCapacityGb("重 8g")).toBeNull();
  });
});

describe("Color extraction", () => {
  it("extracts Chinese color names", () => {
    expect(extractColorRaw("太空黑色 iPhone")).toBeTruthy();
    expect(extractColorRaw("星光色 MacBook")).toBeTruthy();
    expect(extractColorRaw("午夜色")).toBeTruthy();
  });

  it("extracts English color names", () => {
    expect(extractColorRaw("Midnight iPhone")).toBeTruthy();
    expect(extractColorRaw("Starlight color")).toBeTruthy();
  });

  it("extracts color from title and body", () => {
    const title = "iPhone 15 Pro 256GB";
    const bodyLines = ["顏色：太空黑色", "狀況良好"];
    const color = extractColor(title, bodyLines);
    // Color extraction finds the keyword "太空黑", which is correct
    expect(color).toBeTruthy();
    expect(color).toContain("太空黑");
  });
});

describe("Category detection", () => {
  it("detects iPhone", () => {
    expect(detectCategory("iPhone 15 Pro")).toBe("iphone");
    expect(detectCategory("[售] iPhone 14")).toBe("iphone");
  });

  it("detects iPad", () => {
    expect(detectCategory("iPad Pro 12.9")).toBe("ipad");
    expect(detectCategory("iPad Air 第五代")).toBe("ipad");
  });

  it("detects Mac", () => {
    expect(detectCategory("MacBook Pro 14")).toBe("mac");
    expect(detectCategory("iMac 27 吋")).toBe("mac");
    expect(detectCategory("Mac mini M2")).toBe("mac");
  });

  it("detects Watch", () => {
    expect(detectCategory("Apple Watch Series 9")).toBe("watch");
    expect(detectCategory("Watch Ultra 2")).toBe("watch");
  });

  it("detects AirPods", () => {
    expect(detectCategory("AirPods Pro 第二代")).toBe("airpods");
    expect(detectCategory("HomePod mini")).toBe("airpods");
  });
});

describe("Intent detection", () => {
  it("detects sale intent", () => {
    expect(detectIntent("[售] iPhone 15 Pro")).toBe("sale");
    expect(detectIntent("[販售] MacBook")).toBe("sale");
  });

  it("detects wanted intent", () => {
    expect(detectIntent("[徵] iPad Pro")).toBe("wanted");
    expect(detectIntent("[徵求] AirPods")).toBe("wanted");
  });

  it("detects discussion intent", () => {
    expect(detectIntent("[討論] 該買哪一款")).toBe("discussion");
    expect(detectIntent("[請益] iPhone 升級建議")).toBe("discussion");
  });

  it("returns unknown for unclear intent", () => {
    expect(detectIntent("iPhone 15 Pro")).toBe("unknown");
  });
});

describe("Mac-specific extraction", () => {
  it("extracts chip information", () => {
    expect(extractChip("MacBook Pro M2 Pro")).toBeTruthy();
    expect(extractChip("M1 Max 晶片")).toBeTruthy();
    expect(extractChip("Intel Core i7")).toBeTruthy();
  });

  it("extracts year", () => {
    expect(extractYear("MacBook Pro 2023")).toBe(2023);
    expect(extractYear("2022 年購買")).toBe(2022);
  });
});

describe("Full parser integration", () => {
  it("parses iPhone sale post", () => {
    const input = {
      postUrl: "https://www.ptt.cc/bbs/MacShop/M.123.html",
      postId: "M.123",
      title: "[販售] 台北 iPhone 15 Pro 256GB 太空黑色",
      author: "testuser",
      content: `作者
testuser
看板
MacShop
標題
[販售] 台北 iPhone 15 Pro 256GB 太空黑色
時間
Mon Jan 15 10:30:00 2024

商品狀況：近全新，使用三個月
容量：256GB
顏色：太空黑色
售價：28,000
交易方式：面交、郵寄皆可
面交地點：台北車站

盒裝配件齊全，含原廠保固`,
      postTime: new Date("2024-01-15T10:30:00+08:00"),
    };

    const result = parsePost(input);

    expect(result.postIntent).toBe("sale");
    expect(result.category).toBe("iphone");
    expect(result.priceTwd).toBe(28000);
    expect(result.capacityGb).toBe(256);
    expect(result.colorRaw).toBeTruthy();
    expect(result.location).toBe("台北");
    expect(result.tradeType).toBe("both");
  });

  it("parses Mac sale post with specs", () => {
    const input = {
      postUrl: "https://www.ptt.cc/bbs/MacShop/M.456.html",
      postId: "M.456",
      title: "[售] MacBook Pro 14吋 M2 Pro 16G/512G",
      author: "testuser",
      content: `作者
testuser
看板
MacShop
標題
[售] MacBook Pro 14吋 M2 Pro 16G/512G
時間
Mon Jan 15 14:00:00 2024

機型：MacBook Pro 14-inch 2023
晶片：M2 Pro
記憶體：16GB
儲存：512GB SSD
顏色：太空灰
售價：5萬
購買時間：2023年
狀況：九成新`,
      postTime: new Date("2024-01-15T14:00:00+08:00"),
    };

    const result = parsePost(input);

    expect(result.postIntent).toBe("sale");
    expect(result.category).toBe("mac");
    expect(result.priceTwd).toBe(50000);
    expect(result.chip).toBeTruthy();
    expect(result.ramGb).toBe(16);
    expect(result.ssdGb).toBe(512);
    expect(result.year).toBe(2023);
  });

  it("handles wanted posts", () => {
    const input = {
      postUrl: "https://www.ptt.cc/bbs/MacShop/M.789.html",
      postId: "M.789",
      title: "[徵求] iPad Pro 12.9 第六代",
      author: "buyer",
      content: `作者
buyer
看板
MacShop
標題
[徵求] iPad Pro 12.9 第六代
時間
Mon Jan 15 16:00:00 2024

想購買 iPad Pro 12.9 第六代
容量 256GB 或以上
顏色不拘
預算：3萬以內
可面交台中或郵寄`,
      postTime: new Date("2024-01-15T16:00:00+08:00"),
    };

    const result = parsePost(input);

    expect(result.postIntent).toBe("wanted");
    expect(result.category).toBe("ipad");
    expect(result.priceTwd).toBe(30000);
    expect(result.capacityGb).toBe(256);
  });
});
