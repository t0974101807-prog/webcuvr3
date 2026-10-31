import { useEffect, useMemo, useState } from "react";
import { BookOpen, Download, Loader2, Printer } from "lucide-react";
import { fetchApi } from "../utils/api";
import type { PublicCompanyCulture } from "../utils/companyCulture";

type PublicationMode = "handbook" | "poster" | "onboarding";

const onboardingSlugs = new Set([
  "van-hoa-anh-duong",
  "triet-ly-hoat-dong",
  "su-menh-tam-nhin",
  "gia-tri-cot-loi",
  "con-nguoi-anh-duong",
  "van-hoa-dong-doi",
  "van-hoa-phuc-vu-khach-hang",
  "dao-duc-va-chinh-truc",
]);

const publicationLabels: Record<PublicationMode, string> = {
  handbook: "Sổ tay văn hóa A4",
  poster: "Poster 6 giá trị A4",
  onboarding: "Cẩm nang hội nhập A4",
};

export default function CompanyCulturePage() {
  const [culture, setCulture] = useState<PublicCompanyCulture | null>(null);
  const [mode, setMode] = useState<PublicationMode>("handbook");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetchApi("/api/system/company-culture/public")
      .then(async response => {
        const result = await response.json();
        if (!response.ok || !result.success) {
          throw new Error(result.error || "Không thể tải nội dung văn hóa doanh nghiệp.");
        }
        if (active) setCulture(result.data as PublicCompanyCulture);
      })
      .catch(loadError => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Không thể tải nội dung văn hóa doanh nghiệp.");
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const sections = useMemo(() => {
    if (!culture) return [];
    return mode === "onboarding"
      ? culture.sections.filter(section => onboardingSlugs.has(section.slug))
      : culture.sections;
  }, [culture, mode]);
  const canPrint = Boolean(culture && (
    mode === "poster"
      ? culture.values.length > 0
      : mode === "onboarding"
        ? sections.length > 0
        : sections.length > 0 || culture.values.length > 0
  ));

  useEffect(() => {
    if (!culture) return;
    const previousTitle = document.title;
    document.title = `${culture.title} | Ánh Dương Law`;
    return () => { document.title = previousTitle; };
  }, [culture]);

  const printPublication = () => {
    if (!canPrint) return;
    const previousTitle = document.title;
    document.title = `${publicationLabels[mode]} - Ánh Dương Law`;
    window.addEventListener("afterprint", () => {
      document.title = previousTitle;
    }, { once: true });
    window.print();
  };

  return (
    <div className="company-culture-page min-h-screen bg-[#fbf8f2] text-slate-800">
      <style>{`
        @page { size: A4 portrait; margin: 14mm; }
        @media print {
          body * { visibility: hidden !important; }
          #culture-print-root, #culture-print-root * { visibility: visible !important; }
          .culture-print-values, .culture-print-values * { visibility: visible !important; }
          #culture-print-root { position: absolute !important; inset: 0 auto auto 0 !important; box-sizing: border-box !important; width: 100% !important; padding: 0 !important; background: #fff !important; color: #17252e !important; }
          .culture-no-print { display: none !important; }
          .culture-print-cover { box-sizing: border-box; min-height: 260mm; display: flex; flex-direction: column; justify-content: center; break-after: page; page-break-after: always; }
          .culture-print-section { break-inside: avoid; page-break-inside: avoid; }
          .culture-print-values { break-inside: avoid; page-break-inside: avoid; }
          .culture-print-poster { box-sizing: border-box; min-height: 267mm; border: 1.5mm solid #a77732; padding: 12mm; display: flex; flex-direction: column; justify-content: center; }
          .culture-print-poster-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 7mm; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>
      <div className="culture-no-print mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="mb-8 rounded-3xl bg-[#0b2735] px-6 py-12 text-white sm:px-10">
          <p className="mb-3 text-sm font-semibold uppercase tracking-[0.22em] text-amber-300">Ánh Dương Law · Văn hóa doanh nghiệp</p>
          <h1 className="max-w-3xl font-serif text-3xl font-bold sm:text-5xl">{culture?.title || "Văn hóa doanh nghiệp Ánh Dương Law"}</h1>
          <p className="mt-4 max-w-2xl text-lg leading-8 text-white/80">{culture?.subtitle || "Con người tạo nên giá trị – Văn hóa tạo nên sức mạnh"}</p>
        </div>
        <div className="mb-8 flex flex-col gap-4 rounded-2xl border border-[#e5dac9] bg-white p-5 sm:flex-row sm:items-end sm:justify-between">
          <label className="block max-w-md text-sm font-semibold text-slate-700">
            Bộ ấn phẩm
            <select value={mode} onChange={event => setMode(event.target.value as PublicationMode)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
              {Object.entries(publicationLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <button type="button" onClick={printPublication} disabled={!canPrint || isLoading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0b2735] px-5 py-3 font-semibold text-white hover:bg-[#173c4e] disabled:opacity-50">
            <Printer size={18} /> In / lưu PDF A4
          </button>
        </div>
        <p className="mb-8 flex items-start gap-2 text-sm leading-6 text-slate-600"><BookOpen className="mt-0.5 shrink-0 text-amber-700" size={18} />Ấn phẩm chỉ dùng các nội dung công khai đã được xuất bản. Quy chế và thông tin nội bộ không được đưa vào các tài liệu này.</p>
      </div>

      {isLoading && <div className="culture-no-print flex justify-center py-20 text-slate-600"><Loader2 className="animate-spin" /> <span className="ml-2">Đang tải văn hóa doanh nghiệp...</span></div>}
      {!isLoading && error && <div role="alert" className="culture-no-print mx-auto max-w-4xl rounded-xl border border-red-200 bg-red-50 p-5 text-red-800">{error}</div>}
      {!isLoading && culture && !canPrint && (
        <div className="culture-no-print mx-auto max-w-4xl rounded-xl border border-slate-200 bg-white p-6 text-slate-700">
          {mode === "onboarding"
            ? "Chưa có nội dung hội nhập được xuất bản. Vui lòng chọn mẫu khác hoặc quay lại sau."
            : "Nội dung văn hóa đang được rà soát và sẽ được cập nhật sau."}
        </div>
      )}

      {canPrint && culture && (
        <div id="culture-print-root" className="mx-auto max-w-5xl px-4 pb-16 sm:px-6 lg:px-8">
          {mode === "poster" ? (
            <section className="culture-print-poster rounded-3xl border-2 border-[#b78945] bg-white p-8 shadow-sm">
              <p className="text-center text-xs font-bold uppercase tracking-[0.25em] text-amber-700">Ánh Dương Law</p>
              <h2 className="mt-3 text-center font-serif text-3xl font-bold text-[#0b2735] sm:text-5xl">Sáu giá trị cốt lõi</h2>
              <p className="mx-auto mt-3 max-w-xl text-center text-slate-600">Những nguyên tắc định hướng cách chúng tôi hành động và hợp tác.</p>
              <div className="culture-print-poster-grid mt-8 grid gap-4 sm:grid-cols-2">
                {culture.values.map((value, index) => (
                  <article key={value.id} className="rounded-2xl border border-[#e5dac9] bg-[#fbf8f2] p-5">
                    <span className="text-sm font-bold tracking-widest text-amber-700">0{index + 1}</span>
                    <h3 className="mt-2 font-serif text-xl font-bold text-[#0b2735]">{value.title}</h3>
                    <p className="mt-2 leading-7 text-slate-600">{value.description}</p>
                  </article>
                ))}
              </div>
              <p className="mt-8 text-center font-serif text-lg font-semibold text-[#0b2735]">Trí tuệ dẫn lối – Pháp lý thực thi.</p>
            </section>
          ) : (
            <>
              <section className="culture-print-cover rounded-3xl bg-[#0b2735] p-10 text-white sm:p-16">
                <p className="text-sm font-bold uppercase tracking-[0.25em] text-amber-300">Ánh Dương Law</p>
                <div className="my-10 h-1 w-20 bg-amber-400" />
                <h2 className="max-w-3xl font-serif text-4xl font-bold leading-tight sm:text-6xl">
                  {mode === "onboarding" ? "Cẩm nang hội nhập" : "Sổ tay văn hóa doanh nghiệp"}
                </h2>
                <p className="mt-6 max-w-2xl text-xl leading-8 text-white/80">{culture.subtitle}</p>
                <p className="mt-16 text-sm font-semibold uppercase tracking-widest text-amber-200">Con người tạo nên giá trị · Văn hóa tạo nên sức mạnh</p>
              </section>
              <div className="culture-print-values my-8 rounded-2xl border border-[#e5dac9] bg-white p-6">
                <h3 className="font-serif text-2xl font-bold text-[#0b2735]">Sáu giá trị cốt lõi</h3>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  {culture.values.map((value, index) => (
                    <article key={value.id} className="rounded-xl bg-[#fbf8f2] p-5">
                      <span className="text-sm font-bold text-amber-700">0{index + 1}</span>
                      <h4 className="mt-1 font-bold text-[#0b2735]">{value.title}</h4>
                      <p className="mt-2 text-sm leading-6 text-slate-600">{value.description}</p>
                    </article>
                  ))}
                </div>
              </div>
              <section className="space-y-5">
                {sections.map(section => (
                  <article key={section.id} className="culture-print-section rounded-2xl border border-[#e5dac9] bg-white p-6 sm:p-8">
                    <p className="text-xs font-bold uppercase tracking-widest text-amber-700">Văn hóa Ánh Dương</p>
                    <h3 className="mt-2 font-serif text-2xl font-bold text-[#0b2735]">{section.title}</h3>
                    <p className="mt-2 text-lg font-medium leading-7 text-slate-600">{section.summary}</p>
                    {section.highlight && <p className="mt-5 border-l-4 border-amber-500 pl-4 font-semibold italic leading-7 text-[#173c4e]">{section.highlight}</p>}
                    <div className="mt-5 whitespace-pre-line text-[15px] leading-7 text-slate-700">{section.content}</div>
                  </article>
                ))}
              </section>
            </>
          )}
        </div>
      )}
      <div className="culture-no-print flex justify-center pb-12">
        <button type="button" onClick={printPublication} disabled={!canPrint || isLoading} className="inline-flex items-center gap-2 rounded-lg border border-[#0b2735] px-5 py-3 font-semibold text-[#0b2735] disabled:opacity-50">
          <Download size={18} /> Xuất ấn phẩm
        </button>
      </div>
    </div>
  );
}
