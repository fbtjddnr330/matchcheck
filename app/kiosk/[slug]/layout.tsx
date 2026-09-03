import type { Viewport } from "next";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#fff7ed",
};

export default function KioskLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
