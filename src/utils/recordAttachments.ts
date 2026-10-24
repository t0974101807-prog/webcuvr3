export async function uploadRecordAttachment(
  file: File,
  recordId: string,
  apiClient: { upload: (endpoint: string, formData: FormData) => Promise<any> },
  displayName = file.name,
) {
  const normalizedRecordId = String(recordId || "").trim();
  if (!normalizedRecordId) {
    throw new Error("Hồ sơ chưa có mã để lưu tài liệu.");
  }

  const formData = new FormData();
  formData.append("file", file);
  formData.append("caseId", normalizedRecordId);

  const response = await apiClient.upload("/api/upload", formData);
  if (!response?.success || !response.fileUrl || !response.fileId) {
    throw new Error(response?.error || "Máy chủ không trả đường dẫn tài liệu đã lưu.");
  }

  return {
    name: displayName,
    originalName: file.name,
    url: response.fileUrl,
    fileId: response.fileId,
  };
}