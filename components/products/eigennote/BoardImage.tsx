"use client";

import { memo } from "react";
import type { ImageObject } from "@/lib/eigennote/canvas/image";
import { objectTransform } from "@/lib/eigennote/canvas/objects";

/* An image on a board sheet: the picture stretched to its stored box, mirrored inside it when flipped. It is drawn from an object URL, so it is never fetched and never leaves the browser. */

const numberOf = (value: number) => Math.round(value * 100) / 100;

export const ImageView = memo(function ImageView({
  image,
  name,
  selected,
  dx = 0,
  dy = 0,
  onActivate,
}: {
  image: ImageObject;
  name: string;
  selected: boolean;
  dx?: number;
  dy?: number;
  onActivate: (id: string, extend: boolean) => void;
}) {
  const move = objectTransform(image, dx, dy);
  const cx = image.x + image.width / 2;
  const cy = image.y + image.height / 2;
  const mirror = image.flipX || image.flipY ? `translate(${numberOf(cx)} ${numberOf(cy)}) scale(${image.flipX ? -1 : 1} ${image.flipY ? -1 : 1}) translate(${numberOf(-cx)} ${numberOf(-cy)})` : undefined;
  return (
    <g
      role="button"
      tabIndex={-1}
      aria-label={name}
      aria-pressed={selected}
      data-locked={image.locked || undefined}
      transform={move}
      onClick={(event) => {
        if (event.detail === 0) onActivate(image.id, event.shiftKey);
      }}
    >
      <image href={image.src} x={numberOf(image.x)} y={numberOf(image.y)} width={numberOf(image.width)} height={numberOf(image.height)} preserveAspectRatio="none" transform={mirror} />
    </g>
  );
});
