import React from "react";

export type ERPRecordStatusBarProps = {
  language: "vi" | "en";
  t: any;
  activeTab: string;
  setActiveTab: (value: string) => void;
  itemsPerPage: number;
  setItemsPerPage: (value: number) => void;
  filteredRecordsLength: number;
};

export default function ERPRecordStatusBar({
  language,
  t,
  activeTab,
  setActiveTab,
  itemsPerPage,
  setItemsPerPage,
  filteredRecordsLength,
}: ERPRecordStatusBarProps) {
  const tabs = ["all", "Tiếp nhận", "Chờ tài liệu", "Đang xử lý", "Hoàn thành", "overdue"];

  return (
    <div className="flex flex-wrap gap-3 items-center justify-between">
      <div className="flex items-center gap-2 overflow-x-auto pb-2 sm:pb-0 hide-scrollbar custom-scrollbar touch-pan-x">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={[
              "px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all duration-300 active:scale-95",
              activeTab === tab
                ? tab === "all"
                  ? "border border-teal-700 bg-teal-700 text-white shadow-sm"
                  : tab === "Tiếp nhận"
                    ? "border border-sky-700 bg-sky-700 text-white shadow-sm"
                    : tab === "Chờ tài liệu"
                      ? "border border-amber-700 bg-amber-700 text-white shadow-sm"
                      : tab === "Đang xử lý"
                        ? "border border-slate-700 bg-slate-700 text-white shadow-sm"
                        : tab === "Hoàn thành"
                          ? "border border-emerald-700 bg-emerald-700 text-white shadow-sm"
                          : "border border-rose-700 bg-rose-700 text-white shadow-sm"
                : tab === "overdue"
                  ? "bg-white text-[#b91c1c] border border-red-200 transition-all duration-300 hover:bg-red-50"
                  : tab === "Tiếp nhận"
                    ? "bg-white text-[#1d4ed8] border border-blue-200 transition-all duration-300 hover:bg-blue-50"
                    : tab === "Chờ tài liệu"
                      ? "bg-white text-[#b45309] border border-amber-200 transition-all duration-300 hover:bg-amber-50"
                      : tab === "Đang xử lý"
                        ? "bg-white text-[#1d4ed8] border border-blue-200 transition-all duration-300 hover:bg-blue-50"
                        : tab === "Hoàn thành"
                          ? "bg-white text-[#047857] border border-emerald-200 transition-all duration-300 hover:bg-emerald-50"
                          : "bg-white text-[#374151] border border-gray-200 transition-all duration-300 hover:bg-gray-50",
            ].join(" ")}
          >
            {tab === "all"
              ? t.allStatuses
              : tab === "overdue"
                ? language === "vi"
                  ? "Quá hạn"
                  : "Overdue"
                : tab}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between mt-4 w-full md:w-auto md:mt-0">
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <span>{language === "vi" ? "Xem" : "Show"}</span>
          <select
            value={itemsPerPage}
            onChange={(e) => setItemsPerPage(Number(e.target.value))}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2 text-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>
          <span>{t.items}</span>
        </div>
        <div className="ml-6 text-sm text-gray-600">
          {language === "vi" ? "Tổng số:" : "Total:"}{" "}
          <span className="font-bold text-[var(--color-text-dark)]">{filteredRecordsLength}</span>{" "}
          {t.records}
        </div>
      </div>
    </div>
  );
}
