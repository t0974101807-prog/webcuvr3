import { useEffect, useState } from "react";
import { DEFAULT_BRAND_IDENTITY, normalizeBrandIdentity, type BrandIdentity } from "../utils/brandIdentity";
import { fetchApi } from "../utils/api";

export function useBrandIdentity() {
  const [brandIdentity, setBrandIdentity] = useState<BrandIdentity>(DEFAULT_BRAND_IDENTITY);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const loadBrandIdentity = async () => {
      setIsLoading(true);
      setLoadError("");
      try {
        const response = await fetchApi("/api/system/brand-identity");
        const result = await response.json();
        if (!response.ok || !result?.success) {
          throw new Error(result?.error || "Không thể tải bộ nhận diện thương hiệu.");
        }
        if (!result.data || typeof result.data !== "object") {
          throw new Error("Dữ liệu bộ nhận diện thương hiệu không hợp lệ.");
        }
        if (active) setBrandIdentity(normalizeBrandIdentity(result.data));
      } catch (error) {
        if (active) {
          setLoadError(error instanceof Error ? error.message : "Không thể tải bộ nhận diện thương hiệu.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    const handleBrandIdentityUpdate = () => setReloadKey(current => current + 1);
    void loadBrandIdentity();
    window.addEventListener("brand-identity-updated", handleBrandIdentityUpdate);
    return () => {
      active = false;
      window.removeEventListener("brand-identity-updated", handleBrandIdentityUpdate);
    };
  }, [reloadKey]);

  return {
    brandIdentity,
    setBrandIdentity,
    isLoading,
    loadError,
    retryLoad: () => setReloadKey(current => current + 1)
  };
}