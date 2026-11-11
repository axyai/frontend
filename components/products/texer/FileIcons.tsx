/* File and folder glyphs from the Material Icon Theme (MIT), served by app/material-icons/[kind]/route.ts, which resolves the theme's own mapping. `data-type` carries a coarse category for styling and tests. */

export type FileKind =
  "tex" | "bib" | "sty" | "pdf" | "image" | "folder" | "folder-open" | "file";

export function fileKind(name: string, folder = false, open = false): FileKind {
  if (folder) return open ? "folder-open" : "folder";
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  if (["tex", "latex", "ltx"].includes(extension)) return "tex";
  if (["bib", "bst"].includes(extension)) return "bib";
  if (["sty", "cls"].includes(extension)) return "sty";
  if (extension === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "gif", "svg", "webp"].includes(extension))
    return "image";
  return "file";
}

export function fileIconSrc(name: string, folder = false, open = false) {
  const query = new URLSearchParams({ name });
  if (folder && open) query.set("open", "1");
  return `/material-icons/${folder ? "folder" : "file"}?${query.toString()}`;
}

export function FileIcon({
  name,
  folder = false,
  open = false,
  className,
}: {
  name: string;
  folder?: boolean;
  open?: boolean;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- the theme's SVGs are served as-is; there is nothing for the image optimizer to do.
    <img
      src={fileIconSrc(name, folder, open)}
      alt=""
      aria-hidden="true"
      draggable={false}
      data-part="file-icon"
      data-type={fileKind(name, folder, open)}
      className={className ?? "size-4 shrink-0 object-contain select-none"}
    />
  );
}
