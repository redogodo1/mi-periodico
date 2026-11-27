import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "El Diario Personal",
    short_name: "Mi Periódico",
    description: "Tu periódico digital personalizado con fuentes contrastadas.",
    start_url: "/",
    display: "standalone",
    background_color: "#f3ead8",
    theme_color: "#241d15",
  };
}
