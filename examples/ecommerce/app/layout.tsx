import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Virtual Try-On",
  description:
    "Add real-time virtual try-on to your product pages with SnapFit",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="uz">
      <body className="antialiased bg-neutral-50 text-neutral-900" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
