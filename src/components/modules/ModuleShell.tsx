import React from "react";

export type ModuleShellProps = {
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
  className?: string;
};

export function ModuleShell({ title, subtitle, children, className = "" }: ModuleShellProps) {
  return (
    <section className={`rounded-3xl border border-slate-200 bg-white shadow-sm ${className}`}>
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.22em] text-slate-500">Module</p>
          <h2 className="mt-1 text-xl font-bold text-slate-900">{title}</h2>
        </div>
        {subtitle ? (
          <span className="rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700">
            {subtitle}
          </span>
        ) : null}
      </div>
      <div className="p-4 md:p-6">{children}</div>
    </section>
  );
}
