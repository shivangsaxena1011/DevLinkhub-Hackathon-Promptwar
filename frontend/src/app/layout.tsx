import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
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
  title: "CIVIC PULSE — Civic Operations Intelligence",
  description:
    "Preventive service-failure intelligence, root-cause discovery, and intervention verification platform for Madhya Pradesh (Synthetic Demonstration).",
  icons: {
    icon: "/logo-icon.png",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrains.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `
(function() {
  try {
    var saved = localStorage.getItem('civic-pulse-theme');
    var useDark = saved === 'dark';
    document.documentElement.classList.toggle('dark', useDark);
  } catch (e) {}
})();
`,
          }}
        />
      </head>
      <body className="bg-navy-950 font-sans text-[#172033] dark:text-slate-100 antialiased selection:bg-tealpulse-500/20">
        {children}
      </body>
    </html>
  );
}
