import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title:{default:"PMC | Officer Candidate School",template:"%s | PMC OCS"}, description:"Officer Candidate School management portal for a Roblox roleplay community.", applicationName:"PMC OCS" };
export default function RootLayout({children}:{children:React.ReactNode}) { return <html lang="en"><body>{children}</body></html>; }
