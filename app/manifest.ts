import type { MetadataRoute } from "next";
import { siteConfig } from "@/config/site";

/* The web app manifest, served at /manifest.webmanifest and linked automatically: Axya installed from the browser opens on a new chat. The icons are the brand files': the mark on the dark ground, and smaller for Android's maskable shape; the colors are that ground. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: siteConfig.name,
    description: siteConfig.description,
    start_url: "/new",
    display: "standalone",
    background_color: "#0b0b0b",
    theme_color: "#0b0b0b",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
