import { describe, expect, it } from "vitest";

import {
  NormalizationEngine,
  buildNormalizedKey,
  determineColorFamily,
  parseCapacityFromText
} from "./index";

const SAMPLE_CATALOG = {
  iPhone: [
    {
      product: "iPhone 15 Pro",
      model_number: "A3101",
      capacities: ["128GB", "256GB", "512GB", "1TB"],
      colors: ["太空黑色", "白色", "藍色"]
    },
    {
      product: "iPhone Air",
      model_number: "A3517",
      capacities: ["256GB", "512GB", "1TB"],
      colors: ["太空黑色", "雲白色", "淺金色", "天藍色"]
    }
  ],
  MacBook: [
    {
      product: 'MacBook Pro 14-inch (2023, M2 Pro)',
      model_number: "A2779",
      capacities: [],
      colors: ["太空灰色", "銀色"]
    }
  ],
  AppleWatch: [
    {
      product: "Apple Watch Series 10",
      model_number: "A3096",
      capacities: [],
      colors: ["星光色鋁金屬", "午夜色鋁金屬"]
    }
  ]
};

describe("parseCapacityFromText", () => {
  it("detects gigabytes", () => {
    expect(parseCapacityFromText("容量 256GB")).toBe(256);
  });

  it("converts terabytes to gigabytes", () => {
    expect(parseCapacityFromText("儲存空間 1TB")).toBe(1024);
  });

  it("ignores implausible small values", () => {
    expect(parseCapacityFromText("含 5g 鹽")).toBeNull();
  });
});

describe("buildNormalizedKey", () => {
  it("builds an iPhone key with capacity", () => {
    expect(
      buildNormalizedKey({
        category: "iphone",
        productName: "iPhone 15 Pro",
        capacityGb: 256
      })
    ).toBe("iphone::iPhone 15 Pro::256");
  });

  it("requires full Mac specs", () => {
    expect(
      buildNormalizedKey({
        category: "mac",
        productName: "MacBook Pro 14-inch (2023, M2 Pro)",
        chip: "M2 Pro",
        ramGb: 16,
        ssdGb: 512,
        year: 2023
      })
    ).toBe("mac::MacBook Pro 14-inch (2023, M2 Pro)::M2 Pro::16::512::2023");

    expect(
      buildNormalizedKey({
        category: "mac",
        productName: "MacBook Pro 14-inch (2023, M2 Pro)",
        chip: "M2 Pro",
        ramGb: 16,
        ssdGb: null,
        year: 2023
      })
    ).toBeNull();
  });
});

describe("determineColorFamily", () => {
  it("maps chinese color strings to families", () => {
    expect(determineColorFamily("太空黑色")).toBe("black");
    expect(determineColorFamily("(PRODUCT) RED")).toBe("red");
    expect(determineColorFamily("玫瑰金色")).toBe("pink");
    expect(determineColorFamily("星光色")).toBe("white");
  });
});

describe("NormalizationEngine", () => {
  const engine = NormalizationEngine.fromRawCatalog(SAMPLE_CATALOG);

  it("matches catalog entries and normalizes data", () => {
    const result = engine.normalize({
      title: "[販售] 台北 iPhone 15 Pro 256G 太空黑色 近全新",
      body: "盒裝齊全，含原廠保固。"
    });

    expect(result.matched).toBe(true);
    expect(result.category).toBe("iphone");
    expect(result.productName).toBe("iPhone 15 Pro");
    expect(result.capacityGb).toBe(256);
    expect(result.capacityLabel).toBe("256GB");
    expect(result.normalizedKey).toBe("iphone::iPhone 15 Pro::256");
    expect(result.color.series).toBe("太空黑色");
    expect(result.color.family).toBe("black");
  });

  it("falls back to product hints and produces Mac normalized keys when specs provided", () => {
    const result = engine.normalize({
      title: "[售] M2 Pro 14吋 MacBook Pro 16G/512G",
      body: "2023年購買 星光色 鍵盤無磨損",
      productHint: "MacBook Pro 14-inch (2023, M2 Pro)",
      chip: "M2 Pro",
      ramGb: 16,
      ssdGb: 512,
      year: 2023
    });

    expect(result.matched).toBe(true);
    expect(result.category).toBe("mac");
    expect(result.normalizedKey).toBe(
      "mac::MacBook Pro 14-inch (2023, M2 Pro)::M2 Pro::16::512::2023"
    );
    expect(result.color.family).toBe("white"); // 星光色 -> white family
  });

  it("returns partial data when no match is found", () => {
    const result = engine.normalize({
      title: "[販售] 罕見顏色 12吋 MacBook 256G",
      body: "2017 年粉紅色版本",
      productHint: "12-inch MacBook",
      categoryHint: "mac"
    });

    expect(result.matched).toBe(false);
    expect(result.productName).toBe("12-inch MacBook");
    expect(result.normalizedKey).toBeNull();
  });

  it("matches iPhone Air with various naming patterns", () => {
    // Test full name
    const result1 = engine.normalize({
      title: "[販售] iPhone Air 256GB 太空黑色",
      body: "全新未拆封"
    });
    expect(result1.matched).toBe(true);
    expect(result1.category).toBe("iphone");
    expect(result1.productName).toBe("iPhone Air");
    expect(result1.capacityGb).toBe(256);
    expect(result1.normalizedKey).toBe("iphone::iPhone Air::256");

    // Test without spaces
    const result2 = engine.normalize({
      title: "[售] iPhoneAir 512G 雲白色",
      body: "原廠保固中"
    });
    expect(result2.matched).toBe(true);
    expect(result2.productName).toBe("iPhone Air");
    expect(result2.capacityGb).toBe(512);

    // Test with "i Air" abbreviation
    const result3 = engine.normalize({
      title: "[賣] iAir 1T 天藍色",
      body: "全新"
    });
    expect(result3.matched).toBe(true);
    expect(result3.productName).toBe("iPhone Air");
    expect(result3.capacityGb).toBe(1024);
  });
});
