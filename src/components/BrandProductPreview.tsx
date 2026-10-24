import { useEffect, useState } from "react";
import type { BrandIdentity, BrandProductRecord } from "../utils/brandIdentity";
import { getBrandProductSides, type BrandProductSide, type BrandProductTemplate } from "../utils/brandProducts";
import { renderBrandProductCanvas } from "../utils/brandProductRenderer";
import { getBrandProductSize } from "../utils/brandProductSizing";

interface BrandProductPreviewProps {
  brand: BrandIdentity;
  product: BrandProductTemplate;
  record: BrandProductRecord;
}

export default function BrandProductPreview({ brand, product, record }: BrandProductPreviewProps) {
  const [previewFaces, setPreviewFaces] = useState<Array<{ side: BrandProductSide; url: string }>>([]);
  const [error, setError] = useState("");
  const sizedProduct = getBrandProductSize(product, record);

  useEffect(() => {
    let cancelled = false;
    setPreviewFaces([]);
    setError("");
    Promise.all(getBrandProductSides(product).map(async side => ({
      side,
      canvas: await renderBrandProductCanvas(product, record, brand, side)
    })))
      .then(faces => {
        if (!cancelled) setPreviewFaces(faces.map(({ side, canvas }) => ({ side, url: canvas.toDataURL("image/png") })));
      })
      .catch(reason => {
        if (!cancelled) setError(reason instanceof Error ? reason.message : "Không thể dựng bản xem trước.");
      });
    return () => { cancelled = true; };
  }, [brand, product, record]);

  return (
    <div className="space-y-2">
      <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Xem trước · {sizedProduct.dimensions}</p>
      <div className="flex min-h-48 flex-wrap items-center justify-center gap-4 overflow-hidden rounded-md border border-slate-200 bg-slate-100 p-3">
        {previewFaces.length
          ? previewFaces.map(({ side, url }) => (
            <figure key={side} className="space-y-1">
              {previewFaces.length > 1 && <figcaption className="text-center text-xs font-semibold text-slate-600">{side === "front" ? "Mặt trước" : "Mặt sau"}</figcaption>}
              <img src={url} alt={`Bản xem trước ${side === "front" ? "mặt trước" : "mặt sau"} ${product.name}`} className="max-h-[480px] max-w-full object-contain shadow-md" />
            </figure>
          ))
          : error
            ? <p role="alert" className="text-sm text-rose-700">{error}</p>
            : <p role="status" className="text-sm text-slate-500">Đang dựng bản xem trước…</p>}
      </div>
    </div>
  );
}
