import React, { useMemo, useState } from "react";
import {
  ComposedChart,
  Line,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  Area,
} from "recharts";

// --- Helpers ---
const twd = (n) => n?.toLocaleString("zh-TW");
const devColor = (d) => (d <= -0.05 ? "text-emerald-600" : d >= 0.05 ? "text-rose-600" : "text-gray-500");
const devBg = (d) => (d <= -0.05 ? "bg-emerald-50" : d >= 0.05 ? "bg-rose-50" : "bg-gray-50");
const devLabel = (d) => (d <= -0.05 ? "便宜" : d >= 0.05 ? "偏高" : "合理");

// --- Sample data (wireframe only) ---
const sampleLatest = Array.from({ length: 12 }).map((_, i) => ({
  model: i % 3 === 0 ? "iPhone 15 Pro" : i % 3 === 1 ? "iPhone 14 Pro" : "iPhone 13",
  capacity: i % 3 === 0 ? 256 : i % 3 === 1 ? 128 : 64,
  color: i % 4 === 0 ? "自然鈦" : i % 4 === 1 ? "黑色" : i % 4 === 2 ? "藍色" : "紫色",
  price: 19000 + i * 800,
  ref: 20000 + (i % 5) * 600,
  trade: i % 3 === 0 ? "面交" : i % 3 === 1 ? "郵寄" : "皆可",
  time: i % 2 === 0 ? "2 小時前" : "5 小時前",
  link: "#",
}));

const spark = (n = 20, base = 28_000) =>
  Array.from({ length: n }).map((_, i) => ({ x: i, y: base + Math.sin(i / 2) * 600 + (i % 5) * 80 }));

const trending = [
  { title: "iPhone 15 Pro 256GB", median: 28900, delta7: +0.04, data: spark() },
  { title: "iPhone 14 Pro 128GB", median: 23500, delta7: -0.02, data: spark(20, 24_000) },
  { title: "iPad Air (M2)", median: 16900, delta7: +0.01, data: spark(20, 17_000) },
  { title: "MacBook Air 13 (M2/8/256/2022)", median: 26900, delta7: -0.03, data: spark(20, 27_500) },
  { title: "Apple Watch S9", median: 9800, delta7: +0.00, data: spark(20, 10_000) },
  { title: "AirPods Pro (USB‑C)", median: 5200, delta7: -0.01, data: spark(20, 5300) },
];

const trendSeries = Array.from({ length: 60 }).map((_, i) => ({
  day: `9/${(i + 1).toString().padStart(2, "0")}`,
  sale: 28000 + Math.sin(i / 4) * 500 + (i % 7) * 30,
  wanted: 27000 + Math.cos(i / 5) * 450 + (i % 5) * 20,
  volSale: 10 + (i % 6),
  volWanted: 5 + (i % 4),
}));

export default function Wireframes() {
  const [tab, setTab] = useState("home");
  return (
    <div className="min-h-screen bg-white text-gray-900">
      <header className="sticky top-0 z-20 backdrop-blur bg-white/70 border-b">
        <div className="mx-auto max-w-6xl px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-2xl bg-black text-white grid place-items-center text-sm font-semibold">MR</div>
            <div>
              <h1 className="text-xl font-semibold leading-tight">MacShop Radar</h1>
              <p className="text-xs text-gray-500">PTT MacShop 行情雷達 · 低保真線框</p>
            </div>
          </div>
          <nav className="flex gap-2 text-sm">
            <button onClick={() => setTab("home")} className={`px-3 py-1.5 rounded-xl border ${tab === "home" ? "bg-gray-900 text-white border-gray-900" : "hover:bg-gray-100"}`}>首頁</button>
            <button onClick={() => setTab("detail")} className={`px-3 py-1.5 rounded-xl border ${tab === "detail" ? "bg-gray-900 text-white border-gray-900" : "hover:bg-gray-100"}`}>型號詳情</button>
          </nav>
        </div>
      </header>

      {tab === "home" ? <HomeWireframe /> : <DetailWireframe />}

      <footer className="py-10 text-center text-xs text-gray-500">v0 線框 · 以實際開發為準</footer>
    </div>
  );
}

