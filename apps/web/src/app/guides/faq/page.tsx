import type { Metadata } from "next";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const siteOrigin = siteUrl.replace(/\/$/, "");

export const metadata: Metadata = {
  title: "常見問題 FAQ",
  description: "瞭解 MacShop Radar 的資料來源、更新頻率與使用方式。",
  alternates: {
    canonical: "/guides/faq"
  },
  openGraph: {
    type: "article",
    url: `${siteOrigin}/guides/faq`,
    title: "MacShop Radar 常見問題",
    description: "瞭解 MacShop Radar 的資料來源、更新頻率與使用方式。",
    images: [
      {
        url: `${siteOrigin}/api/og?title=${encodeURIComponent("MacShop Radar FAQ")}`,
        width: 1200,
        height: 630,
        alt: "MacShop Radar FAQ"
      }
    ]
  },
  twitter: {
    card: "summary_large_image",
    title: "MacShop Radar 常見問題",
    description: "瞭解 MacShop Radar 的資料來源、更新頻率與使用方式。",
    images: [`${siteOrigin}/api/og?title=${encodeURIComponent("MacShop Radar FAQ")}`]
  }
};

const faqs = [
  {
    question: "MacShop Radar 的資料來源是什麼？",
    answer:
      "我們定時從 PTT MacShop 版爬取最新貼文，經由自動化解析與正規化後產生市場行情數據。"
  },
  {
    question: "行情資料多久更新一次？",
    answer:
      "爬蟲每 5 分鐘同步最新貼文，統計資料每 30 分鐘重新計算。頁面則採動態渲染以確保更新即時。"
  },
  {
    question: "為什麼有些貼文沒有納入統計？",
    answer:
      "僅包含擁有明確價格且解析信心分數達門檻的貼文；重複或格式不明確的內容會被排除。"
  },
  {
    question: "價格統計如何計算？",
    answer:
      "目前顯示的是 14 天滾動中位數與四分位距，並提供最低/最高價與樣本數作為參考。"
  },
  {
    question: "我可以下載資料或透過 API 存取嗎？",
    answer:
      "可以，網站提供公開唯讀 API，可依類別、型號、容量等條件取得最新貼文與統計。"
  }
];

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: faqs.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer
    }
  }))
};

const GuideFaqPage = () => {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-16">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <h1 className="text-3xl font-bold text-slate-900 dark:text-white">MacShop Radar 常見問題</h1>
      <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
        以下整理了平台最常被詢問的五大問題與使用建議，協助你快速了解資料更新流程與指標意義。
      </p>
      <div className="mt-8 space-y-6">
        {faqs.map((item) => (
          <section key={item.question} className="rounded-lg border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{item.question}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{item.answer}</p>
          </section>
        ))}
      </div>
    </main>
  );
};

export default GuideFaqPage;
