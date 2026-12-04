import type { Metadata } from 'next';
import { JetBrains_Mono, Inter } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { DemoProvider } from '@/components/DemoProvider';
import { Header } from '@/components/Header';
import { TickerBar } from '@/components/TickerBar';
import { TabNav } from '@/components/TabNav';

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains',
  display: 'swap',
});

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Market Terminal',
  description: 'Stock market dashboard with quote snapshots, charts, watchlist and portfolio tracking.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jetbrainsMono.variable} ${inter.variable}`}>
      <body className="bg-bg-primary text-text-primary font-sans antialiased">
        <AuthProvider>
          <DemoProvider>
            <div className="flex flex-col min-h-screen">
              <TickerBar />
              <Header />
              <TabNav />
              <main className="flex-1">{children}</main>
            </div>
          </DemoProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