function HomeWireframe() {
  const [intent, setIntent] = useState("sale");
  const [shown, setShown] = useState(50);
  const rows = useMemo(() => sampleLatest.map((r) => ({
    ...r,
    dev: (r.price - r.ref) / r.ref,
  })), []);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Filters (wireframe) */}
      <div className="mb-4 grid grid-cols-2 md:grid-cols-5 gap-3">
        <select className="w-full rounded-2xl border px-3 py-2 text-sm">
          <option>iPhone</option>
          <option>iPad</option>
          <option>Mac</option>
          <option>Watch</option>
          <option>AirPods</option>
        </select>
        <input className="rounded-2xl border px-3 py-2 text-sm" placeholder="型號關鍵字（例：15 Pro）" />
        <select className="w-full rounded-2xl border px-3 py-2 text-sm">
          <option>容量（僅 iPhone）</option>
          <option>128GB</option>
          <option>256GB</option>
          <option>512GB</option>
        </select>
        <select className="w-full rounded-2xl border px-3 py-2 text-sm">
          <option>交易方式</option>
          <option>面交</option>
          <option>郵寄</option>
          <option>皆可</option>
        </select>
        <select className="w-full rounded-2xl border px-3 py-2 text-sm">
          <option>時間窗：72 小時</option>
          <option>7 天</option>
          <option>14 天</option>
        </select>
      </div>

      {/* Intent tabs */}
      <div className="flex items-center gap-2 mb-3">
        <button onClick={() => setIntent("sale")} className={`px-3 py-1.5 rounded-xl border text-sm ${intent === "sale" ? "bg-gray-900 text-white border-gray-900" : "hover:bg-gray-100"}`}>販售</button>
        <button onClick={() => setIntent("wanted")} className={`px-3 py-1.5 rounded-xl border text-sm ${intent === "wanted" ? "bg-gray-900 text-white border-gray-900" : "hover:bg-gray-100"}`}>徵求</button>
        <span className="ml-auto text-xs text-gray-500">近 72 小時 · 即時更新</span>
      </div>

      {/* Latest table */}
      <div className="rounded-2xl border overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-gray-600">
            <tr className="*:text-left *:px-3 *:py-2">
              <th className="w-[18%]">型號</th>
              <th className="w-[8%]">容量</th>
              <th className="w-[12%]">顏色</th>
              <th className="w-[10%]">開價</th>
              <th className="w-[14%]">參考市價（14d）</th>
              <th className="w-[10%]">偏差%</th>
              <th className="w-[10%]">交易方式</th>
              <th className="w-[10%]">時間</th>
              <th className="w-[8%]">連結</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, shown).map((r, idx) => (
              <tr key={idx} className={`border-t ${idx % 2 ? "bg-white" : "bg-gray-50/50"}`}>
                <td className="px-3 py-2 font-medium">{r.model}</td>
                <td className="px-3 py-2">{r.capacity ?? "—"}</td>
                <td className="px-3 py-2">{r.color}</td>
                <td className="px-3 py-2 font-semibold">${twd(r.price)}</td>
                <td className="px-3 py-2 text-gray-700">${twd(r.ref)}</td>
                <td className={`px-3 py-2 font-semibold ${devColor(r.dev)}`}>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-xl text-xs ${devBg(r.dev)} ${devColor(r.dev)} border`}>{(r.dev * 100).toFixed(0)}% · {devLabel(r.dev)}</span>
                </td>
                <td className="px-3 py-2">{r.trade}</td>
                <td className="px-3 py-2 text-gray-500">{r.time}</td>
                <td className="px-3 py-2"><a className="text-blue-600 hover:underline" href={r.link}>前往</a></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex items-center justify-between px-3 py-2 text-xs text-gray-500">
          <span>已顯示 {Math.min(shown, 200)} / 200</span>
          <button onClick={() => setShown((s) => Math.min(s + 50, 200))} className="px-3 py-1.5 rounded-xl border hover:bg-gray-100">載入更多</button>
        </div>
      </div>

      {/* Trending models */}
      <h3 className="mt-8 mb-3 text-base font-semibold">熱門型號（近 14 天售方貼文數 Top 6）</h3>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {trending.map((t, i) => (
          <div key={i} className="rounded-2xl border p-4 flex flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-sm font-medium">{t.title}</div>
                <div className="text-xs text-gray-500">14d 中位數：${twd(t.median)}</div>
              </div>
              <span className={`text-xs font-medium ${t.delta7 >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                7 日變化：{(t.delta7 * 100).toFixed(1)}%
              </span>
            </div>
            <div className="h-16 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={t.data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                  <Area type="monotone" dataKey="y" stroke="#111827" fill="#1118270f" strokeWidth={1.5} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function DetailWireframe() {
  // Distribution (box-like) sample
  const dist = { min: 26000, p25: 27800, median: 28900, p75: 29900, max: 32000 };
  const min = dist.min, max = dist.max;
  const pct = (v) => ((v - min) / (max - min)) * 100;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6">
      {/* Header controls */}
      <div className="flex flex-col md:flex-row md:items-end gap-3 mb-5">
        <div className="flex-1">
          <label className="text-xs text-gray-500">品類 / 型號</label>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <select className="rounded-2xl border px-3 py-2 text-sm">
              <option>iPhone</option>
              <option>iPad</option>
              <option>Mac</option>
              <option>Watch</option>
              <option>AirPods</option>
            </select>
            <input className="rounded-2xl border px-3 py-2 text-sm" placeholder="型號（例：iPhone 15 Pro）" />
          </div>
        </div>
        <div>
          <label className="text-xs text-gray-500">容量（iPhone）</label>
          <select className="rounded-2xl border px-3 py-2 text-sm">
            <option>128GB</option>
            <option>256GB</option>
            <option>512GB</option>
            <option>1TB</option>
          </select>
        </div>
        <div>
          <label className="text-xs text-gray-500">意圖</label>
          <select className="rounded-2xl border px-3 py-2 text-sm">
            <option>販售</option>
            <option>徵求</option>
          </select>
        </div>
      </div>

      {/* Distribution (box plot style) */}
      <div className="rounded-2xl border p-4 mb-5">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-base font-semibold">14 天價格分佈（盒鬚風格）</h3>
          <div className="text-xs text-gray-500">樣本數：134</div>
        </div>
        <div className="relative h-20 bg-gray-50 rounded-xl border">
          {/* whisker left */}
          <div className="absolute top-1/2 -translate-y-1/2 h-0.5 bg-gray-400" style={{ left: pct(dist.min) + "%", width: (pct(dist.p25) - pct(dist.min)) + "%" }} />
          {/* whisker right */}
          <div className="absolute top-1/2 -translate-y-1/2 h-0.5 bg-gray-400" style={{ left: pct(dist.p75) + "%", width: (pct(dist.max) - pct(dist.p75)) + "%" }} />
          {/* box */}
          <div className="absolute top-1/2 -translate-y-1/2 h-8 bg-blue-100 border-2 border-blue-300 rounded-md" style={{ left: pct(dist.p25) + "%", width: (pct(dist.p75) - pct(dist.p25)) + "%" }} />
          {/* median */}
          <div className="absolute top-1/2 -translate-y-1/2 w-0.5 bg-blue-600" style={{ left: pct(dist.median) + "%", height: "3.5rem" }} />
          {/* scale labels */}
          <div className="absolute -bottom-6 left-0 text-[10px] text-gray-500">${twd(min)}</div>
          <div className="absolute -bottom-6 right-0 text-[10px] text-gray-500">${twd(max)}</div>
        </div>
        <div className="mt-3 grid grid-cols-5 gap-2 text-xs text-gray-700">
          <Stat label="P25" value={`$${twd(dist.p25)}`} />
          <Stat label="Median" value={`$${twd(dist.median)}`} />
          <Stat label="P75" value={`$${twd(dist.p75)}`} />
          <Stat label="Min" value={`$${twd(dist.min)}`} />
          <Stat label="Max" value={`$${twd(dist.max)}`} />
        </div>
      </div>

      {/* Trend + Volume */}
      <div className="rounded-2xl border p-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-base font-semibold">7 日移動中位數 & 每日貼文數</h3>
          <div className="flex items-center gap-2 text-xs">
            <button className="px-2 py-1 rounded-lg border bg-gray-900 text-white">90 天</button>
            <button className="px-2 py-1 rounded-lg border hover:bg-gray-100">180 天</button>
            <button className="px-2 py-1 rounded-lg border hover:bg-gray-100">365 天</button>
          </div>
        </div>
        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trendSeries} margin={{ top: 10, right: 20, bottom: 0, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="day" hide />
              <YAxis yAxisId="left" orientation="left" tickFormatter={(v) => `$${(v/1000).toFixed(0)}k`} width={50} />
              <YAxis yAxisId="right" orientation="right" width={30} tick={{ fontSize: 10 }} />
              <Tooltip formatter={(v, n) => (n.includes("vol") ? [v, n] : ["$" + twd(Math.round(v)), n])} />
              <Legend />
              <Line yAxisId="left" type="monotone" dataKey="sale" stroke="#111827" strokeWidth={2} name="售方 7日中位" dot={false} />
              <Line yAxisId="left" type="monotone" dataKey="wanted" stroke="#2563eb" strokeWidth={2} name="徵求 7日中位" dot={false} />
              <Bar yAxisId="right" dataKey="volSale" name="售方貼文數" fill="#11182722" />
              <Bar yAxisId="right" dataKey="volWanted" name="徵求貼文數" fill="#2563eb22" />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border p-2 bg-white">
      <div className="text-[10px] text-gray-500">{label}</div>
      <div className="text-sm font-semibold">{value}</div>
    </div>
  );
}
