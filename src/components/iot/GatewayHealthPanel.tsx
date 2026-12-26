import React from "react";

type GatewayHealthPanelProps = {
  language: "vi" | "en";
};

const labels = {
  vi: {
    title: "Tình trạng phần cứng Gateway",
    unavailable: "Chưa có dữ liệu",
    note: "Gateway chưa cung cấp API thu thập các chỉ số phần cứng này.",
    metrics: ["CPU Gateway (Pi 5)", "Dung lượng RAM", "Truyền tải MQTT", "Thời gian chạy liên tục (Uptime)"],
  },
  en: {
    title: "Gateway hardware health",
    unavailable: "No data available",
    note: "The gateway does not expose an API for collecting these hardware metrics.",
    metrics: ["Gateway CPU (Pi 5)", "Memory usage", "MQTT throughput", "Uptime"],
  },
} as const;

export function GatewayHealthPanel({ language }: GatewayHealthPanelProps) {
  const copy = labels[language];

  return (
    <section
      aria-labelledby="gateway-health-title"
      className="rounded-2xl border border-[#d6e7e5] bg-white p-5 shadow-sm"
    >
      <h2 id="gateway-health-title" className="text-sm font-bold text-[#123447]">
        {copy.title}
      </h2>
      <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {copy.metrics.map((metric) => (
          <div key={metric} className="min-w-0 rounded-xl border border-[#dfeae8] bg-[#f7fbfa] p-3">
            <dt className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-[#5d7380]">
              {metric}
            </dt>
            <dd className="text-xs font-mono text-[#123447]">{copy.unavailable}</dd>
          </div>
        ))}
      </dl>
      <p role="status" className="mt-4 text-xs text-[#5d7380]">
        {copy.note}
      </p>
    </section>
  );
}
