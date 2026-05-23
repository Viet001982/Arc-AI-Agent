import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DApp ARC',
  description: 'AI-powered transfer agent interface',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
