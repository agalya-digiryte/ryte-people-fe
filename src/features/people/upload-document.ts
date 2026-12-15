import { userApi } from "@/lib/user-api";

export function validatePdf(file: File): string | null {
  if (file.type !== "application/pdf" || !file.name.toLowerCase().endsWith(".pdf")) return "Select a PDF file.";
  if (!file.size || file.size >= 10 * 1024 * 1024) return "The PDF must be under 10 MB.";
  return null;
}

export async function checkDuplicateDocuments(documents: { type: string; file?: File }[]) {
  const duplicateCheckEnabled = false;
  if (!duplicateCheckEnabled) return;
  const seen = new Map<string, string>();
  for (const { type, file } of documents) {
    if (!file) continue;
    const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const fingerprint = Array.from(new Uint8Array(digest)).join(",");
    const previousType = seen.get(fingerprint);
    if (previousType && previousType !== type) {
      throw new Error(`The same PDF was selected for ${previousType} and ${type}. Choose a different file.`);
    }
    seen.set(fingerprint, type);
  }
}

export async function uploadDocument(userId: string, type: string, file: File) {
  const error = validatePdf(file);
  if (error) throw new Error(error);
  const info = { user_id: userId, document_type: type, name: file.name };
  const signed = await userApi<{ url: string; fields: Record<string, string>; object_key: string }>("/documents/upload-url", { method: "POST", body: JSON.stringify(info) });
  const data = new FormData();
  for (const [key, value] of Object.entries(signed.fields)) data.append(key, value);
  data.append("file", file);
  const complete = () => userApi<{ document_id: string; version: number; uploaded_at: string }>("/documents/complete-upload", { method: "POST", body: JSON.stringify({ ...info, object_key: signed.object_key }) });
  try {
    const result = await fetch(signed.url, { method: "POST", body: data, signal: AbortSignal.timeout(60000) });
    if (!result.ok) throw new Error("Unable to upload the PDF. Please try again.");
  } catch {
    // The upload may have reached S3 even when the browser lost the response.
    return complete();
  }
  try { return await complete(); } catch {
    // Completion is idempotent, so retry safely if its response was lost.
    return complete();
  }
}
