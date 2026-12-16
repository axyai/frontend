import { apiFetch as request, ApiError } from "@/lib/api/http";
import { unreachable } from "@razzui/ui/lib/failure";

/* The backend's uploads (backend/src/modules/storage): the server issues a signed address for one file, the browser PUTs the file straight to the bucket, then records what it uploaded (for a PDF, lib/api/pdfs.ts's recordPdfRow). The server refuses a file over its limit before any address is issued. */

/* The largest file the server stores for anyone, whatever the plan (backend/src/common/plan-limits.ts HARD_LIMITS); each plan's own size is in GET /usage/me, and the server refuses a file over it with 402 plan_limit. */
export const MAX_UPLOAD_BYTES = 209_715_200;
export const MAX_UPLOAD_LABEL = "200 MB";

export type PresignedUpload = { uploadUrl: string; s3Key: string; s3Url: string; quota?: { limit: number; used: number; remaining: number; scope: "chat" | "project"; id: string }[] };

/* `batchSize` is how many files the upload holds, so the plan's files-per-upload limit refuses the whole upload before its first file. */
export const presignUpload = (input: { fileName: string; fileType: string; fileSize: number; chatId?: string; projectId?: string; batchSize?: number }) => request<PresignedUpload>("/storage/presigned-url", { method: "POST", body: input });

/* PUTs the file to its signed address, reporting progress from 0 to 1. Rejects with an ApiError carrying a sentence; aborting the signal stops the upload. */
export function putToBucket(url: string, file: Blob, contentType: string, { onProgress, signal }: { onProgress?: (fraction: number) => void; signal?: AbortSignal } = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(1);
        resolve();
      } else reject(new ApiError(xhr.status, "The file could not be stored. Try again in a moment."));
    };
    xhr.onerror = () => reject(new ApiError(0, unreachable()));
    xhr.onabort = () => reject(new DOMException("The upload was stopped.", "AbortError"));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}
