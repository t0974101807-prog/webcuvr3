import { useEffect, useMemo, useRef, useState } from "react";
import { Archive, Download, FileImage, FileText, RotateCcw, Save, Upload } from "lucide-react";
import type { BrandIdentity, BrandProductRecord } from "../utils/brandIdentity";
import { fetchApi } from "../utils/api";
import {
  BRAND_PRODUCT_CATALOG,
  BRAND_PRODUCT_CATEGORY_NAMES,
  getBrandProductRecord,
  getBrandProductTemplate,
  isBrandProductImage
} from "../utils/brandProducts";
import { downloadBrandProduct, downloadBrandProductCmyk, downloadBrandProductSource, downloadCompleteBrandCatalogue } from "../utils/brandProductExports";
import {
  BRAND_PRODUCT_SIZE_PRESETS,
  BRAND_PRODUCT_SIZE_UNITS,
  convertBrandProductDimensions,
  getBrandProductSize,
  isBrandProductSizePreset,
  isBrandProductSizeUnit,
  isValidBrandProductSizeDimension,
  isValidCustomBrandProductSize,
  resizeBrandProductDimensions,
} from "../utils/brandProductSizing";
import BrandProductPreview from "./BrandProductPreview";

interface BrandCollateralStudioProps {
  brand: BrandIdentity;
  onSaveRecord: (record: BrandProductRecord) => Promise<boolean>;
  requestedProduct?: { id: string; requestId: number } | null;
}

