import type { Metadata } from "next";
import "./globals.css";
import AcademyLoadingExperience from "./AcademyLoadingExperience";

export const metadata: Metadata = {
  title: "Officer Candidate School | PMC",
  description: "Officer Candidate School management portal for a Roblox roleplay community.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <AcademyLoadingExperience />
        {children}
      </body>
    </html>
  );
}
