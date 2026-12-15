import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SnapFit, jonli virtual kiyinish",
  description:
    "SnapFit: onlayn doʻkon va doʻkon ekrani uchun jonli SI kiyinish",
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
