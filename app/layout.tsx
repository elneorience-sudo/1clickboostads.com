import type { Metadata, Viewport } from 'next';
import { Battambang } from 'next/font/google';
import './globals.css';

const battambang = Battambang({
  subsets: ['khmer', 'latin'],
  weight: ['400', '700', '900'],
  variable: '--font-battambang',
});

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0D1117' },
  ],
};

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
    <html lang="km" className={battambang.variable}>
      <body className={battambang.className}>
        {children}
      </body>
    </html>
  );
}
