import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import icons from "material-icon-theme/dist/material-icons.json";

/* Serves the Material Icon Theme glyph for a file or folder name, resolved with the theme's own mapping (exact file names, then the longest matching extension chain, then the default). The mapping stays on the server; clients ask for /material-icons/file?name=main.tex or /material-icons/folder?name=figures&open=1. */

/* The SVGs are read from the installed package at request time; the bundler only sees the static JSON import. */
const packageRoot = join(process.cwd(), "node_modules", "material-icon-theme");
type Manifest = {
  iconDefinitions: Record<string, { iconPath: string }>;
  fileNames: Record<string, string>;
  fileExtensions: Record<string, string>;
  folderNames: Record<string, string>;
  folderNamesExpanded: Record<string, string>;
  file: string;
  folder: string;
  folderExpanded: string;
};
const manifest = icons as unknown as Manifest;

function resolveIcon(kind: string, name: string, open: boolean) {
  const lower = name.toLowerCase();
  if (kind === "folder") {
    const table = open ? manifest.folderNamesExpanded : manifest.folderNames;
    return table[lower] ?? (open ? manifest.folderExpanded : manifest.folder);
  }
  if (manifest.fileNames[lower]) return manifest.fileNames[lower];
  const parts = lower.split(".");
  for (let index = 1; index < parts.length; index += 1) {
    const extension = parts.slice(index).join(".");
    if (manifest.fileExtensions[extension])
      return manifest.fileExtensions[extension];
  }
  return manifest.file;
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ kind: string }> },
) {
  const { kind } = await params;
  const url = new URL(request.url);
  const name = url.searchParams.get("name") ?? "";
  const open = url.searchParams.get("open") === "1";
  const icon = resolveIcon(kind, name, open);
  const definition =
    manifest.iconDefinitions[icon] ?? manifest.iconDefinitions[manifest.file];
  const file = definition.iconPath.replace(/^\.\/\.\.\//, "");
  try {
    const svg = await readFile(join(packageRoot, file));
    return new NextResponse(svg, {
      headers: {
        "Content-Type": "image/svg+xml",
        "Cache-Control": "public, max-age=86400, immutable",
      },
    });
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }
}
