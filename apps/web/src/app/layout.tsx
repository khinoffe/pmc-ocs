import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PMC | Officer Candidate School",
  description: "Officer Candidate School management portal for a Roblox roleplay community.",
  icons: { icon: "/favicon.ico", apple: "/images/pmc-ocs-crest-transparent.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
