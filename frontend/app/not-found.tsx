import Link from 'next/link';
import { ArrowLeft, BookOpen } from 'lucide-react';
import { Topbar } from '@/components/Workspace';

export default function NotFound() {
  return <><Topbar page="Page not found"/><div className="empty" style={{marginTop:50}}><BookOpen size={30} style={{margin:'auto'}}/><h3>This page isn’t on the shelf.</h3><p>The address may have changed. Your research is still in the library.</p><Link className="button primary" href="/data"><ArrowLeft size={14}/>Back to my library</Link></div></>;
}
