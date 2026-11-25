'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, BookOpen, Layers, LayoutDashboard, Plus, Radio } from 'lucide-react';

const links = [
  { href: '/', label: 'Overview', icon: LayoutDashboard },
  { href: '/data', label: 'My library', icon: BookOpen },
  { href: '/scraper', label: 'Extract a page', icon: Layers },
  { href: '/sources', label: 'Sources', icon: Radio },
];

export default function Navbar() {
  const pathname = usePathname();

  return (
    <aside className="sidebar">
      <Link href="/" className="brand" aria-label="Folio home">
        <Image src="/logo.png" alt="Folio — Web scraper" width={2172} height={724} sizes="(max-width: 650px) 136px, 202px" className="brand-image" priority />
      </Link>
      <div className="workspace-label"><span className="avatar" aria-hidden="true">P</span><div>Personal workspace<small>Research & collections</small></div></div>
      <Link href="/scraper" className="button primary sidebar-add"><Plus size={15} />New extraction</Link>
      <div className="nav-section"><span className="nav-label">Workspace</span><nav aria-label="Main navigation">{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} className={`nav-link ${pathname === href ? 'active' : ''}`} aria-current={pathname === href ? 'page' : undefined}><Icon size={17} strokeWidth={1.6} /><span>{label}</span></Link>)}</nav></div>
      <div className="sidebar-bottom">
        <a className="sidebar-docs" href={`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000'}/docs`} target="_blank" rel="noreferrer">API documentation<ArrowUpRight size={13} /></a>
        <div className="workspace-owner"><span className="owner-monogram" aria-hidden="true">P</span><div>Personal library<small>Local workspace</small></div><span className="owner-indicator" title="Single-user workspace" /></div>
      </div>
    </aside>
  );
}
