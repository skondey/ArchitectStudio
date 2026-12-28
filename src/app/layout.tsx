// The frame around every page: font, colour mode and skip link.
import type { Metadata } from "next";
import { Archivo } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const font = Archivo({ subsets: ["latin"], variable: "--font", display: "swap" });
export const metadata: Metadata = { title: { default: "ArchitectStudio", template: "%s | ArchitectStudio" }, description: "Describe your building. Shape your vision.", robots: { index: false } };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang="en" className={font.variable} data-theme={theme === "dark" || theme === "light" ? theme : undefined} suppressHydrationWarning>
      <body><a className="skip" href="#main">Skip to content</a>{children}</body>
    </html>
  );
}
