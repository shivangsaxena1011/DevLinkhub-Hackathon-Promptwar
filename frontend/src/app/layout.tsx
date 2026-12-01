import type { Metadata } from "next";
import { Plus_Jakarta_Sans, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "CIVIC PULSE — Government Service Failure Intelligence",
  description:
    "Don't just resolve complaints. Eliminate the reasons they happen. Preventive service-failure intelligence platform for Madhya Pradesh (Synthetic Demonstration).",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${jakarta.variable} ${jetbrains.variable}`}>
      <body className="bg-[#070D19] font-sans text-slate-100 antialiased selection:bg-tealpulse-500/30">
        {children}
      </body>
    </html>
  );
}
