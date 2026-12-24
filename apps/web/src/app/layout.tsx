import type { Metadata } from "next";
import { PLATFORM_NAME } from "@pmc-ocs/shared";
import "./globals.css";

const DESCRIPTION =
  "Web-based management platform foundation for a Roblox military roleplay Officer Candidate School (OCS).";

export const metadata: Metadata = {
  title: PLATFORM_NAME,
  description: DESCRIPTION,
  openGraph: {
    title: PLATFORM_NAME,
    description: DESCRIPTION,
    type: "website"
  }
};

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
