import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { cmykToHex, hexToCmyk, hexToRgb, rgbToHex, type BrandColor, type CmykColor, type RgbColor } from "../utils/brandIdentity";

interface BrandColorEditorProps {
  color: BrandColor;
  isCoreColor: boolean;
  isReadOnly?: boolean;
  onChange: (changes: Partial<BrandColor>) => void;
  onRemove: () => void;
}

type RgbDraft = Record<keyof RgbColor, string>;
type CmykDraft = Record<keyof CmykColor, string>;

const toRgbDraft = (hex: string): RgbDraft => {
  const rgb = hexToRgb(hex);
  return { r: String(rgb.r), g: String(rgb.g), b: String(rgb.b) };
};

const toCmykDraft = (hex: string): CmykDraft => {
  const cmyk = hexToCmyk(hex);
  return { c: String(cmyk.c), m: String(cmyk.m), y: String(cmyk.y), k: String(cmyk.k) };
};

function boundedValue(value: string, maximum: number) {
  const parsed = Number(value);
  return Math.min(maximum, Math.max(0, Number.isFinite(parsed) ? parsed : 0));
}

export default function BrandColorEditor({ color, isCoreColor, isReadOnly = false, onChange, onRemove }: BrandColorEditorProps) {
  const [rgbDraft, setRgbDraft] = useState<RgbDraft>(() => toRgbDraft(color.hex));
  const [cmykDraft, setCmykDraft] = useState<CmykDraft>(() => toCmykDraft(color.hex));

  useEffect(() => {
    setRgbDraft(toRgbDraft(color.hex));
    setCmykDraft(toCmykDraft(color.hex));
  }, [color.hex]);

  const applyRgb = () => {
    const rgb = {
      r: boundedValue(rgbDraft.r, 255),
      g: boundedValue(rgbDraft.g, 255),
      b: boundedValue(rgbDraft.b, 255)
    };
    onChange({ hex: rgbToHex(rgb) });
  };

  const applyCmyk = () => {
    const cmyk = {
      c: boundedValue(cmykDraft.c, 100),
      m: boundedValue(cmykDraft.m, 100),
      y: boundedValue(cmykDraft.y, 100),
      k: boundedValue(cmykDraft.k, 100)
    };
    onChange({ hex: cmykToHex(cmyk) });
  };

  return (
    <article className="space-y-3 rounded-md border border-slate-200 bg-white p-3">
      <div className="flex items-start gap-3">
        <label className="min-w-0 flex-1 text-xs font-semibold text-slate-600">
          Tên màu
          <input value={color.name} onChange={event => onChange({ name: event.target.value })} maxLength={80} disabled={isReadOnly} className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2 text-sm text-slate-800 disabled:bg-slate-50" />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Mã HEX
          <span className="mt-1 flex items-center gap-2 rounded border border-slate-300 px-2 py-1.5">
            <input type="color" value={color.hex} onChange={event => onChange({ hex: event.target.value.toUpperCase() })} aria-label={`Chọn màu ${color.name}`} disabled={isReadOnly} className="h-7 w-8 cursor-pointer border-0 bg-transparent p-0 disabled:cursor-not-allowed" />
            <span className="font-mono text-xs text-slate-700">{color.hex}</span>
          </span>
        </label>
        {!isCoreColor && (
          <button type="button" onClick={onRemove} aria-label={`Xóa màu ${color.name}`} className="mt-5 rounded p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-700">
            <Trash2 size={15} />
          </button>
        )}
      </div>
      <div className="h-8 rounded" style={{ backgroundColor: color.hex }} aria-label={`Xem trước màu ${color.name}`} />
      <details className="rounded border border-slate-200 px-3 py-2">
        <summary className="cursor-pointer text-xs font-semibold text-slate-700">Thông số RGB / CMYK</summary>
        <div className="mt-3 space-y-3">
          <fieldset>
            <legend className="mb-1.5 text-[11px] font-bold uppercase text-slate-500">RGB · 0–255</legend>
            <div className="grid grid-cols-3 gap-2">
              {(["r", "g", "b"] as const).map(component => (
                <label key={component} className="text-[11px] font-semibold uppercase text-slate-500">
                  {component}
                  <input
                    type="number"
                    min={0}
                    max={255}
                    value={rgbDraft[component]}
                    onChange={event => setRgbDraft(current => ({ ...current, [component]: event.target.value }))}
                    onBlur={applyRgb}
                    disabled={isReadOnly}
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm text-slate-800"
                  />
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-1.5 text-[11px] font-bold uppercase text-slate-500">CMYK · %</legend>
            <div className="grid grid-cols-4 gap-2">
              {(["c", "m", "y", "k"] as const).map(component => (
                <label key={component} className="text-[11px] font-semibold uppercase text-slate-500">
                  {component}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={cmykDraft[component]}
                    onChange={event => setCmykDraft(current => ({ ...current, [component]: event.target.value }))}
                    onBlur={applyCmyk}
                    disabled={isReadOnly}
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm text-slate-800"
                  />
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </details>
    </article>
  );
}
