import type { Metadata, Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0f131c",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: "출결",
    manifest: `/api/kiosk/${slug}/manifest`,
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "매치케어",
    },
    icons: {
      apple: "/logo.jpg",
    },
    other: {
      // Next's appleWebApp.capable only emits the generic
      // "mobile-web-app-capable" tag; iOS Safari specifically needs
      // this legacy tag to hide the address bar in standalone mode.
      "apple-mobile-web-app-capable": "yes",
    },
  };
}

export default function KioskLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <>
      {/* The app's default <body> background is light (see globals.css).
          In standalone PWA mode, brief viewport-height recalculation
          (e.g. on first paint, or iOS safe-area adjustments) can expose
          a sliver of that light body background at the screen edges.
          Pin it dark for this route so any such gap is invisible. */}
      <style>{`body { background-color: #0f131c; }`}</style>
      {children}
    </>
  );
}
