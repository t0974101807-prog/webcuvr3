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
    <section className={`min-w-0 max-w-full bg-white ${className}`}>
      <div className="module-shell-header relative flex items-start justify-between gap-2 border-b border-slate-100 bg-white px-3 py-3 shadow-sm sm:gap-3 sm:px-5 sm:py-4">
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-lg font-bold leading-tight text-slate-900 sm:text-xl">{title}</h2>
          {subtitle ? (
            <span className="module-shell-subtitle mt-2 inline-flex max-w-full rounded-full border px-2.5 py-1 text-[10px] font-semibold leading-snug sm:px-3 sm:text-[11px]">
              {subtitle}
            </span>
          ) : null}
        </div>
        {actions ? <div className="shrink-0 max-w-[42%]">{actions}</div> : null}
      </div>
      <div className="min-w-0 max-w-full px-3 py-4 sm:px-5 md:py-6">{children}</div>
    </section>
  );
}
