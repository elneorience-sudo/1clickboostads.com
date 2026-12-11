import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "1Click Boost Ads - Ads Manager Pro",
  description: "Manage and optimize your advertising campaigns easily with 1Click Boost Ads",
  icons: {
    icon: "/logo.png?v=2",
    apple: "/apple-touch-icon.png?v=2",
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