export default function BrandCollateralStudio({ brand, onSaveRecord, requestedProduct }: BrandCollateralStudioProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [selectedProductId, setSelectedProductId] = useState(BRAND_PRODUCT_CATALOG[0]?.id || "");
  const [record, setRecord] = useState<BrandProductRecord | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isExportingCatalogue, setIsExportingCatalogue] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const isEditorLocked = isSaving || isUploading;

  const products = useMemo(() => BRAND_PRODUCT_CATALOG.filter(product =>
    getBrandProductRecord(brand, product).archived === showArchived
  ), [brand, showArchived]);
  const product = getBrandProductTemplate(selectedProductId);
  const storedRecord = useMemo(
    () => product ? getBrandProductRecord(brand, product) : null,
    [brand.brandProductRecords, product]
  );
  const hasUnsavedChanges = Boolean(record && storedRecord && JSON.stringify(record) !== JSON.stringify(storedRecord));
  const isCustomSizeInvalid = Boolean(record?.sizePreset === "custom" && (
    !isBrandProductSizeUnit(record.customUnit)
    || typeof record.customWidth !== "number"
    || typeof record.customHeight !== "number"
    || !isValidCustomBrandProductSize(record.customWidth || 0, record.customHeight || 0, record.customUnit || "mm")
  ));

  useEffect(() => {
    if (!products.some(item => item.id === selectedProductId)) {
      setSelectedProductId(products[0]?.id || "");
    }
  }, [products, selectedProductId]);

  useEffect(() => {
    setRecord(storedRecord);
    setStatus("");
    setError("");
  }, [storedRecord]);

  useEffect(() => {
    if (!requestedProduct || !getBrandProductTemplate(requestedProduct.id)) return;
    if (hasUnsavedChanges && !window.confirm("Sản phẩm có thay đổi chưa lưu. Bỏ các thay đổi này?")) return;
    setShowArchived(false);
    setSelectedProductId(requestedProduct.id);
    const scrollTimer = window.setTimeout(() => {
      sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 0);
    return () => window.clearTimeout(scrollTimer);
  }, [requestedProduct]);

  const updateRecord = (changes: Partial<BrandProductRecord>) => {
    setRecord(current => current ? { ...current, ...changes } : current);
    setStatus("");
    setError("");
  };

  const updateSizePreset = (value: string) => {
    if (!product || !record || !isBrandProductSizePreset(value)) return;
    if (value === "custom" && (typeof record.customWidth !== "number" || typeof record.customHeight !== "number" || !record.customUnit)) {
      const currentSize = getBrandProductSize(product, record);
      updateRecord({
        sizePreset: value,
        customWidth: currentSize.widthMm,
        customHeight: currentSize.heightMm,
        customUnit: "mm",
        lockAspectRatio: true,
      });
      return;
    }
    updateRecord({ sizePreset: value });
  };

  const updateCustomDimension = (field: "customWidth" | "customHeight", rawValue: string) => {
    if (!record || !isBrandProductSizeUnit(record.customUnit)) return;
    const value = rawValue === "" ? undefined : Number(rawValue);
    if (value !== undefined && !isValidBrandProductSizeDimension(value, record.customUnit)) {
      setError("Kích thước phải lớn hơn 0 và nằm trong giới hạn của đơn vị đã chọn.");
      return;
    }
    const dimensions = typeof value === "number"
      ? resizeBrandProductDimensions(
        record.customWidth || 0,
        record.customHeight || 0,
        field === "customWidth" ? "width" : "height",
        value,
        record.lockAspectRatio !== false
      )
      : { width: record.customWidth, height: record.customHeight };
    const nextRecord = {
      ...record,
      customWidth: field === "customWidth" ? value : dimensions.width,
      customHeight: field === "customHeight" ? value : dimensions.height,
    };
    if (typeof nextRecord.customWidth === "number" && typeof nextRecord.customHeight === "number"
      && !isValidCustomBrandProductSize(nextRecord.customWidth, nextRecord.customHeight, record.customUnit)) {
      setError("Ảnh tùy chỉnh không được vượt quá 12 megapixel.");
      return;
    }
    updateRecord({
      customWidth: nextRecord.customWidth,
      customHeight: nextRecord.customHeight,
    });
  };

  const updateCustomUnit = (unit: string) => {
    if (!record || !isBrandProductSizeUnit(unit)) return;
    const currentUnit = isBrandProductSizeUnit(record.customUnit) ? record.customUnit : "mm";
    const dimensions = typeof record.customWidth === "number" && typeof record.customHeight === "number"
      ? convertBrandProductDimensions(record.customWidth, record.customHeight, currentUnit, unit)
      : { width: product?.widthMm || 1, height: product?.heightMm || 1 };
    if (!isValidCustomBrandProductSize(dimensions.width, dimensions.height, unit)) {
      setError("Kích thước quy đổi vượt giới hạn an toàn. Hãy nhập kích thước nhỏ hơn.");
      return;
    }
    updateRecord({ customUnit: unit, customWidth: dimensions.width, customHeight: dimensions.height });
  };

  const selectProduct = (nextId: string) => {
    if (hasUnsavedChanges && !window.confirm("Sản phẩm có thay đổi chưa lưu. Bỏ các thay đổi này?")) return;
    setSelectedProductId(nextId);
  };

  const toggleArchiveView = () => {
    if (hasUnsavedChanges && !window.confirm("Sản phẩm có thay đổi chưa lưu. Bỏ các thay đổi này?")) return;
    setShowArchived(current => !current);
  };

  const persistRecord = async (nextRecord: BrandProductRecord) => {
    if (nextRecord.sizePreset === "custom" && (
      !isBrandProductSizeUnit(nextRecord.customUnit)
      || typeof nextRecord.customWidth !== "number"
      || typeof nextRecord.customHeight !== "number"
      || !isValidCustomBrandProductSize(nextRecord.customWidth || 0, nextRecord.customHeight || 0, nextRecord.customUnit || "mm")
    )) {
      setError("Hãy nhập chiều rộng và chiều cao hợp lệ trước khi lưu.");
      return false;
    }
    setIsSaving(true);
    setStatus("");
    setError("");
    try {
      if (!await onSaveRecord(nextRecord)) {
        setError("Không thể lưu sản phẩm. Vui lòng kiểm tra thông báo lưu bộ nhận diện và thử lại.");
        return false;
      }
      setStatus("Đã lưu riêng sản phẩm này.");
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể lưu sản phẩm.");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const uploadProductFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";
    if (!file || !record) return;
    const extension = file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
    if (![".png", ".jpg", ".jpeg", ".gif", ".webp", ".pdf", ".doc", ".docx", ".xls", ".xlsx"].includes(extension)) {
      setError("Định dạng hỗ trợ: PNG, JPG, GIF, WEBP, PDF, DOC/DOCX và XLS/XLSX.");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError("Mỗi tệp sản phẩm tối đa 20 MB.");
      return;
    }

    setIsUploading(true);
    setStatus("");
    setError("");
    try {
      const formData = new FormData();
      formData.append("file", file);
      const response = await fetchApi("/api/upload", { method: "POST", body: formData });
      const result = await response.json();
      const assetUrl = result.fileUrl || result.imageUrl;
      if (!response.ok || typeof assetUrl !== "string" || !assetUrl) {
        throw new Error(result.error || `Không thể tải "${file.name}" lên.`);
      }
      const nextRecord = { ...record, assetUrl, assetName: file.name, assetMimeType: file.type || "application/octet-stream" };
      setRecord(nextRecord);
      await persistRecord(nextRecord);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tải tệp sản phẩm lên.");
    } finally {
      setIsUploading(false);
    }
  };

  const downloadProduct = async (fileType: "pdf" | "png") => {
    if (!product || !record) return;
    if (isCustomSizeInvalid) {
      setError("Hãy nhập chiều rộng và chiều cao hợp lệ trước khi xuất tệp.");
      return;
    }
    setIsDownloading(true);
    setStatus("");
    setError("");
    try {
      await downloadBrandProduct(fileType, product, record, brand);
      setStatus(`Đã tạo tệp ${fileType.toUpperCase()} RGB.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tạo tệp sản phẩm.");
    } finally {
      setIsDownloading(false);
    }
  };

  const downloadCmykProduct = async () => {
    if (!product || !record) return;
    if (isCustomSizeInvalid) {
      setError("Hãy nhập chiều rộng và chiều cao hợp lệ trước khi xuất tệp.");
      return;
    }
    setIsDownloading(true);
    setStatus("");
    setError("");
    try {
      await downloadBrandProductCmyk(product, record, brand);
      setStatus("Đã tạo PDF CMYK tổng quát. Hãy hiệu chỉnh theo ICC/Pantone của nhà in.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tạo PDF CMYK.");
    } finally {
      setIsDownloading(false);
    }
  };

  const downloadSource = async () => {
    if (!record?.assetUrl) return;
    setIsDownloading(true);
    setStatus("");
    setError("");
    try {
      await downloadBrandProductSource(record);
      setStatus("Đã tải tệp gốc của sản phẩm.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể tải tệp gốc.");
    } finally {
      setIsDownloading(false);
    }
  };

  const toggleArchived = async () => {
    if (!product || !record) return;
    if (!record.archived && !window.confirm(`Lưu trữ riêng sản phẩm “${product.name}”? Bạn có thể khôi phục sản phẩm sau.`)) return;
    await persistRecord({ ...record, archived: !record.archived });
  };

  const downloadCatalogue = async () => {
    setIsExportingCatalogue(true);
    setStatus("");
    setError("");
    try {
      if (record && isCustomSizeInvalid) {
        throw new Error("Hãy nhập chiều rộng và chiều cao hợp lệ trước khi xuất catalog.");
      }
      let catalogueBrand = brand;
      if (record && hasUnsavedChanges) {
        if (!await persistRecord(record)) throw new Error("Hãy lưu sản phẩm hiện tại trước khi xuất catalog.");
        catalogueBrand = {
          ...brand,
          brandProductRecords: [
            ...brand.brandProductRecords.filter(productRecord => productRecord.id !== record.id),
            record
          ]
        };
      }
      await downloadCompleteBrandCatalogue(catalogueBrand);
      setStatus("Đã xuất catalog PDF gồm tất cả sản phẩm đang hoạt động.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Không thể xuất catalog.");
    } finally {
      setIsExportingCatalogue(false);
    }
  };

  const productGroups = Array.from(new Set(products.map(item => item.categoryId)))
    .map(categoryId => ({
      categoryId,
      categoryName: brand.assetCategories.find(category => category.id === categoryId)?.name
        || BRAND_PRODUCT_CATEGORY_NAMES[categoryId]
        || categoryId,
      products: products.filter(item => item.categoryId === categoryId)
    }));

  return (
    <section ref={sectionRef} className="space-y-4 border-t border-slate-200 pt-5" aria-labelledby="brand-products-title">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h5 id="brand-products-title" className="text-base font-bold text-slate-900">Bộ sản phẩm nhận diện thương hiệu</h5>
          <p className="mt-1 text-xs leading-5 text-slate-600">
            Mỗi mẫu có nội dung và tệp riêng; có thể chỉnh sửa, lưu, thay tệp, tải bản thiết kế hoặc lưu trữ.
          </p>
        </div>
        <button type="button" onClick={() => void downloadCatalogue()} disabled={isExportingCatalogue || isSaving || isUploading} className="inline-flex items-center gap-2 rounded-md bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:cursor-not-allowed disabled:opacity-50">
          <Download size={14} /> {isExportingCatalogue ? "Đang tạo catalog..." : "Xuất catalog PDF"}
        </button>
      </header>

      <div className="flex flex-wrap items-end gap-3 rounded-md bg-slate-50 p-3">
        <label className="w-full min-w-0 text-xs font-semibold text-slate-700 sm:w-auto sm:min-w-52 sm:flex-1">
          Sản phẩm độc lập
          <select value={selectedProductId} onChange={event => selectProduct(event.target.value)} disabled={isEditorLocked} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:cursor-not-allowed disabled:bg-slate-100">
            {productGroups.map(({ categoryId, categoryName, products: categoryProducts }) => (
              <optgroup key={categoryId} label={categoryName}>
                {categoryProducts.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <button type="button" onClick={toggleArchiveView} disabled={isEditorLocked} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50">
          <Archive size={14} /> {showArchived ? "Xem sản phẩm đang dùng" : "Kho lưu trữ"}
        </button>
      </div>

      {!product || !record || !products.some(item => item.id === product.id) ? (
        <p className="rounded-md border border-dashed border-slate-300 p-5 text-center text-sm text-slate-600">
          {showArchived ? "Chưa có sản phẩm được lưu trữ." : "Không có sản phẩm trong danh mục."}
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h6 className="text-sm font-bold text-slate-800">{product.name}</h6>
              <p className="mt-0.5 text-xs text-slate-500">{getBrandProductSize(product, record).dimensions} · {product.fileType === "both" ? "PDF + PNG" : product.fileType.toUpperCase()}</p>
            </div>
            <button type="button" onClick={() => void toggleArchived()} disabled={isEditorLocked} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
              {record.archived ? <RotateCcw size={14} /> : <Archive size={14} />}
              {record.archived ? "Khôi phục sản phẩm" : "Lưu trữ sản phẩm"}
            </button>
          </div>

          <fieldset className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
            <legend className="px-1 text-xs font-bold text-slate-800">Kích thước ấn phẩm</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">Khổ giấy / kích thước
                <select
                  value={record.sizePreset || "template"}
                  onChange={event => updateSizePreset(event.target.value)}
                  disabled={isEditorLocked}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                >
                  <option value="template">Theo kích thước mẫu ({product.dimensions})</option>
                  {BRAND_PRODUCT_SIZE_PRESETS.map(preset => <option key={preset} value={preset}>{preset} — ISO 216</option>)}
                  <option value="custom">Tùy chỉnh</option>
                </select>
              </label>
              {record.sizePreset && record.sizePreset !== "template" && record.sizePreset !== "custom" && (
                <label className="text-xs font-semibold text-slate-700">Hướng giấy
                  <select
                    value={record.sizeOrientation || (product.widthMm >= product.heightMm ? "landscape" : "portrait")}
                    onChange={event => updateRecord({ sizeOrientation: event.target.value as "portrait" | "landscape" })}
                    disabled={isEditorLocked}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    <option value="portrait">Dọc</option>
                    <option value="landscape">Ngang</option>
                  </select>
                </label>
              )}
            </div>
            {record.sizePreset === "custom" && (
              <div className="grid gap-3 sm:grid-cols-[1fr_1fr_minmax(8rem,0.8fr)]">
                <label className="text-xs font-semibold text-slate-700">Chiều rộng
                  <input
                    type="number"
                    min={record.customUnit === "px" ? 1 : 0.0001}
                    max={record.customUnit === "px" ? 6000 : record.customUnit === "mm" ? 10000 : record.customUnit === "cm" ? 1000 : 10}
                    step="any"
                    required
                    value={record.customWidth ?? ""}
                    onChange={event => updateCustomDimension("customWidth", event.target.value)}
                    disabled={isEditorLocked}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">Chiều cao
                  <input
                    type="number"
                    min={record.customUnit === "px" ? 1 : 0.0001}
                    max={record.customUnit === "px" ? 6000 : record.customUnit === "mm" ? 10000 : record.customUnit === "cm" ? 1000 : 10}
                    step="any"
                    required
                    value={record.customHeight ?? ""}
                    onChange={event => updateCustomDimension("customHeight", event.target.value)}
                    disabled={isEditorLocked}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">Đơn vị
                  <select
                    value={record.customUnit || "mm"}
                    onChange={event => updateCustomUnit(event.target.value)}
                    disabled={isEditorLocked}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-100"
                  >
                    {BRAND_PRODUCT_SIZE_UNITS.map(unit => <option key={unit} value={unit}>{unit}</option>)}
                  </select>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 sm:col-span-3">
                  <input
                    type="checkbox"
                    checked={record.lockAspectRatio !== false}
                    onChange={event => updateRecord({ lockAspectRatio: event.target.checked })}
                    disabled={isEditorLocked}
                    className="h-4 w-4 rounded border-slate-300 accent-[var(--color-primary)]"
                  />
                  Giữ tỷ lệ chiều rộng / chiều cao
                </label>
                <p className="text-xs leading-5 text-slate-600 sm:col-span-3">
                  {record.customUnit === "px"
                    ? "Khi xuất PDF, px được quy đổi theo 96 DPI; ảnh xuất giới hạn tối đa 12 megapixel."
                    : "Bố cục, logo và chữ sẽ co giãn theo kích thước mới; kích thước được áp dụng cho preview, PNG, PDF và CMYK."}
                </p>
              </div>
            )}
            {isCustomSizeInvalid && <p role="alert" className="text-xs font-semibold text-rose-700">Nhập đủ chiều rộng và chiều cao hợp lệ trong giới hạn hiển thị.</p>}
            {(record.sizePreset || "template") !== "template" && (
              <button
                type="button"
                onClick={() => updateRecord({ sizePreset: "template", sizeOrientation: undefined, customWidth: undefined, customHeight: undefined, customUnit: undefined, lockAspectRatio: undefined })}
                disabled={isEditorLocked}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <RotateCcw size={14} /> Khôi phục kích thước mẫu
              </button>
            )}
          </fieldset>

          <div className="space-y-3">
            {hasUnsavedChanges && <p role="status" className="text-xs font-semibold text-amber-800">Sản phẩm có thay đổi chưa lưu.</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">Tiêu đề hiển thị
                <input value={record.title} maxLength={180} disabled={isEditorLocked} onChange={event => updateRecord({ title: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
              <label className="text-xs font-semibold text-slate-700">Slogan / dòng phụ
                <input value={record.subtitle} maxLength={240} disabled={isEditorLocked} onChange={event => updateRecord({ subtitle: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-700">Nội dung ấn phẩm
              <textarea value={record.content} maxLength={10000} rows={5} disabled={isEditorLocked} onChange={event => updateRecord({ content: event.target.value })} placeholder="Nhập thông điệp, nội dung biểu mẫu, mô tả hoặc lời mời cần xuất hiện trên sản phẩm." className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-xs font-semibold text-slate-700">Tên người liên hệ
                <input value={record.contactName} maxLength={160} disabled={isEditorLocked} onChange={event => updateRecord({ contactName: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
              <label className="text-xs font-semibold text-slate-700">Chức danh / vai trò
                <input value={record.contactTitle} maxLength={120} disabled={isEditorLocked} onChange={event => updateRecord({ contactTitle: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
              <label className="text-xs font-semibold text-slate-700">Điện thoại
                <input value={record.phone} maxLength={60} disabled={isEditorLocked} onChange={event => updateRecord({ phone: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
              <label className="text-xs font-semibold text-slate-700">Email
                <input type="email" value={record.email} maxLength={200} disabled={isEditorLocked} onChange={event => updateRecord({ email: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
              <label className="text-xs font-semibold text-slate-700">Website
                <input value={record.website} maxLength={240} disabled={isEditorLocked} onChange={event => updateRecord({ website: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
              <label className="text-xs font-semibold text-slate-700">Địa chỉ
                <input value={record.address} maxLength={320} disabled={isEditorLocked} onChange={event => updateRecord({ address: event.target.value })} className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:bg-slate-100" />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-y border-slate-200 py-3">
            <input ref={fileInputRef} type="file" accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.doc,.docx,.xls,.xlsx" aria-label="Tải tệp sản phẩm" tabIndex={-1} onChange={event => void uploadProductFile(event)} className="sr-only" />
            <button type="button" onClick={() => fileInputRef.current?.click()} disabled={isUploading || isSaving} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
              <Upload size={14} /> {isUploading ? "Đang tải..." : record.assetUrl ? "Thay tệp sản phẩm" : "Tải tệp sản phẩm"}
            </button>
            {record.assetUrl && (
              <>
                <button type="button" onClick={() => void downloadSource()} disabled={isDownloading} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                  <Download size={14} /> Tải tệp gốc
                </button>
                <button type="button" onClick={() => updateRecord({ assetUrl: "", assetName: "", assetMimeType: "" })} disabled={isEditorLocked} className="rounded-md border border-rose-200 bg-white px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50">
                  Gỡ tệp đã tải lên
                </button>
              </>
            )}
            {record.assetName && <span className="max-w-full truncate text-xs text-slate-600">{record.assetName}{isBrandProductImage(record) ? " · dùng trong bản xem trước" : " · tệp đính kèm"}</span>}
          </div>

          <BrandProductPreview brand={brand} product={product} record={record} />

          <footer className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => void persistRecord(record)} disabled={isSaving || isUploading} className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-primary)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--color-primary-light)] disabled:opacity-50">
              <Save size={14} /> {isSaving ? "Đang lưu..." : "Lưu sản phẩm"}
            </button>
            {(product.fileType === "both" || product.fileType === "pdf") && (
              <button type="button" onClick={() => void downloadProduct("pdf")} disabled={isDownloading} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                <FileText size={14} /> Tải PDF RGB
              </button>
            )}
            <button type="button" onClick={() => void downloadCmykProduct()} disabled={isDownloading} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
              <FileText size={14} /> {isDownloading ? "Đang xuất PDF..." : "Tải PDF CMYK"}
            </button>
            {(product.fileType === "both" || product.fileType === "png") && (
              <button type="button" onClick={() => void downloadProduct("png")} disabled={isDownloading} className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">
                <FileImage size={14} /> Tải PNG RGB
              </button>
            )}
            {status && <span role="status" className="text-xs font-semibold text-emerald-700">{status}</span>}
            {error && <span role="alert" className="text-xs font-semibold text-rose-700">{error}</span>}
          </footer>
          <p className="text-[11px] leading-4 text-slate-500">PDF RGB dùng để xem và kiểm tra. PDF CMYK là chuyển đổi tổng quát từ RGB; cần hiệu chỉnh theo ICC/Pantone của nhà in. Tệp đã thay được giữ trên máy chủ nếu cần khôi phục.</p>
        </>
      )}
    </section>
  );
}
