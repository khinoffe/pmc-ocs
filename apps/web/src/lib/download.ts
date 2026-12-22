export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api/v1";

export async function request(path: string, init?: RequestInit) {
  const response = await fetch(`${API}${path}`, { credentials: "include", ...init });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(Array.isArray(body.message) ? body.message.join(" ") : body.message ?? "Request failed.");
  }
  return response;
}

export async function downloadPdf(path: string, fileName: string) {
  const url = URL.createObjectURL(await (await request(path)).blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
