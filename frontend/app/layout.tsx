import type { Metadata } from 'next';
import './globals.css';
import type { Viewport } from 'next';
import Navbar from '@/components/layout/Navbar';
export const viewport: Viewport = { themeColor: '#1d1f1e', colorScheme: 'dark' };
export const metadata: Metadata = { title: 'Folio — Your web, worth keeping.', description: 'Collect sources, extract readable articles, and build a searchable research library.', icons: { icon: { url: '/logo.png', type: 'image/png' } } };
export default function RootLayout({ children }: { children: React.ReactNode }) {
 return <html lang="en"><body><Navbar /><main className="workspace">{children}</main></body></html>;
}
