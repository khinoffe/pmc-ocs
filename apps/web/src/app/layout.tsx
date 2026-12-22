import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Officer Candidate School | PMC",
  description: "Officer Candidate School management portal for a Roblox roleplay community.",
  icons: { icon: "/images/pmc-ocs-official-ocs-crest.webp" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
