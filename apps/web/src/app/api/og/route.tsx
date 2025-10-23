import { ImageResponse } from "next/og";
import type { NextRequest } from "next/server";

export const runtime = "edge";
export const alt = "MacShop Radar 分享圖";

const width = 1200;
const height = 630;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const titleParam = searchParams.get("title") || "MacShop Radar";
  const title = titleParam.length > 48 ? `${titleParam.slice(0, 45)}...` : titleParam;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "linear-gradient(135deg, #0f172a, #1e293b)",
          color: "#f8fafc",
          padding: "64px",
          flexDirection: "column",
          justifyContent: "space-between",
          fontFamily: "'Inter', 'Noto Sans TC', sans-serif"
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div style={{ fontSize: "20px", letterSpacing: "0.32em", textTransform: "uppercase", color: "#38bdf8" }}>
            PTT MACSHOP MARKET INSIGHTS
          </div>
          <div style={{ fontSize: "64px", fontWeight: 700, lineHeight: 1.1 }}>{title}</div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            <div style={{ fontSize: "28px", fontWeight: 600 }}>MacShop Radar</div>
            <div style={{ fontSize: "18px", color: "#cbd5f5" }}>即時追蹤 Apple 二手行情與熱門型號趨勢</div>
          </div>
          <div
            style={{
              width: "96px",
              height: "96px",
              borderRadius: "24px",
              background: "linear-gradient(135deg, #38bdf8, #06b6d4)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "42px",
              fontWeight: 700,
              color: "#0f172a",
              letterSpacing: "0.12em"
            }}
          >
            MR
          </div>
        </div>
      </div>
    ),
    {
      width,
      height
    }
  );
}
