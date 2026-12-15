import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { WeglotProvider } from "@weglot/translate-react/react/next";
import { SuperlogBrowser } from "@/components/superlog-browser";
import "./globals.css";

export const metadata: Metadata = {
  title: "Emanotes · Discipline OS",
  description:
    "Local-first discipline, task, time-blocking and knowledge management system.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#050507",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="h-dvh overflow-hidden bg-bg font-sans text-fg antialiased">
        <SuperlogBrowser />
        <Suspense>
          <WeglotProvider>{children}</WeglotProvider>
        </Suspense>
      </body>
    </html>
  );
}
