'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Loader2, RefreshCw, Trash2, X } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { download, errorMessage, host } from '@/lib/utils';
import type { ScrapedItem, UrlScrapeResponse } from '@/types';
import { Notice } from './Workspace';

export function Reader({ result }: { result: Partial<UrlScrapeResponse> }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [tab, setTab] = useState('article');
  async function copy() {
    try { await navigator.clipboard.writeText(result.content || ''); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { setCopyError('Clipboard access is unavailable. Use Download instead.'); }
  }
  return <article className="reader"><div className="reader-tools"><span className="badge ready">{result.word_count || 0} words · {Math.max(1, Math.ceil((result.word_count || 0)/220))} min read</span><div className="inline-actions"><button className="button small ghost" onClick={copy} aria-label="Copy content">{copied ? <Check size={13}/> : <Copy size={13}/>}</button><button className="button small ghost" onClick={() => download(new Blob([`# ${result.title || 'Untitled'}\n\nSource: ${result.url}\n\n${result.content || ''}`], {type:'text/markdown'}), 'folio-document.md')} aria-label="Download document"><Download size={13}/></button>{result.url && <a className="button small ghost" href={result.url} target="_blank" rel="noreferrer" aria-label="Open original source"><ExternalLink size={13}/></a>}</div></div><div className="reader-body">{copyError && <Notice error>{copyError}</Notice>}<div className="eyebrow">{host(result.url || '')}</div><h2>{result.title || 'Untitled document'}</h2><div className="reader-byline">{result.author && <span>By {result.author}</span>}{result.published_date && <span>{result.published_date.slice(0,10)}</span>}<span>Extracted with {result.extraction_method || 'auto'} mode</span></div><div className="tabs" role="tablist" aria-label="Extracted content"><button role="tab" aria-selected={tab==='article'} className={`tab ${tab==='article'?'active':''}`} onClick={()=>setTab('article')}>Article</button><button role="tab" aria-selected={tab==='tables'} className={`tab ${tab==='tables'?'active':''}`} onClick={()=>setTab('tables')}>Tables ({result.tables?.length || 0})</button><button role="tab" aria-selected={tab==='lists'} className={`tab ${tab==='lists'?'active':''}`} onClick={()=>setTab('lists')}>Lists ({result.lists?.length || 0})</button></div>{tab==='article' && <div className="reader-content">{result.content || 'No readable text was found.'}</div>}{tab==='tables' && (result.tables?.length ? result.tables.map((table,i)=><div className="table-wrap" key={i}><table><caption>Table {i+1}</caption><tbody>{table.map((row,j)=><tr key={j}>{row.map((cell,k)=><td key={k}>{cell}</td>)}</tr>)}</tbody></table></div>) : <p className="helper">No HTML tables found on this page.</p>)}{tab==='lists' && (result.lists?.length ? result.lists.map((list,i)=><ul key={i}>{list.map((item,j)=><li key={j}>{item}</li>)}</ul>) : <p className="helper">No lists found on this page.</p>)}{Boolean(result.tags?.length) && <div className="tag-list">{result.tags?.map(tag=><span className="tag" key={tag}>{tag}</span>)}</div>}</div></article>;
}

export function DocumentDrawer({ initial, onClose, onChange }: { initial: ScrapedItem; onClose: () => void; onChange: () => void }) {
  const [item,setItem]=useState(initial);
  const [busy,setBusy]=useState(!initial.content);
  const [error,setError]=useState('');
  const [confirm,setConfirm]=useState(false);
  const [deleting,setDeleting]=useState(false);
  const closeRef=useRef<HTMLButtonElement>(null);
  const dialogRef=useRef<HTMLDivElement>(null);
  const started=useRef(false);
  const onCloseRef=useRef(onClose);
  const onChangeRef=useRef(onChange);
  onCloseRef.current=onClose;
  onChangeRef.current=onChange;
  const extract=useCallback(async()=>{setBusy(true);setError('');try{setItem(await apiClient.extractDocument(initial.id));onChangeRef.current();}catch(e){setError(errorMessage(e));}finally{setBusy(false);}},[initial.id]);
  useEffect(()=>{if(!started.current){started.current=true;if(!initial.content) void extract();}},[initial.content,extract]);
  useEffect(()=>{const previous=document.activeElement as HTMLElement;closeRef.current?.focus();const old=document.body.style.overflow;document.body.style.overflow='hidden';function key(e:KeyboardEvent){if(e.key==='Escape')onCloseRef.current();if(e.key==='Tab'){const nodes=dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,select');if(!nodes?.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}}document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);document.body.style.overflow=old;previous?.focus();};},[]);
  async function remove(){setDeleting(true);try{await apiClient.deleteDocument(item.id);onChange();onClose();}catch(e){setError(errorMessage(e));}finally{setDeleting(false);}}
  const result: Partial<UrlScrapeResponse>={...item.metadata_json,title:item.title,url:item.url,content:item.content||undefined,tags:item.tags||[],extracted_at:item.extracted_at||undefined};
  return <div className="modal-backdrop" onClick={e=>{if(e.target===e.currentTarget)onClose();}}><div ref={dialogRef} className="reader-drawer" role="dialog" aria-modal="true" aria-label="Document reader"><div className="drawer-top"><span className="eyebrow" style={{margin:0}}>YOUR READING ROOM</span><button ref={closeRef} className="button small" onClick={onClose} aria-label="Close reader"><X size={16}/></button></div>{error&&<Notice error>{error}</Notice>}{busy?<div className="reader reader-loading" role="status"><Loader2 className="spin" size={24}/><p>Fetching the page and finding the good parts…</p><p className="helper">Some websites take longer to respond. You can close this panel while it works.</p></div>:item.content?<Reader result={result}/>:<div className="panel"><h2 className="document-title">{item.title}</h2><p className="helper">This source is saved as a link. Extract it to read its content here.</p><a href={item.url} target="_blank" rel="noreferrer" className="text-link" style={{marginTop:15}}>Open original source <ExternalLink size={13}/></a></div>}<div className="inline-actions" style={{marginTop:18}}><button disabled={busy} className="button" onClick={extract}><RefreshCw size={13}/>{item.content?'Refresh content':'Retry extraction'}</button><button disabled={busy||deleting} className="button danger" onClick={()=>setConfirm(!confirm)}><Trash2 size={13}/>Remove</button></div>{confirm&&<div className="notice"><span>Remove this document from your library? <button disabled={deleting} className="button small danger" onClick={remove}>Remove document</button> <button className="button small" onClick={()=>setConfirm(false)}>Keep it</button></span></div>}</div></div>;
}
