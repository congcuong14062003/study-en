import type { Metadata, Viewport } from "next";
import "@fontsource/plus-jakarta-sans/vietnamese-400.css";
import "@fontsource/plus-jakarta-sans/vietnamese-500.css";
import "@fontsource/plus-jakarta-sans/vietnamese-600.css";
import "@fontsource/plus-jakarta-sans/vietnamese-700.css";
import "@fontsource/plus-jakarta-sans/vietnamese-800.css";
import "@fontsource/plus-jakarta-sans/latin-400.css";
import "@fontsource/plus-jakarta-sans/latin-500.css";
import "@fontsource/plus-jakarta-sans/latin-600.css";
import "@fontsource/plus-jakarta-sans/latin-700.css";
import "@fontsource/plus-jakarta-sans/latin-800.css";
import "./globals.css";
import "./learning-journey.css";
import "./journey-world.css";
import "./lesson-room.css";
import "./workspace-garden.css";
import "./mascot-motion.css";
import { Providers } from "@/components/providers";
import { Analytics } from "@vercel/analytics/next";
import { siteDescription, siteName, siteTitle } from "@/lib/site";
export const metadata: Metadata = {
  applicationName: siteName,
  metadataBase: new URL(process.env.NEXTAUTH_URL || "http://localhost:3000"),
  title: {
    default: siteTitle,
    template: `%s | ${siteName}`,
  },
  description: siteDescription,
  openGraph: {
    siteName,
    title: siteTitle,
    description: siteDescription,
    locale: "vi_VN",
    type: "website",
  },
};
export const viewport: Viewport = { themeColor: "#5046e5" };
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <a href="#main-content" className="skip-link">
          Đi đến nội dung
        </a>
        <Providers>{children}</Providers>
        <Analytics />
      </body>
    </html>
  );
}
