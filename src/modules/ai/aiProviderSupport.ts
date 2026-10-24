interface AiProviderCandidate {
  provider_type: string;
}

export function hasBinaryAiAttachments(files: unknown): boolean {
  return Array.isArray(files) && files.some(file =>
    file !== null &&
    typeof file === "object" &&
    ("data" in file || "mimeType" in file)
  );
}

export function hasMalformedBinaryAiAttachments(files: unknown): boolean {
  return Array.isArray(files) && files.some(file => {
    if (file === null || typeof file !== "object") return true;
    return !(
      typeof (file as { mimeType?: unknown }).mimeType === "string" &&
      Boolean((file as { mimeType: string }).mimeType.trim()) &&
      typeof (file as { data?: unknown }).data === "string" &&
      Boolean((file as { data: string }).data.trim())
    );
  });
}

export function getProvidersSupportingBinaryAttachments<T extends AiProviderCandidate>(
  providers: T[],
  files: unknown,
): T[] {
  if (!hasBinaryAiAttachments(files)) return providers;
  return providers.filter(provider => provider.provider_type === "gemini");
}
