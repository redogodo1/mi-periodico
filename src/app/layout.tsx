import type { Metadata, Viewport } from "next";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";
import { THEME_INIT_SCRIPT } from "@/lib/theme";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "El Diario Personal — Noticias Contrastadas a Tu Medida",
  description:
    "Periódico digital personalizado con verificación de fuentes, seguimiento de repositorios GitHub y edición diaria automática.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Mi Periódico",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" data-theme="warm" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className={`${inter.variable} ${newsreader.variable} min-h-screen antialiased`}>
        {children}
      </body>
    </html>
  );
}
