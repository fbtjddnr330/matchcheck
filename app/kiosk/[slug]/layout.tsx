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
    manifest: `/api/kiosk/${slug}/manifest`,
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "매치체크",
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
  return children;
}
