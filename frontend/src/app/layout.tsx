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
  icons: {
    icon: "/logo-icon.png",
  },
};

const themeInitScript = `
(function() {
  try {
    var saved = localStorage.getItem('civic-pulse-theme');
    var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var useDark = saved ? saved === 'dark' : true;
    document.documentElement.classList.toggle('dark', useDark);
  } catch (e) {}
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${jakarta.variable} ${jetbrains.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="bg-navy-950 font-sans text-slate-900 dark:text-slate-100 antialiased selection:bg-tealpulse-500/30">
        {children}
      </body>
    </html>
  );
}
