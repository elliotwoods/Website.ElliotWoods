import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Nav from "@/components/Nav";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://elliotwoods.info"),
  title: { default: "Elliot Woods", template: "%s | Elliot Woods" },
  description:
    "Elliot Woods is a digital media artist and co-founder of Kimchi and Chips, working across computation, projection, and public artworks."
};

export const viewport: Viewport = { themeColor: "#f8f9fa" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="stylesheet" href="/bootstrap.min.css" />
        <link
          rel="stylesheet"
          href="https://use.fontawesome.com/releases/v5.2.0/css/all.css"
          integrity="sha384-hWVjflwFxL6sNzntih27bfxkr27PmbbK/iSvJ+a4+0owXq79v+lsFkW54bOGbiDQ"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <Nav />
        {children}
      </body>
    </html>
  );
}
