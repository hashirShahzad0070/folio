// API Types matching backend schemas

export interface ScrapedItem {
  id: number;
  source: string;
  title: string;
  url: string;
  summary: string | null;
  tags: string[] | null;
  published_at: string | null;
  scraped_at: string;
  content: string | null;
  extracted_at: string | null;
  metadata_json: Partial<UrlScrapeResponse> | null;
}

export interface UrlScrapeRequest {
  url: string;
  extract_type: 'auto' | 'article' | 'text' | 'structured';
  wait_for?: number;
  save?: boolean;
}

export interface UrlScrapeResponse {
  success: boolean;
  url: string;
  title?: string;
  content?: string;
  author?: string;
  published_date?: string;
  description?: string;
  tags?: string[];
  tables?: string[][][];
  lists?: string[][];
  word_count?: number;
  http_status?: number;
  extracted_at: string;
  extraction_method?: string;
  error?: string;
  item_id?: number;
}

export interface LibraryFilters {
  q?: string;
  tag?: string;
  status?: string;
  fuzzy?: boolean;
  skip?: number;
  limit?: number;
}

export interface CollectionRun {
  id: string;
  status: 'queued' | 'running' | 'completed' | 'partial' | 'failed';
  sources: string[];
  added: number;
  error: string | null;
  created_at: string;
  finished_at: string | null;
}

export interface LibraryStats {
  total: number;
  ready: number;
  links: number;
  sources: number;
  words: number;
}

export interface ScrapeJobRequest {
  spiders?: string;
}

export interface ScrapeJobResponse {
  status: string;
  spiders: string[];
  message: string;
}

export type ThemeMode = 'light' | 'dark';
export type ViewMode = 'table' | 'cards';
