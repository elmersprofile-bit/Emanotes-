import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { WeglotProvider } from "@weglot/translate-react/react/next";
import { SuperlogBrowser } from "@/components/superlog-browser";
import "./globals.css";

export const metadata: Metadata = {
  title: "Emanotes · Discipline OS",
  description:
    "Private, local-first workspace for tasks, time blocks, habits and notes. Your work is saved on your device.",
  applicationName: "Emanotes",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Emanotes",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a0c",
};

// Weglot only has translations when the build runs with an API key. Without it,
// the provider would request a missing /translations/<locale>.json file.
const weglotEnabled = Boolean(process.env.WEGLOT_API_KEY);

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="h-dvh overflow-hidden bg-bg font-sans text-fg antialiased">
        <SuperlogBrowser />
        {weglotEnabled ? (
          <Suspense>
            <WeglotProvider>{children}</WeglotProvider>
          </Suspense>
        ) : (
          children
        )}
      </body>
    </html>
  );
}
