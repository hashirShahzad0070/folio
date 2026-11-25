'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlignLeft, ArrowRight, ArrowUpRight, BookOpen, Files, Radio } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { errorMessage } from '@/lib/utils';
import type { LibraryStats, ScrapedItem } from '@/types';
import { DocumentCard, Empty, Footer, Notice, Topbar } from '@/components/Workspace';
import { DocumentDrawer } from '@/components/Reader';

export default function Overview() {
  const router = useRouter();
  const [stats, setStats] = useState<LibraryStats | null>(null);
  const [items, setItems] = useState<ScrapedItem[]>([]);
  const [selected, setSelected] = useState<ScrapedItem | null>(null);
  const [error, setError] = useState('');
  const [url, setUrl] = useState('');
  const [today, setToday] = useState('');
  const load = useCallback(async () => {
    try {
      const [counts, recent] = await Promise.all([apiClient.stats(), apiClient.library({ limit: 5 })]);
      setStats(counts);
      setItems(recent.items);
      setError('');
    } catch (e) { setError(errorMessage(e)); }
  }, []);
  useEffect(() => {
    setToday(new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }));
    void load();
    const interval = setInterval(load, 15000);
    return () => clearInterval(interval);
  }, [load]);
  const completion = stats?.total ? (stats.ready / stats.total) * 100 : 0;
  const metrics = [
    { label: 'Documents', value: stats?.total, icon: Files,
      detail: stats ? `${stats.links.toLocaleString()} awaiting extraction` : 'Your complete collection' },
    { label: 'Ready to read', value: stats?.ready, icon: BookOpen,
      detail: stats ? `${completion.toFixed(1)}% of your library` : 'Pages with saved content', progress: completion },
    { label: 'Words saved', value: stats?.words, icon: AlignLeft,
      detail: stats ? `${Math.ceil(stats.words / 220).toLocaleString()} min of saved reading` : 'Extracted reading material' },
    { label: 'Sources', value: stats?.sources, icon: Radio,
      detail: 'Collection origins in your library' },
  ];
  return <>
    <Topbar page="Overview" />
    <div className="page-heading">
      <div><div className="eyebrow">PERSONAL WORKSPACE</div><h1>Research overview</h1></div>
      <span className="heading-date">{today}</span>
    </div>
    {error && <Notice error>{error} <button className="text-link" onClick={load}>Retry</button></Notice>}
    <section className="capture-bar" aria-labelledby="capture-title">
      <div><h2 id="capture-title">Bring a page into your library.</h2><p>Extract its text, keep the source, and read it here.</p></div>
      <form onSubmit={e => { e.preventDefault(); router.push(`/scraper?url=${encodeURIComponent(url.trim())}`); }}>
        <label className="sr-only" htmlFor="quick-url">Page URL</label>
        <input id="quick-url" className="field" required inputMode="url" placeholder="Paste a page URL" value={url} onChange={e => setUrl(e.target.value)} />
        <button className="button primary" type="submit">Extract page <ArrowRight size={15} /></button>
      </form>
    </section>
    <section className="stats-grid analytics-grid" aria-label="Library statistics">
      {metrics.map(({ label, value, icon: Icon, detail, progress }) => (
        <article className="stat analytics-card" key={label} aria-label={label}>
          <div className="analytics-heading"><span className="stat-label">{label}</span><span className="analytics-icon" aria-hidden="true"><Icon size={16} strokeWidth={1.6} /></span></div>
          <div className="stat-value">{value === undefined ? '—' : value.toLocaleString()}</div>
          <div className="analytics-detail" title={label === 'Words saved' ? 'Estimated at 220 words per minute' : undefined}>{detail}</div>
          {progress !== undefined && <div className="analytics-progress" role="progressbar" aria-label="Documents with saved content" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><span style={{ width: `${progress}%` }} /></div>}
        </article>
      ))}
    </section>
    <div className="overview-columns">
      <section>
        <div className="section-head"><h2>Recently collected</h2><Link className="text-link" href="/data">View library <ArrowUpRight size={14} /></Link></div>
        {items.length ? <div className="document-grid">{items.map(item => <DocumentCard key={item.id} item={item} onOpen={setSelected} compact />)}</div> : <Empty title={stats ? 'Your library starts with a page.' : 'Loading your library…'}><p>Paste a URL above, or collect links from a source.</p></Empty>}
      </section>
      <aside className="overview-aside">
        <div className="section-head"><h2>Sources</h2><Link href="/sources" className="text-link">Manage <ArrowUpRight size={13} /></Link></div>
        <Link href="/sources" className="source-shortcut"><span className="source-letter orange-letter">Y</span><span>Hacker News<small>Technology · front-page links</small></span><ArrowUpRight size={14} /></Link>
        <Link href="/sources" className="source-shortcut"><span className="source-letter">R</span><span>RemoteOK<small>Remote developer roles</small></span><ArrowUpRight size={14} /></Link>
        <div className="reading-progress"><div className="eyebrow">READING QUEUE</div><strong>{stats ? stats.links : '—'} links to explore</strong><p>Collected links become searchable documents when you extract their content.</p><Link href="/data" className="text-link">Open library <ArrowRight size={13} /></Link></div>
      </aside>
    </div>
    <Footer />
    {selected && <DocumentDrawer key={selected.id} initial={selected} onClose={() => setSelected(null)} onChange={load} />}
  </>;
}
