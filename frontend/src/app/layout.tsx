import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RouteSphere | Logistics Operations Platform",
  description:
    "RouteSphere fleet management, shipment tracking, dispatch and warehouse operations platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
