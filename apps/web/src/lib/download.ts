import { API_BASE_URL, apiBlob, apiFetch, extractErrorMessage } from "./api";

export const API = API_BASE_URL;

export async function request(path: string, init?: RequestInit) {
  const response = await apiFetch(path, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(extractErrorMessage(body, "Request failed."));
  }
  return response;
}

export async function downloadFile(path: string, fileName: string, fallbackError = "Unable to download file.") {
  const url = URL.createObjectURL(await apiBlob(path, { fallbackError }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function downloadPdf(path: string, fileName: string) {
  return downloadFile(path, fileName, "Unable to download PDF.");
}
