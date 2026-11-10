import React from "react";

export type ModuleShellProps = {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
};

export function ModuleShell({ title, subtitle, actions, children, className = "" }: ModuleShellProps) {
  return (
    <section className={`min-w-0 bg-white ${className}`}>
      <div className="sticky top-0 z-30 flex items-start justify-between gap-3 border-b border-slate-100 bg-white/95 px-5 py-4 shadow-sm backdrop-blur">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-slate-900">{title}</h2>
          {subtitle ? (
            <span className="mt-2 inline-flex max-w-full rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-700">
              {subtitle}
            </span>
          ) : null}
        </div>
        {actions ? <div className="shrink-0">{actions}</div> : null}
      </div>
      <div className="py-4 md:py-6">{children}</div>
    </section>
  );
}
