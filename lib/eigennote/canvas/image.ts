import { A4_PAGE, type Box, type PageBox } from "@/lib/eigennote/canvas/strokes";

/* The Images tool as the frontend places it (hooks/canvas/useImageTool.ts): a press opens the file chooser, and the chosen image lands at the press, selected, shrunk to at most half the page's width if it is wider. The product uploads the file and draws the returned address; here nothing leaves the browser. The file becomes an object URL held for the session (the way lib/thry/qed/PostAttachments.ts holds a pasted image), so an image can be undone, redone, and shown on the shared page, and is gone on reload. The product has no drop, paste, or resize for images, so neither is here. */

type XY = { x: number; y: number };

export type ImageObject = {
  id: string;
  kind: "image";
  /* The top left corner, in page units. */
  x: number;
  y: number;
  width: number;
  height: number;
  /* An object URL from addBoardImage. */
  src: string;
  name: string;
  flipX: boolean;
  flipY: boolean;
  /* Degrees clockwise about the center of the picture; absent when it is not turned. */
  rotation?: number;
  locked: boolean;
  group?: string;
  label?: string;
};

let imageCounter = 0;
export const newImageId = () => {
  imageCounter += 1;
  return `image-${imageCounter}`;
};

export const IMAGE_LIMIT = 10 * 1024 * 1024;
export const IMAGE_SESSION_LIMIT = 50 * 1024 * 1024;
const IMAGE_COUNT_LIMIT = 100;

/* Bytes and count of what this session holds; object URLs are never revoked, because an undo may bring the image back. */
let heldBytes = 0;
let heldCount = 0;

export type BoardImageFile = { src: string; name: string; width: number; height: number };

/* The file as something the page can draw: checked, given an object URL, and measured. Rejects with a sentence for the reader. */
export async function addBoardImage(file: File): Promise<BoardImageFile> {
  if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
  if (!file.size || file.size > IMAGE_LIMIT) throw new Error("Each image must be nonempty and no larger than 10 MB.");
  if (heldBytes + file.size > IMAGE_SESSION_LIMIT || heldCount >= IMAGE_COUNT_LIMIT) throw new Error("This session has reached its image limit (50 MB or 100 images). Images are local to this session.");
  const src = URL.createObjectURL(file);
  try {
    const size = await measure(src);
    heldBytes += file.size;
    heldCount += 1;
    return { src, name: file.name.replace(/[\r\n]/g, " ").trim().slice(0, 120) || "image", ...size };
  } catch {
    URL.revokeObjectURL(src);
    throw new Error("This file could not be read as an image.");
  }
}

/* A vector image without an intrinsic size reports zero; give it a size to be drawn at. */
function measure(src: string) {
  return new Promise<{ width: number; height: number }>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve({ width: element.naturalWidth || 300, height: element.naturalHeight || 200 });
    element.onerror = () => reject(new Error("unreadable"));
    element.src = src;
  });
}

/* At its own size, unless that is wider than half the page (the page's own box, A4 portrait by default). */
export function createImage(file: BoardImageFile, at: XY, page: PageBox = A4_PAGE): ImageObject {
  const scale = file.width > page.width * 0.5 ? (page.width * 0.5) / file.width : 1;
  return {
    id: newImageId(),
    kind: "image",
    x: at.x,
    y: at.y,
    width: file.width * scale,
    height: file.height * scale,
    src: file.src,
    name: file.name,
    flipX: false,
    flipY: false,
    locked: false,
  };
}

export const imageBounds = (image: ImageObject): Box => ({ minX: image.x, minY: image.y, maxX: image.x + image.width, maxY: image.y + image.height });

export const translateImage = (image: ImageObject, dx: number, dy: number): ImageObject => ({ ...image, x: image.x + dx, y: image.y + dy });

/* Mirroring across a line through `center`: the box moves to its mirrored place and the picture flips inside it. */
export function flipImage(image: ImageObject, axis: "horizontal" | "vertical", center: XY): ImageObject {
  if (axis === "horizontal") return { ...image, x: 2 * center.x - image.x - image.width, flipX: !image.flipX };
  return { ...image, y: 2 * center.y - image.y - image.height, flipY: !image.flipY };
}

export const imageName = (image: ImageObject) => (image.name.length > 40 ? `${image.name.slice(0, 40)}...` : image.name);
