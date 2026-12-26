import React, { useState } from 'react';
import { OFFICIAL_BRAND_LOGO_URL } from '../../utils/brandIdentity';

export function CmsPreviewImage({
  src,
  alt,
  className,
  style,
  fallbackSrc = OFFICIAL_BRAND_LOGO_URL,
  loading = 'lazy',
}: {
  src?: string;
  alt: string;
  className: string;
  style?: React.CSSProperties;
  fallbackSrc?: string;
  loading?: 'eager' | 'lazy';
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const currentSrc = src || fallbackSrc;

  return (
    <img
      src={failedSrc === currentSrc ? fallbackSrc : currentSrc}
      alt={alt}
      className={className}
      style={style}
      loading={loading}
      decoding="async"
      onError={() => setFailedSrc(currentSrc)}
    />
  );
}

export function NavItem({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all ${
        active
          ? 'border border-[var(--color-primary)]/10 bg-[var(--color-primary)] text-white shadow-sm dark:border-[#F2D27A]/20 dark:bg-[#1D242B] dark:text-[#F2D27A]'
          : 'text-slate-600 hover:bg-[var(--color-primary)]/5 hover:text-[var(--color-primary)] dark:text-slate-300 dark:hover:bg-white/5 dark:hover:text-[#F2D27A]'
      }`}
    >
      <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-white/12 text-white dark:bg-[#F2D27A]/10 dark:text-[#F2D27A]' : 'text-slate-500 dark:text-slate-400'}`}>
        {React.cloneElement(icon as React.ReactElement<any>, { size: 16, strokeWidth: 1.9 })}
      </span>
      <span className="min-w-0 flex-1 text-left">{label}</span>
    </button>
  );
}