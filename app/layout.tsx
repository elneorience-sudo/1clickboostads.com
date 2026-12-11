import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "1Click Boost Ads - Ads Manager Pro",
  description: "Manage and optimize your advertising campaigns easily with 1Click Boost Ads",
  applicationName: "1Click Boost",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "1Click Boost",
  },
  icons: {
    icon: [
      { url: "/icon-192x192.png?v=3", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png?v=3", sizes: "512x512", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png?v=3",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="km">
      <body>
        {children}
      </body>
    </html>
  );
}
