import { isAxiosError } from 'axios';

export function errorMessage(error: unknown): string {
  const fallback = 'Something went wrong. Please try again.';
  if (!isAxiosError(error)) return error instanceof Error ? error.message : fallback;
  if (!error.response) return 'Cannot reach the server. Check your connection and that the API is running.';
  const detail: unknown = error.response.data?.detail;
  if (typeof detail === 'string') return detail;
  if (Array.isArray(detail)) {
    const messages = detail.flatMap((item: unknown) => {
      if (item && typeof item === 'object' && 'msg' in item && typeof item.msg === 'string') {
        const field = 'loc' in item && Array.isArray(item.loc) ? item.loc.filter(p => p !== 'body').join('.') : '';
        return [field ? `${field}: ${item.msg}` : item.msg];
      }
      return [];
    });
    if (messages.length) return messages.join('; ');
  }
  return fallback;
}

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function host(url: string) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Source'; }
}

export function dateLabel(value: string) {
  const date = new Date(value.endsWith('Z') || /[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
  return Number.isNaN(date.getTime()) ? 'Recently' : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
