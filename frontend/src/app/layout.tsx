import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CIVIC PULSE — Government Service Failure Intelligence",
  description:
    "Don't just resolve complaints. Eliminate the reasons they happen. Preventive service-failure intelligence platform for Madhya Pradesh (Synthetic Demonstration).",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="bg-navy-950 text-slate-100 antialiased selection:bg-tealpulse-500/30">
        {children}
      </body>
    </html>
  );
}
