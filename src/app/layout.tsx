import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import type { Metadata, Viewport } from "next";
import { PlatformProvider } from "@/components/PlatformProvider";
import { SwRegistrar } from "@/components/SwRegistrar";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ToastProvider } from "@/components/ToastProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "CSDesk — UI Computer Science (2K31)",
  description:
    "Real-time virtual & campus schedule, tasks, announcements, and anonymous OpenDesk for University of Ibadan Computer Science (Class of 2K31).",
  manifest: "/manifest.json",
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "CSDesk",
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#060911" },
  ],
  width: "device-width",
  initialScale: 1,
};

const themeInitScript = `
(function(){
  try {
    var saved = localStorage.getItem('csdesk_theme_v1');
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', dark);
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-[#f7f8fa] text-slate-900 antialiased transition-colors duration-300 dark:bg-[#070a12] dark:text-slate-100">
        <SwRegistrar />
        <ThemeProvider>
          <PlatformProvider>
            <ToastProvider>{children}</ToastProvider>
          </PlatformProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
