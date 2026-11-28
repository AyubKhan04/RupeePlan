import type { MetadataRoute } from "next";

// Lets people add RupeeRoute to their phone's home screen (Android and iPhone) like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RupeeRoute",
    short_name: "RupeeRoute",
    description: "Clear investment plans and trip budgets in plain words. No sign-up.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f6f4ef",
    theme_color: "#0b5d52",
    lang: "en",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
