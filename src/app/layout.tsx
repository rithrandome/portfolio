import type { Metadata } from "next";
// Geist ships its font files inside the npm package, so they're self-hosted:
// no request to Google at build time or when someone visits.
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Footer } from "@/components/footer";
import { LiveDots } from "@/components/live-dots";
import { MotionProvider } from "@/components/motion-provider";
import { Nav } from "@/components/nav";
import { site } from "@/content";
import { themeInitScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: {
    default: site.fullName,
    template: `%s · ${site.fullName}`,
  },
  description: site.description,
  // Link previews. The image itself comes from app/opengraph-image.tsx.
  openGraph: {
    type: "website",
    siteName: site.fullName,
    title: site.fullName,
    description: site.description,
    url: "/",
  },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is a server-side default; the inline script corrects it before
    // first paint, and suppressHydrationWarning tells React that's expected.
    // data-scroll-behavior="smooth" makes Next.js switch smooth scrolling off while it
    // changes pages, so links like /#contact from another page land on the right
    // section; in-page anchor links still scroll smoothly.
    <html
      lang="en"
      data-theme="dark"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${GeistSans.variable} ${GeistMono.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        <MotionProvider>
          {/* the canvas is fixed behind the page, so everything after it is lifted above */}
          <LiveDots />
          <Nav />
          <main className="bg-dots-faint relative z-10 flex-1">{children}</main>
          <Footer />
        </MotionProvider>
      </body>
    </html>
  );
}
