import React, { useEffect, useRef, useState } from "react";
import { Check, Download, FileArchive, FileText, Palette, Plus, RotateCcw, Save, Trash2, Upload, X } from "lucide-react";
import JSZip from "jszip";
import { jsPDF } from "jspdf";
import { fetchApi } from "../utils/api";
import {
  archiveBrandLogo,
  BRAND_GOLD_COLORS,
  hexToCmyk,
  type BrandGoldArea,
  type BrandGoldChoice,
  type BrandAsset,
  type BrandAssetCategory,
  type BrandColor,
  type BrandIdentity,
  type BrandProductRecord,
  restoreBrandLogo
} from "../utils/brandIdentity";
import { getBrandProductsForCategory } from "../utils/brandProducts";
import { useBrandIdentity } from "../hooks/useBrandIdentity";
import { canvasToCmykPrintPdf } from "../utils/printReadyCardPdf";
import { downloadBrandIdentityWordDocument } from "../utils/brandIdentityWordExport";
import BrandColorEditor from "./BrandColorEditor";
import BrandCollateralStudio from "./BrandCollateralStudio";

const LOGO_ASSETS = [
  { name: "Biểu trưng chính thức · PNG", url: "/brand/anh-duong-mark-official.png", filename: "anh-duong-mark-official.png", widthMm: 90, heightMm: 90 },
  { name: "Logo ngang · SVG", url: "/brand/anh-duong-logo-horizontal.svg", filename: "anh-duong-logo-horizontal.svg", widthMm: 200, heightMm: 56 },
  { name: "Logo đứng · SVG", url: "/brand/anh-duong-logo.svg", filename: "anh-duong-logo.svg", widthMm: 90, heightMm: 81 },
  { name: "Biểu trưng AD · SVG", url: "/brand/anh-duong-mark.svg", filename: "anh-duong-mark.svg", widthMm: 60, heightMm: 53 },
  { name: "Logo độc lập · giấy ngà", url: "/brand/anh-duong-logo-offwhite.svg", filename: "anh-duong-logo-offwhite.svg", widthMm: 112, heightMm: 100 }
];

