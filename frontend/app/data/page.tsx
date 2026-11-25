'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDown, ArrowLeft, ArrowRight, ChevronDown, Download, Loader2, Plus, Search, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { download, errorMessage } from '@/lib/utils';
import type { ScrapedItem } from '@/types';
import { DocumentCard, Empty, Footer, LibrarySkeleton, Notice, Topbar } from '@/components/Workspace';
import { DocumentDrawer } from '@/components/Reader';

const PAGE_SIZE = 12;
const statuses = [['all', 'All documents'], ['ready', 'Ready to read'], ['links', 'Links to explore']];

export default function Library() {
  const [items, setItems] = useState<ScrapedItem[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const [tag, setTag] = useState('');
  const [status, setStatus] = useState('all');
  const [fuzzy, setFuzzy] = useState(false);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exporting, setExporting] = useState(false);
  const [format, setFormat] = useState('md');
  const [selected, setSelected] = useState<ScrapedItem | null>(null);
  const [revision, setRevision] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const hasFilters = Boolean(query.trim() || tag || status !== 'all' || fuzzy);
  const refresh = useCallback(() => setRevision(n => n + 1), []);

  useEffect(() => {
    const timer = setTimeout(() => { setDebounced(query); setPage(0); }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchRef.current?.focus();
      }
    }
    document.addEventListener('keydown', focusSearch);
    return () => document.removeEventListener('keydown', focusSearch);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    apiClient.library({ q: debounced, tag, status, fuzzy, skip: page * PAGE_SIZE, limit: PAGE_SIZE }, controller.signal)
      .then(data => {
        setItems(data.items);
        setTotal(data.total);
        if (page > 0 && !data.items.length) setPage(p => p - 1);
      })
      .catch(e => { if (!controller.signal.aborted) setError(errorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [debounced, tag, status, fuzzy, page, revision]);

  async function exportData() {
    setExporting(true);
    try { download(await apiClient.exportLibrary(format, { q: debounced, tag, status, fuzzy }), `folio-library.${format}`); }
    catch (e) { setError(errorMessage(e)); }
    finally { setExporting(false); }
  }

  function clearFilters() {
    setQuery(''); setDebounced(''); setTag(''); setStatus('all'); setFuzzy(false); setPage(0);
  }

  return <>
    <Topbar page="My library" />
    <div className="page-heading library-heading">
      <div><div className="eyebrow">YOUR COLLECTION</div><h1>My library</h1><p>Saved documents and collected links.</p></div>
      <div className="heading-actions"><Link href="/scraper" className="button primary"><Plus size={15} />Add a page</Link></div>
    </div>

    <div className="library-navigation">
      <div className="tabs library-tabs" role="group" aria-label="Document status">{statuses.map(([value, label]) => <button key={value} className={`tab ${status === value ? 'active' : ''}`} aria-pressed={status === value} onClick={() => { setStatus(value); setPage(0); }}>{label}</button>)}</div>
      <div className="export-control">
        <div className="select-wrap"><select aria-label="Export format" value={format} onChange={e => setFormat(e.target.value)}><option value="md">Markdown</option><option value="json">JSON</option><option value="csv">CSV</option><option value="pdf">PDF report</option></select><ChevronDown size={12} aria-hidden="true" /></div>
        <button disabled={exporting || loading || !total || query !== debounced} className="button export-button" onClick={exportData}>{exporting ? <Loader2 size={14} className="spin" /> : <Download size={14} />}Export</button>
      </div>
    </div>

    <div className="library-controls">
      <div className="searchbox library-search"><Search size={17} strokeWidth={1.6} /><input ref={searchRef} aria-label="Search library" placeholder="Search your library" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQuery(''); }} />{query ? <button aria-label="Clear search" className="clear-search" onClick={() => { setQuery(''); searchRef.current?.focus(); }}><X size={14} /></button> : <kbd aria-hidden="true">Ctrl K</kbd>}</div>
      <div className="topic-filter select-wrap"><select aria-label="Filter by tag" value={tag} onChange={e => { setTag(e.target.value); setPage(0); }}><option value="">All topics</option>{['research', 'news', 'tech', 'jobs', 'remote'].map(topic => <option key={topic} value={topic}>{topic[0].toUpperCase() + topic.slice(1)}</option>)}</select><ChevronDown size={13} aria-hidden="true" /></div>
      <label className="similar-filter" title="Include approximate title matches alongside text search"><input type="checkbox" checked={fuzzy} onChange={e => { setFuzzy(e.target.checked); setPage(0); }} />Similar titles</label>
    </div>

    <div className="library-meta"><div aria-live="polite">{loading ? 'Updating collection…' : total ? <><strong>{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)}</strong> of <strong>{total}</strong> documents</> : 'No documents'}{hasFilters && <button className="reset-filters" onClick={clearFilters}>Clear filters</button>}</div><span className="sort-label"><ArrowDown size={12} />Newest first</span></div>
    {error && <Notice error>{error} <button className="text-link" onClick={refresh}>Retry</button></Notice>}

    <section className={`library-results ${loading ? 'is-loading' : ''}`} aria-label="Library documents" aria-busy={loading}>
      <div className="document-list-heading" aria-hidden="true"><span>Document</span><span>Source</span><span>Saved</span><span /></div>
      {loading && !items.length ? <LibrarySkeleton /> : items.length ? <div className="document-grid">{items.map(item => <DocumentCard key={item.id} item={item} onOpen={document => { if (!loading) setSelected(document); }} />)}</div> : !error && <Empty title={hasFilters ? 'No matches in this collection.' : 'A place for your next good find.'}><p>{hasFilters ? 'Try a different phrase or topic, or clear your filters to see everything.' : 'Add a public page to keep its content here, or collect links from your sources.'}</p>{hasFilters ? <button className="button" onClick={clearFilters}>Clear filters</button> : <div className="empty-actions"><Link className="button primary" href="/scraper"><Plus size={14} />Add your first page</Link><Link className="text-link" href="/sources">Explore sources<ArrowRight size={13} /></Link></div>}</Empty>}
    </section>

    {total > PAGE_SIZE && <div className="pagination"><span>Page {page + 1} of {Math.ceil(total / PAGE_SIZE)}</span><div><button className="button small" disabled={page === 0 || loading} onClick={() => setPage(p => p - 1)}><ArrowLeft size={13} />Previous</button><button className="button small" disabled={(page + 1) * PAGE_SIZE >= total || loading} onClick={() => setPage(p => p + 1)}>Next<ArrowRight size={13} /></button></div></div>}
    <div className="library-footnote"><span><span className="status-key ready" />Saved content</span><span><span className="status-key" />Link awaiting extraction</span><p>Exports follow your filters. PDF includes document metadata; other formats include saved content.</p></div>
    <Footer />
    {selected && <DocumentDrawer key={selected.id} initial={selected} onClose={() => setSelected(null)} onChange={refresh} />}
  </>;
}
