"use client";

/* Images sent with a question (the backend's ai/chat-images.ts): each as base64 in the request, at most four. A PNG, JPEG, WebP, or GIF that is already small is sent as it is; anything larger, or of another type, is drawn again at most 1,600 pixels on its long side as a JPEG, so a phone photo of handwritten work arrives in well under the server's limit and the model reads it as well as it would the original. */
import type { ChatAttachment } from "@razzui/ui/chat/Attachments";

const SENT_AS_IS = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const SMALL = 1_400_000;
const LONG_SIDE = 1_600;
export const MAX_SENT_IMAGES = 4;

export const isImage = (item: { type: string }) => item.type.startsWith("image/");

const base64Of = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
};

async function scaled(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, LONG_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser cannot prepare the image.");
  // A white ground, so a transparent drawing reads as ink on paper once it is a JPEG.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("The image could not be prepared."))), "image/jpeg", 0.85));
}

/* The images of a message as the request carries them, in order; anything that is not an image is left out. */
export async function encodeImages(items: readonly ChatAttachment[]): Promise<{ media_type: string; data: string }[]> {
  const out: { media_type: string; data: string }[] = [];
  for (const item of items.filter(isImage).slice(0, MAX_SENT_IMAGES)) {
    const file: Blob | null = item.file ?? (item.url ? await (await fetch(item.url)).blob() : null);
    if (!file) continue;
    if (SENT_AS_IS.has(file.type) && file.size <= SMALL) out.push({ media_type: file.type, data: await base64Of(file) });
    else out.push({ media_type: "image/jpeg", data: await base64Of(await scaled(file)) });
  }
  return out;
}

/* A drawing made on the page (a learning question's SignaturePad) as an attachment of the learner's next message. */
export async function drawingAttachment(dataUrl: string): Promise<ChatAttachment> {
  const blob = await (await fetch(dataUrl)).blob();
  const file = new File([blob], "drawing.png", { type: blob.type || "image/png" });
  return { id: `drawing-${Date.now()}`, name: "Your drawing", size: file.size, type: file.type, url: URL.createObjectURL(file), file };
}

/* An SVG (a drawing's strokes, from SignaturePad's signatureToSvg) as a PNG data URL on white, `width` pixels wide. */
export async function svgToPng(svg: string, width = 1200): Promise<string> {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The drawing could not be prepared."));
      image.src = url;
    });
    const height = Math.max(1, Math.round((width * (image.naturalHeight || 1)) / (image.naturalWidth || 1)));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot prepare the drawing.");
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL("image/png");
  } finally {
    URL.revokeObjectURL(url);
  }
}