function drawContainedImage(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, maxWidth: number, maxHeight: number) {
  const scale = Math.min(maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
  const width = image.naturalWidth * scale;
  const height = image.naturalHeight * scale;
  context.drawImage(image, x + (maxWidth - width) / 2, y + (maxHeight - height) / 2, width, height);
}

async function createLogoCanvas(url: string, widthMm: number, heightMm: number) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(widthMm * 300 / 25.4);
  canvas.height = Math.round(heightMm * 300 / 25.4);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Không thể dựng logo để xuất CMYK.");
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  drawContainedImage(context, image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function createBrandGuide(brand: BrandIdentity) {
  const canvas = document.createElement("canvas");
  canvas.width = 1680;
  canvas.height = 1520;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("Không thể tạo bảng màu thương hiệu.");

  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = brand.primaryColor;
  context.fillRect(0, 0, canvas.width, 34);
  context.fillRect(0, canvas.height - 26, canvas.width, 26);

  if (brand.logoUrl) {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.src = brand.logoUrl;
    await image.decode();
    drawContainedImage(context, image, 90, 80, 570, 260);
  }

  context.fillStyle = brand.darkColor;
  context.font = `34px ${brand.headingFont}, serif`;
  context.fillText(brand.tagline, 100, 380, 1250);
  context.font = `bold 25px ${brand.headingFont}, sans-serif`;
  context.fillText("BẢNG MÀU THƯƠNG HIỆU", 100, 500);

  brand.colorPalette.slice(0, 6).forEach((swatch, index) => {
    const x = 100 + (index % 3) * 510;
    const y = 555 + Math.floor(index / 3) * 340;
    const rgb = swatch.hex.match(/[0-9a-f]{2}/gi)?.map(value => Number.parseInt(value, 16)) || [0, 0, 0];
    const cmyk = hexToCmyk(swatch.hex);
    context.fillStyle = swatch.hex;
    context.fillRect(x, y, 430, 220);
    context.fillStyle = brand.darkColor;
    context.font = `bold 22px ${brand.bodyFont}, sans-serif`;
    context.fillText(swatch.name.toUpperCase(), x, y + 270);
    context.font = `20px ${brand.bodyFont}, sans-serif`;
    context.fillText(`HEX  ${swatch.hex}`, x, y + 312);
    context.fillText(`RGB  ${rgb.join("  ")}`, x, y + 350);
    context.fillText(`CMYK  ${cmyk.c}  ${cmyk.m}  ${cmyk.y}  ${cmyk.k}%`, x, y + 388);
  });

  context.font = "18px Arial, sans-serif";
  context.fillStyle = "#5B6570";
  context.fillText(brand.printSpecifications.slice(0, 180), 100, 1460, 1450);
  return canvas;
}

export default function BrandIdentityManager({ logoSettingsPanel }: { logoSettingsPanel?: React.ReactNode }) {
  const { brandIdentity, setBrandIdentity, isLoading: isLoadingBrandIdentity, loadError: brandIdentityLoadError, retryLoad } = useBrandIdentity();
  const [draft, setDraft] = useState<BrandIdentity>(brandIdentity);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isUploadingBrandAssets, setIsUploadingBrandAssets] = useState(false);
  const [isExportingKit, setIsExportingKit] = useState(false);
  const [isExportingWord, setIsExportingWord] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [selectedAssetCategory, setSelectedAssetCategory] = useState("stationery");
  const [newAssetCategoryName, setNewAssetCategoryName] = useState("");
  const [selectedProductsByCategory, setSelectedProductsByCategory] = useState<Record<string, string>>({});
  const [requestedProduct, setRequestedProduct] = useState<{ id: string; requestId: number } | null>(null);
  const productRequestId = useRef(0);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const brandAssetInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setDraft(brandIdentity);
    setSelectedAssetCategory(current => brandIdentity.assetCategories.some(category => category.id === current)
      ? current
      : brandIdentity.assetCategories[0]?.id || "");
  }, [brandIdentity]);

  const updateDraft = <K extends keyof BrandIdentity>(key: K, value: BrandIdentity[K]) => {
    setDraft(current => ({ ...current, [key]: value }));
  };

  const updateGoldAssignment = (area: BrandGoldArea, choice: BrandGoldChoice) => {
    setDraft(current => {
      const goldAssignments = { ...current.goldAssignments, [area]: choice };
      if (area !== "collateral") return { ...current, goldAssignments };

      const accentColor = BRAND_GOLD_COLORS[choice].hex;
      return {
        ...current,
        goldAssignments,
        accentColor,
        colorPalette: current.colorPalette.map(color => color.id === "accent"
          ? { ...color, name: "Vàng thương hiệu · màu nhấn", hex: accentColor }
          : color)
      };
    });
  };

  const persistBrandIdentity = async (identity: BrandIdentity) => {
    setIsSaving(true);
    setSaveMessage("");
    setSaveError("");
    try {
      const response = await fetchApi("/api/system/brand-identity", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(identity)
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Không thể lưu bộ nhận diện.");
      setBrandIdentity(result.data);
      setDraft(result.data);
      window.dispatchEvent(new Event("brand-identity-updated"));
      setSaveMessage("Đã lưu bộ nhận diện thương hiệu.");
      return true;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Không thể lưu bộ nhận diện.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const updatePaletteColor = (id: string, changes: Partial<BrandColor>) => {
    setDraft(current => {
      const colorPalette = current.colorPalette.map(color => color.id === id ? { ...color, ...changes } : color);
      return {
        ...current,
        colorPalette,
        primaryColor: colorPalette.find(color => color.id === "primary")?.hex || current.primaryColor,
        accentColor: colorPalette.find(color => color.id === "accent")?.hex || current.accentColor,
        darkColor: colorPalette.find(color => color.id === "dark")?.hex || current.darkColor
      };
    });
  };

  const addPaletteColor = () => {
    if (draft.colorPalette.length >= 50) {
      setSaveError("Bảng màu đã đạt giới hạn 50 màu.");
      return;
    }
    const id = `custom-${Date.now()}`;
    updateDraft("colorPalette", [...draft.colorPalette, { id, name: "Màu mới", hex: "#4F6D7A" }]);
  };

  const removePaletteColor = (id: string) => {
    if (["primary", "accent", "dark"].includes(id)) return;
    updateDraft("colorPalette", draft.colorPalette.filter(color => color.id !== id));
  };

  const removeLogoFromLibrary = async (asset: string, filename: string) => {
    if (!window.confirm(`Gỡ "${filename}" khỏi thư viện đang dùng? Bạn có thể khôi phục logo trong kho lưu trữ.`)) return;
    try {
      await persistBrandIdentity(archiveBrandLogo(draft, asset));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : `Không thể lưu trữ "${filename}".`);
    }
  };

  const restoreLogoToLibrary = async (asset: string, filename: string) => {
    try {
      await persistBrandIdentity(restoreBrandLogo(draft, asset));
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : `Không thể khôi phục "${filename}".`);
    }
  };

  const handleLogoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    input.value = "";
    if (!files.length) return;
    if (draft.logoAssets.length + files.length > 24) {
      setSaveError("Thư viện logo đã đạt giới hạn 24 tệp.");
      return;
    }
    if (files.some(file => !["image/png", "image/jpeg", "image/webp"].includes(file.type))) {
      alert("Chỉ hỗ trợ logo PNG, JPG hoặc WEBP để bảo đảm an toàn khi hiển thị.");
      return;
    }
    if (files.some(file => file.size > 5 * 1024 * 1024)) {
      alert("Mỗi tệp logo tối đa 5 MB.");
      return;
    }

    setIsUploadingLogo(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append("image", file);
        const response = await fetchApi("/api/upload", { method: "POST", body: formData });
        const result = await response.json();
        if (!response.ok || !result.imageUrl) throw new Error(result.error || `Không thể tải ${file.name} lên.`);
        uploadedUrls.push(result.imageUrl);
      }
      setDraft(current => ({
        ...current,
        logoUrl: uploadedUrls[uploadedUrls.length - 1],
        logoAssets: Array.from(new Set([...current.logoAssets, ...uploadedUrls])).slice(0, 24)
      }));
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tải logo lên.");
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleBrandAssetUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    input.value = "";
    if (!files.length) return;
    if (draft.brandAssets.length + files.length > 100) {
      setSaveError("Thư viện đã đạt giới hạn 100 tệp.");
      return;
    }
    const allowedExtensions = new Set([".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf", ".doc", ".docx", ".xls", ".xlsx"]);
    const hasInvalidFile = files.some(file => {
      const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
      return !allowedExtensions.has(extension) || file.size > 20 * 1024 * 1024;
    });
    if (hasInvalidFile) {
      setSaveError("Chỉ hỗ trợ PNG, JPG, GIF, PDF, DOC/DOCX, XLS/XLSX và mỗi tệp tối đa 20 MB.");
      return;
    }

    setIsUploadingBrandAssets(true);
    setSaveError("");
    try {
      const uploadedAssets: BrandAsset[] = [];
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        const response = await fetchApi("/api/upload", { method: "POST", body: formData });
        const result = await response.json();
        const url = result.fileUrl || result.imageUrl;
        if (!response.ok || typeof url !== "string" || !url) {
          throw new Error(result.error || `Không thể tải "${file.name}" lên.`);
        }
        uploadedAssets.push({
          id: `asset-${Date.now()}-${uploadedAssets.length}`,
          name: file.name,
          url,
          mimeType: file.type || "application/octet-stream",
          categoryId: selectedAssetCategory || draft.assetCategories[0]?.id || "core"
        });
      }
      setDraft(current => ({
        ...current,
        brandAssets: [...current.brandAssets, ...uploadedAssets].slice(0, 100)
      }));
      setSaveMessage("Đã tải tệp lên. Bấm Lưu nhận diện để lưu vào thư viện thương hiệu.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Không thể tải tệp thương hiệu lên.");
    } finally {
      setIsUploadingBrandAssets(false);
    }
  };

  const removeBrandAsset = (asset: BrandAsset) => {
    if (!window.confirm(`Gỡ "${asset.name}" khỏi thư viện bộ nhận diện?`)) return;
    updateDraft("brandAssets", draft.brandAssets.filter(item => item.id !== asset.id));
  };

  const addAssetCategory = () => {
    const name = newAssetCategoryName.trim();
    if (!name) return;
    if (draft.assetCategories.length >= 30) {
      setSaveError("Danh mục đã đạt giới hạn 30 mục.");
      return;
    }
    const id = `custom-${Date.now()}`;
    updateDraft("assetCategories", [...draft.assetCategories, { id, name, description: "" }]);
    setSelectedAssetCategory(id);
    setNewAssetCategoryName("");
  };

  const updateAssetCategory = (id: string, changes: Partial<BrandAssetCategory>) => {
    updateDraft("assetCategories", draft.assetCategories.map(category =>
      category.id === id ? { ...category, ...changes } : category
    ));
  };

  const removeAssetCategory = (category: BrandAssetCategory) => {
    if (draft.assetCategories.length <= 1) {
      setSaveError("Cần giữ lại ít nhất một danh mục.");
      return;
    }
    if (!window.confirm(`Xóa danh mục "${category.name}"? Các tệp trong danh mục sẽ chuyển sang danh mục đầu tiên còn lại.`)) return;
    const remainingCategories = draft.assetCategories.filter(item => item.id !== category.id);
    const replacementCategoryId = remainingCategories[0].id;
    setDraft(current => ({
      ...current,
      assetCategories: remainingCategories,
      brandAssets: current.brandAssets.map(asset => asset.categoryId === category.id
        ? { ...asset, categoryId: replacementCategoryId }
        : asset)
    }));
    if (selectedAssetCategory === category.id) setSelectedAssetCategory(replacementCategoryId);
  };

  const saveBrandIdentity = async () => {
    await persistBrandIdentity(draft);
  };

  const saveBrandProduct = async (record: BrandProductRecord) => {
    const nextIdentity = {
      ...draft,
      brandProductRecords: [
        ...draft.brandProductRecords.filter(product => product.id !== record.id),
        record
      ]
    };
    return persistBrandIdentity(nextIdentity);
  };

  const openBrandProduct = (productId: string) => {
    setRequestedProduct({ id: productId, requestId: ++productRequestId.current });
  };

  const downloadBrandKit = async () => {
    setIsExportingKit(true);
    try {
      const zip = new JSZip();
      const folder = zip.folder("anh-duong-brand-kit");
      if (!folder) throw new Error("Không thể tạo thư mục bộ nhận diện.");

      const builtInUrls = new Set(LOGO_ASSETS.map(asset => asset.url));
      const uploadedAssets = draft.logoAssets
        .filter(url => !builtInUrls.has(url))
        .map(url => {
          const filename = decodeURIComponent(url.split("/").pop() || "logo-upload").replace(/[^a-zA-Z0-9._-]/g, "_");
          return { name: filename, url, filename, widthMm: 90, heightMm: 54 };
        });
      const allAssets = [
        ...LOGO_ASSETS.filter(asset => draft.logoAssets.includes(asset.url)),
        ...uploadedAssets
      ];
      const assetResults = await Promise.allSettled(allAssets.map(async asset => {
        const response = await fetch(asset.url);
        if (!response.ok) throw new Error(`Không thể tải ${asset.filename}.`);
        folder.file(`logo/${asset.filename}`, await response.blob());
        const logoCanvas = await createLogoCanvas(asset.url, asset.widthMm, asset.heightMm);
        const cmykLogo = canvasToCmykPrintPdf([logoCanvas], asset.widthMm, asset.heightMm);
        folder.file(`logo/${asset.filename.replace(/\.(svg|png|jpe?g|webp)$/i, "-CMYK.pdf")}`, await cmykLogo.arrayBuffer());
      }));
      const failedAssets = assetResults.flatMap((result, index) => result.status === "rejected" ? [allAssets[index].filename] : []);
      if (failedAssets.length > 0) {
        throw new Error(`Không thể đóng gói logo: ${failedAssets.join(", ")}.`);
      }

      const fileResults = await Promise.allSettled(draft.brandAssets.map(async asset => {
        const response = await fetch(asset.url);
        if (!response.ok) throw new Error(`Không thể tải ${asset.name}.`);
        const filename = decodeURIComponent(asset.url.split("/").pop() || asset.name).replace(/[^a-zA-Z0-9._-]/g, "_");
        folder.file(`resources/${filename}`, await response.blob());
      }));
      if (fileResults.some(result => result.status === "rejected")) {
        throw new Error("Không thể đóng gói một hoặc nhiều tệp bổ sung trong thư viện thương hiệu.");
      }

      const colorEntries = draft.colorPalette.map(({ hex, name }) => {
        const rgb = hex.match(/[0-9a-f]{2}/gi)?.map(value => Number.parseInt(value, 16)) || [0, 0, 0];
        return { name, hex, rgb, cmyk: hexToCmyk(hex) };
      });
      folder.file("brand-identity.json", JSON.stringify({
        ...draft,
        colorSpaces: {
          RGB: colorEntries.map(({ name, hex, rgb }) => ({ name, hex, rgb })),
          CMYK: colorEntries.map(({ name, hex, cmyk }) => ({ name, sourceHex: hex, ...cmyk, unit: "percent" }))
        },
        cmykNote: "CMYK is a generic conversion from RGB; apply the print provider's ICC profile for calibrated output."
      }, null, 2));

      const guide = await createBrandGuide(draft);
      folder.file("brand-guide-RGB.png", guide.toDataURL("image/png").split(",")[1], { base64: true });
      const rgbPdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4", compress: true });
      rgbPdf.addImage(guide.toDataURL("image/png"), "PNG", 0, 0, 297, 210);
      folder.file("brand-guide-RGB.pdf", rgbPdf.output("arraybuffer"));
      folder.file("brand-guide-CMYK-generic.pdf", await canvasToCmykPrintPdf([guide], 297, 210).arrayBuffer());

      const archive = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } });
      const url = URL.createObjectURL(archive);
      const link = document.createElement("a");
      link.href = url;
      link.download = "anh-duong-brand-kit-RGB-CMYK.zip";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể tạo bộ file thương hiệu.");
    } finally {
      setIsExportingKit(false);
    }
  };

  const downloadBrandGuideWord = async () => {
    setIsExportingWord(true);
    setSaveError("");
    setSaveMessage("");
    try {
      await downloadBrandIdentityWordDocument(draft);
      setSaveMessage("Đã tạo cẩm nang nhận diện thương hiệu Word.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Không thể tạo cẩm nang Word.");
    } finally {
      setIsExportingWord(false);
    }
  };

  if (isLoadingBrandIdentity) {
    return (
      <section role="status" aria-live="polite" className="rounded-md border border-slate-200 bg-white p-5 text-sm text-slate-600">
        Đang tải bộ nhận diện thương hiệu…
      </section>
    );
  }

  if (brandIdentityLoadError) {
    return (
      <section role="alert" className="space-y-3 rounded-md border border-rose-200 bg-rose-50 p-5">
        <p className="text-sm font-medium text-rose-800">{brandIdentityLoadError} Chưa thể chỉnh sửa hoặc xuất dữ liệu mặc định để tránh ghi đè cấu hình đã lưu.</p>
        <button type="button" onClick={retryLoad} className="rounded-md border border-rose-300 bg-white px-3 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100">
          Thử tải lại
        </button>
      </section>
    );
  }

  const textField = (key: "companyName" | "legalName" | "tagline" | "website" | "phone" | "email" | "address", label: string) => (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input value={draft[key]} onChange={event => updateDraft(key, event.target.value)} className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[var(--color-primary)]" />
    </label>
  );
  const hasUnsavedChanges = JSON.stringify(draft) !== JSON.stringify(brandIdentity);
  const identityPreview = (
    <div className="space-y-2 rounded-md border border-slate-200 bg-white p-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Xem trước nhận diện</p>
      <div className="flex min-h-20 items-center gap-3">
        {draft.logoUrl
          ? <img src={draft.logoUrl} alt="Logo thương hiệu" className="max-h-16 max-w-24 object-contain" />
          : <span className="text-xs italic text-slate-400">Chưa cấu hình logo</span>}
        <div className="min-w-0">
          <p className="truncate text-sm font-bold" style={{ color: draft.primaryColor, fontFamily: draft.headingFont }}>{draft.companyName}</p>
          <p className="mt-1 line-clamp-2 text-xs text-slate-600" style={{ fontFamily: draft.bodyFont }}>{draft.tagline}</p>
          <p className="mt-1 line-clamp-1 text-[10px] text-slate-500">{draft.legalName}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {draft.colorPalette.map(color => (
          <span key={color.id} className="h-5 min-w-5 rounded border border-slate-200 px-1 text-[9px] leading-5 text-white" style={{ backgroundColor: color.hex }} title={`${color.name}: ${color.hex}`} />
        ))}
      </div>
      <p className="line-clamp-3 whitespace-pre-wrap text-[10px] leading-4 text-slate-500">{draft.usageGuidelines}</p>
    </div>
  );
  const logoLibraryPanel = (
    <div className="min-w-0 space-y-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <input ref={logoInputRef} type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={handleLogoUpload} className="hidden" />
        <button type="button" onClick={() => logoInputRef.current?.click()} disabled={isUploadingLogo} className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <Upload size={16} /> {isUploadingLogo ? "Đang tải logo..." : "Tải logo vào thư viện"}
        </button>
        {draft.logoUrl && (
          <button type="button" onClick={() => updateDraft("logoUrl", "")} className="inline-flex items-center justify-center gap-2 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50">
            <X size={15} /> Bỏ logo đang dùng
          </button>
        )}
        <span className="text-xs leading-5 text-slate-500">PNG, JPG hoặc WEBP · tối đa 5 MB/tệp · ưu tiên nền trong suốt.</span>
      </div>
      <div className="border-t border-slate-200 pt-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h5 className="text-xs font-bold uppercase text-slate-600">Thư viện logo</h5>
          <span className="text-[11px] text-slate-500">{draft.logoAssets.length} file</span>
        </div>
        {draft.logoAssets.length === 0 ? (
          <p className="rounded border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">Thư viện logo đang trống.</p>
        ) : (
          <div className="grid gap-2">
            {draft.logoAssets.map((asset, index) => {
              const filename = decodeURIComponent(asset.split("/").pop() || `logo-${index + 1}`);
              const isActive = draft.logoUrl === asset;
              return (
                <div key={`${asset}-${index}`} className={`flex min-w-0 items-center gap-1 rounded-md border p-1 transition-colors ${isActive ? "border-[var(--color-primary)] bg-white ring-1 ring-[var(--color-primary)]" : "border-slate-200 bg-white hover:border-slate-400"}`}>
                  <button type="button" onClick={() => updateDraft("logoUrl", asset)} aria-pressed={isActive} className="flex min-w-0 flex-1 items-center gap-3 rounded p-1 text-left">
                    <span className="flex h-12 w-14 shrink-0 items-center justify-center overflow-hidden rounded border border-slate-100 bg-white p-1"><img src={asset} alt="" className="max-h-full max-w-full object-contain" /></span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold text-slate-700">{filename}</span><span className="mt-0.5 block text-[10px] text-slate-500">{isActive ? "Đang dùng cho thẻ, danh thiếp và brand kit" : "Logo đã lưu"}</span></span>
                    {isActive && <Check size={16} className="shrink-0 text-[var(--color-primary)]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLogoFromLibrary(asset, filename)}
                    disabled={isSaving}
                    aria-label={`Gỡ ${filename} khỏi thư viện logo`}
                    title={isActive ? "Gỡ logo khỏi thư viện và bỏ áp dụng" : "Gỡ khỏi thư viện"}
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-slate-500 hover:bg-rose-50 hover:text-rose-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              );
            })}
          </div>
        )}
        <p className="mt-2 text-[11px] leading-4 text-slate-500">Logo được gỡ sẽ chuyển vào kho lưu trữ; tệp gốc không bị xóa và có thể khôi phục sau khi tải lại trang.</p>
        <div className="mt-3 border-t border-slate-200 pt-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h5 className="text-xs font-bold uppercase text-slate-600">Kho lưu trữ logo</h5>
            <span className="text-[11px] text-slate-500">{draft.archivedLogoAssets.length} file</span>
          </div>
          {draft.archivedLogoAssets.length === 0 ? (
            <p className="rounded border border-dashed border-slate-300 p-3 text-center text-xs text-slate-500">Logo đã gỡ sẽ xuất hiện tại đây để khôi phục.</p>
          ) : (
            <div className="grid gap-2">
              {draft.archivedLogoAssets.map((asset, index) => {
                const filename = decodeURIComponent(asset.split("/").pop() || `logo-luu-tru-${index + 1}`);
                return (
                  <div key={`${asset}-${index}`} className="flex min-w-0 items-center gap-2 rounded-md border border-slate-200 bg-white p-2">
                    <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-700">{filename}</span>
                    <button type="button" onClick={() => void restoreLogoToLibrary(asset, filename)} disabled={isSaving} className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 px-2 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                      <RotateCcw size={13} /> Khôi phục
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
      <div className="border-t border-slate-200 pt-3">
        <h5 className="mb-2 text-xs font-bold uppercase text-slate-600">Kho file logo</h5>
        <div className="grid gap-2">
          {LOGO_ASSETS.filter(asset => draft.logoAssets.includes(asset.url)).map(asset => <a key={asset.url} href={asset.url} download={asset.filename} className="flex min-w-0 items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[var(--color-primary)] hover:underline"><span className="truncate">{asset.name}</span><Download size={13} className="shrink-0" /></a>)}
          {draft.logoUrl && <a href={draft.logoUrl} download className="flex min-w-0 items-center justify-between gap-2 rounded border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:underline"><span className="truncate">Logo đang dùng</span><Download size={13} className="shrink-0" /></a>}
        </div>
      </div>
      <button type="button" onClick={downloadBrandKit} disabled={isExportingKit} className="inline-flex items-center justify-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
        <FileArchive size={16} /> {isExportingKit ? "Đang đóng gói..." : "Tải bộ nhận diện RGB + CMYK"}
      </button>
      <p className="text-[11px] leading-4 text-slate-500">Gồm logo SVG, bảng màu, PNG và PDF RGB/CMYK. CMYK tổng quát; nhà in có thể áp ICC profile riêng.</p>
      <button type="button" onClick={() => void downloadBrandGuideWord()} disabled={isExportingWord} className="inline-flex items-center justify-center gap-2 rounded-md border border-[var(--color-primary)] bg-white px-3 py-2 text-sm font-semibold text-[var(--color-primary)] hover:bg-slate-50 disabled:opacity-50">
        <FileText size={16} /> {isExportingWord ? "Đang tạo Word..." : "Tải cẩm nang Word (.docx)"}
      </button>
    </div>
  );

  return (
    <section className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
      <header className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Palette size={21} className="text-[var(--color-primary)]" />
          <div>
            <h4 className="font-bold text-slate-900">Logo & bộ nhận diện thương hiệu</h4>
            <p className="mt-0.5 text-xs text-slate-500">Áp dụng cho danh thiếp và thẻ nhân viên toàn hệ thống</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setDraft(brandIdentity)} className="inline-flex items-center gap-2 rounded-md border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
            <RotateCcw size={15} /> Hoàn tác
          </button>
          <button type="button" onClick={saveBrandIdentity} disabled={isSaving || isUploadingLogo || isUploadingBrandAssets} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
            <Save size={15} /> {isSaving ? "Đang lưu..." : "Lưu nhận diện"}
          </button>
        </div>
      </header>
      <div className="space-y-2 px-5 pt-4" aria-live="polite">
        {hasUnsavedChanges && <p className="text-xs font-medium text-amber-800">Có thay đổi chưa lưu.</p>}
        {saveMessage && <p role="status" className="text-xs font-medium text-emerald-800">{saveMessage}</p>}
        {saveError && <p role="alert" className="text-xs font-medium text-rose-800">{saveError}</p>}
      </div>

      <div className="space-y-5 p-5">
        <div className={`grid min-w-0 items-start gap-4 ${logoSettingsPanel ? "md:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]" : ""}`}>
          {logoSettingsPanel && <div className="min-w-0">{logoSettingsPanel}</div>}
          <div className="min-w-0 space-y-4">
            {identityPreview}
            {logoLibraryPanel}
          </div>
        </div>
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            {textField("companyName", "Tên thương hiệu")}
            {textField("legalName", "Tên pháp lý đầy đủ")}
            {textField("tagline", "Slogan")}
            {textField("phone", "Điện thoại công ty")}
            {textField("email", "Email công ty")}
            {textField("website", "Website")}
            {textField("address", "Địa chỉ văn phòng")}
          </div>

          <section aria-labelledby="brand-colors-title" className="space-y-3">
            <section aria-labelledby="gold-areas-title" className="space-y-3 rounded-md border border-amber-200 bg-amber-50/50 p-4">
              <div>
                <h5 id="gold-areas-title" className="text-sm font-bold text-slate-800">Màu vàng theo khu vực</h5>
                <p className="mt-0.5 text-xs text-slate-600">Chọn độc lập một trong hai sắc vàng cho giao diện và ấn phẩm. Lựa chọn được lưu cùng bộ nhận diện.</p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {([
                  ["website", "Website"],
                  ["application", "Ứng dụng / ERP"],
                  ["collateral", "Bộ nhận diện / ấn phẩm"],
                  ["status", "Trạng thái / cảnh báo"]
                ] as const).map(([area, label]) => (
                  <label key={area} className="block text-sm font-medium text-slate-700">
                    {label}
                    <select
                      value={draft.goldAssignments[area]}
                      onChange={event => updateGoldAssignment(area, event.target.value === "heritage" ? "heritage" : "bright")}
                      className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {(Object.entries(BRAND_GOLD_COLORS) as [BrandGoldChoice, BrandColor][]).map(([choice, color]) => (
                        <option key={choice} value={choice}>{color.name} · {color.hex}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
              <div className="flex flex-wrap gap-3" aria-label="Các sắc vàng khả dụng">
                {Object.values(BRAND_GOLD_COLORS).map(color => (
                  <span key={color.id} className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <span className="h-4 w-4 rounded border border-slate-300" style={{ backgroundColor: color.hex }} />
                    {color.name} · {color.hex}
                  </span>
                ))}
              </div>
            </section>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h5 id="brand-colors-title" className="text-sm font-bold text-slate-800">Bảng màu thương hiệu</h5>
                <p className="mt-0.5 text-xs text-slate-500">Chỉnh sửa theo HEX, RGB hoặc CMYK; các hệ màu được quy đổi đồng bộ.</p>
              </div>
              <button type="button" onClick={addPaletteColor} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                <Plus size={14} /> Thêm màu
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {draft.colorPalette.map(color => (
                <BrandColorEditor
                  key={color.id}
                  color={color}
                  isCoreColor={["primary", "accent", "dark"].includes(color.id)}
                  isReadOnly={["accent", "gold-heritage", "gold-bright"].includes(color.id)}
                  onChange={changes => updatePaletteColor(color.id, changes)}
                  onRemove={() => removePaletteColor(color.id)}
                />
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-md border border-slate-200 p-4">
            <h5 className="text-sm font-bold text-slate-800">Kiểu chữ và hướng dẫn sử dụng</h5>
            <div className="grid gap-3 sm:grid-cols-2">
              {([
                ["headingFont", "Phông tiêu đề"],
                ["bodyFont", "Phông nội dung"]
              ] as const).map(([key, label]) => (
                <label key={key} className="text-sm font-medium text-slate-700">
                  {label}
                  <select value={draft[key]} onChange={event => updateDraft(key, event.target.value)} className="mt-1.5 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm">
                    {["Be Vietnam Pro", "Playfair Display", "Avenir", "Arial", "Georgia", "Helvetica", "Inter", "Times New Roman", "system-ui"].map(font => <option key={font} value={font}>{font}</option>)}
                  </select>
                </label>
              ))}
            </div>
            <label className="block text-sm font-medium text-slate-700">
              Hướng dẫn sử dụng thương hiệu
              <textarea value={draft.usageGuidelines} onChange={event => updateDraft("usageGuidelines", event.target.value)} maxLength={4000} rows={4} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </label>
          </section>

          <section className="grid gap-3 rounded-md border border-slate-200 p-4 md:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">
              Ý nghĩa và cấu trúc logo
              <textarea value={draft.logoConcept} onChange={event => updateDraft("logoConcept", event.target.value)} maxLength={1000} rows={3} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Vùng an toàn của logo
              <textarea value={draft.logoClearSpace} onChange={event => updateDraft("logoClearSpace", event.target.value)} maxLength={500} rows={3} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </label>
            <label className="block text-sm font-medium text-slate-700 md:col-span-2">
              Quy cách in ấn
              <textarea value={draft.printSpecifications} onChange={event => updateDraft("printSpecifications", event.target.value)} maxLength={2000} rows={2} className="mt-1.5 w-full rounded-md border border-slate-300 px-3 py-2 text-sm" />
            </label>
          </section>

          <section className="space-y-3 rounded-md border border-slate-200 p-4" aria-labelledby="brand-assets-title">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h5 id="brand-assets-title" className="text-sm font-bold text-slate-800">Tài sản thương hiệu bổ sung</h5>
                <p className="mt-0.5 text-xs text-slate-500">Thư viện có thể mở rộng với hình ảnh, tài liệu và biểu mẫu.</p>
              </div>
            </div>
            <div className="flex flex-wrap items-end gap-3 rounded-md bg-slate-50 p-3">
              <label className="min-w-52 flex-1 text-xs font-semibold text-slate-600">
                Danh mục lưu tệp mới
                <select value={selectedAssetCategory} onChange={event => setSelectedAssetCategory(event.target.value)} className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm">
                  {draft.assetCategories.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
              <label className="min-w-52 flex-1 text-xs font-semibold text-slate-600">
                Mở rộng danh mục
                <input value={newAssetCategoryName} onChange={event => setNewAssetCategoryName(event.target.value)} maxLength={100} placeholder="Tên danh mục mới" className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm" />
              </label>
              <button type="button" onClick={addAssetCategory} disabled={!newAssetCategoryName.trim()} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 disabled:opacity-50">
                <Plus size={14} /> Thêm danh mục
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-light)]">
                <Upload size={14} /> {isUploadingBrandAssets ? "Đang tải..." : "Tải tệp"}
                <input ref={brandAssetInputRef} type="file" multiple accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx" onChange={event => void handleBrandAssetUpload(event)} disabled={isUploadingBrandAssets} className="sr-only" />
              </label>
            </div>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {draft.assetCategories.map(category => {
                const categoryAssets = draft.brandAssets.filter(asset => asset.categoryId === category.id);
                const categoryProducts = getBrandProductsForCategory(category.id);
                const selectedProductId = selectedProductsByCategory[category.id] || categoryProducts[0]?.id || "";
                const selectedProduct = categoryProducts.find(product => product.id === selectedProductId);
                return (
                  <article key={category.id} className="space-y-3 rounded-md border border-slate-200 bg-white p-3">
                    <div className="flex items-center gap-2">
                      <label className="min-w-0 flex-1">
                        <span className="sr-only">Tên danh mục</span>
                        <input value={category.name} onChange={event => updateAssetCategory(category.id, { name: event.target.value })} maxLength={100} className="w-full rounded border border-slate-300 px-2.5 py-2 text-sm font-bold text-slate-800" />
                      </label>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">{categoryAssets.length}</span>
                      {draft.assetCategories.length > 1 && (
                        <button type="button" onClick={() => removeAssetCategory(category)} aria-label={`Xóa danh mục ${category.name}`} className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                    <label className="block text-xs text-slate-600">
                      Nội dung / ứng dụng
                      <textarea value={category.description} onChange={event => updateAssetCategory(category.id, { description: event.target.value })} maxLength={500} rows={2} className="mt-1 w-full rounded border border-slate-300 px-2.5 py-2" />
                    </label>
                    <div className="space-y-2 rounded-md bg-slate-50 p-2.5">
                      {categoryProducts.length ? (
                        <>
                          <label className="block text-xs font-semibold text-slate-700">
                            Mẫu sản phẩm cụ thể
                            <select
                              aria-label={`Sản phẩm trong danh mục ${category.name}`}
                              value={selectedProductId}
                              onChange={event => setSelectedProductsByCategory(current => ({ ...current, [category.id]: event.target.value }))}
                              className="mt-1 w-full rounded border border-slate-300 bg-white px-2.5 py-2 text-sm font-normal"
                            >
                              {categoryProducts.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}
                            </select>
                          </label>
                          <button
                            type="button"
                            onClick={() => selectedProduct && openBrandProduct(selectedProduct.id)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-md border border-[var(--color-primary)] bg-white px-3 py-2 text-xs font-semibold text-[var(--color-primary)] hover:bg-teal-50"
                          >
                            Mở và chỉnh sửa sản phẩm
                          </button>
                        </>
                      ) : (
                        <p className="text-xs leading-5 text-slate-600">Danh mục này chưa có mẫu sản phẩm để mở.</p>
                      )}
                    </div>
                    {categoryAssets.length ? (
                      <ul className="space-y-2">
                        {categoryAssets.map(asset => {
                          const isImage = asset.mimeType.startsWith("image/") || /\.(png|jpe?g|gif|webp)$/i.test(asset.url);
                          return (
                            <li key={asset.id} className="flex min-w-0 items-center gap-2 rounded border border-slate-200 p-2">
                              {isImage
                                ? <img src={asset.url} alt="" className="h-10 w-12 shrink-0 rounded border border-slate-100 object-contain" />
                                : <FileText size={20} className="mx-2 shrink-0 text-slate-500" />}
                              <a href={asset.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-xs font-medium text-[var(--color-primary)] hover:underline" title={asset.name}>{asset.name}</a>
                              <select aria-label={`Chuyển ${asset.name} sang danh mục`} value={asset.categoryId} onChange={event => updateDraft("brandAssets", draft.brandAssets.map(item => item.id === asset.id ? { ...item, categoryId: event.target.value } : item))} className="max-w-28 rounded border border-slate-300 px-1 py-1 text-[10px]">
                                {draft.assetCategories.map(option => <option key={option.id} value={option.id}>{option.name}</option>)}
                              </select>
                              <button type="button" onClick={() => removeBrandAsset(asset)} aria-label={`Gỡ tệp ${asset.name}`} className="rounded p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700">
                                <Trash2 size={14} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="rounded border border-dashed border-slate-300 px-3 py-4 text-center text-xs text-slate-500">Chưa có tệp trong danh mục này.</p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        </div>

      </div>
      <div className="px-5 pb-5">
        <BrandCollateralStudio brand={draft} onSaveRecord={saveBrandProduct} requestedProduct={requestedProduct} />
      </div>
    </section>
  );
}