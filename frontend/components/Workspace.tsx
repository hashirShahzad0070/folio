'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, ChevronRight } from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { ScrapedItem } from '@/types';
import { dateLabel, host } from '@/lib/utils';

export function Topbar({ page }: { page: string }) {
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    apiClient.health()
      .then(() => { if (active) setOnline(true); })
      .catch(() => { if (active) setOnline(false); });
    return () => { active = false; };
  }, []);

  return (
    <header className="topbar">
      <div className="breadcrumb"><span>Personal workspace</span><ChevronRight size={12} /><strong>{page}</strong></div>
      <span className={`connection-status ${online === false ? 'offline' : ''}`}>
        <span className="status-dot" />
        {online === null ? 'Connecting…' : online ? 'API connected' : 'API unavailable'}
      </span>
    </header>
  );
}

export function Notice({ children, error = false }: { children: React.ReactNode; error?: boolean }) {
  return <div className={`notice ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}><AlertCircle size={16} /><span>{children}</span></div>;
}

export function DocumentCard({ item, onOpen, compact = false }: {
  item: ScrapedItem;
  onOpen: (item: ScrapedItem) => void;
  compact?: boolean;
}) {
  const ready = Boolean(item.content);
  const minutes = Math.max(1, Math.ceil((item.metadata_json?.word_count || 0) / 220));
  const domain = host(item.url);
  const summary = item.summary?.trim();
  const hasSummary = summary && summary !== `${item.source}: ${item.title}`;

  return (
    <article className={`document-card document-row ${compact ? 'compact' : ''}`}>
      <div className="document-main">
        <div className="document-inline-meta">{domain}<span aria-hidden="true">·</span>{dateLabel(item.scraped_at)}</div>
        <h3 className="document-title"><button onClick={() => onOpen(item)} title={item.title}>{item.title}</button></h3>
        {hasSummary && <p className="document-summary">{summary}</p>}
        <div className="document-detail-line">
          <span className={`document-status ${ready ? 'ready' : ''}`}><span aria-hidden="true" />{ready ? 'Ready to read' : 'Link collected'}</span>
          {ready && <span className="read-time">{minutes} min read</span>}
        </div>
      </div>
      <div className="document-origin"><span title={domain}>{domain}</span><small>{item.source === domain ? 'Direct extraction' : item.source}</small></div>
      <time className="document-date" dateTime={item.scraped_at} title={item.scraped_at}>{dateLabel(item.scraped_at)}</time>
      <button onClick={() => onOpen(item)} className={`document-action ${ready ? 'ready' : ''}`}>
        {ready ? 'Read document' : 'Extract & read'}<ArrowRight size={14} />
      </button>
    </article>
  );
}

export function LibrarySkeleton() {
  return <div className="library-skeleton" aria-hidden="true">{Array.from({ length: 5 }, (_, i) => <div className="skeleton-row" key={i}><div><span className="skeleton-title" style={{width: `${62 - i * 5}%`}} /><span className="skeleton-detail" /></div><span className="skeleton-source" /><span className="skeleton-action" /></div>)}</div>;
}

export function Empty({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="empty"><span className="empty-rule" aria-hidden="true" /><h3>{title}</h3>{children}</div>;
}

export function Footer() {
  return <footer className="footer-note"><span className="footer-brand">folio.</span><span>Personal research workspace</span></footer>;
}
