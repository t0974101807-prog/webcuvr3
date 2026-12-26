export default function AboutHeader() {
  return (
    <div>
      <div className="flex items-center gap-4 mb-5">
        <span className="w-12 h-px bg-[var(--color-accent)]"></span>
        <h2 className="text-[var(--color-accent)] dark:text-[#F2D27A] font-semibold uppercase tracking-[0.26em] text-[10px] sm:text-xs">
          Về Chúng Tôi
        </h2>
      </div>

      <h3 className="text-[2.5rem] sm:text-5xl md:text-[4.4rem] font-serif font-bold text-[var(--color-text-dark)] dark:text-slate-100 mb-6 leading-[0.96] tracking-[-0.05em]">
        Công ty Luật TNHH <br />
        <span className="text-[var(--color-primary)] dark:text-[#F2D27A]">Ánh Dương</span>
      </h3>

      <p className="text-lg sm:text-xl font-serif italic text-slate-600 dark:text-slate-300 border-l-2 border-[var(--color-accent)] pl-5 py-2 leading-relaxed bg-[#f9f5ef] dark:bg-[#121824] rounded-r-xl max-w-2xl">
        “Ánh Dương Law – Trí tuệ dẫn lối, pháp lý thực thi.”
      </p>
    </div>
  );
}
