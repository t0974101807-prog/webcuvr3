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
      className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${
        active ? 'bg-[var(--color-primary)] text-white' : 'text-gray-600 hover:bg-gray-50'
      }`}
    >
      {React.cloneElement(icon as React.ReactElement<any>, { size: 18 })}
      {label}
    </button>
  );
}