<div align="center">

# Folio

### Your web, worth keeping.

A personal research workspace for collecting sources, extracting readable articles, and building a searchable library of ideas.

**Next.js · TypeScript · FastAPI · PostgreSQL**

[Features](#features) · [Getting started](#getting-started) · [Architecture](#architecture) · [API](#api) · [Testing](#testing)

</div>

![Folio overview with dark editorial styling and live library analytics](docs/screenshots/overview.png)

## Why Folio?

Bookmarks save a destination. Folio keeps the useful content, too.

Paste a public URL to extract its text, metadata, tables, and lists. Save the result, read it inside the application, search across collected content, and export your research. Built-in source imports also help you discover articles and remote developer opportunities.

The workspace distinguishes **collected links** from **documents with saved content**, so you always know what is ready to read.

## Features

| Capability | What you can do |
| --- | --- |
| **Page extraction** | Extract articles, broad page text, HTML tables, and lists using four extraction modes. |
| **Persistent library** | Save content and metadata to PostgreSQL; repeated extractions update an existing URL. |
| **Integrated reader** | Open a document without leaving the workspace, refresh its content, copy it, or download Markdown. |
| **Source collection** | Import current Hacker News and RemoteOK listings with duplicate protection and recorded run status. |
| **Search and discovery** | Search titles, summaries, and saved content; include approximate title matches with trigram search. |
| **Organization** | Filter by topic or extraction status and browse results with server-side pagination. |
| **Exports** | Export matching records as JSON, CSV, Markdown, or a PDF metadata report. |
| **Library analytics** | See document totals, extraction completion, saved word counts, estimated reading time, and source counts. |
| **Scheduled imports** | Collect Hacker News every six hours while the API is running; configure the interval through the environment. |
| **Responsive interface** | Use the dark editorial workspace on desktop, tablet, or mobile, with keyboard search and an accessible reader. |

<details>
<summary>See the document library</summary>

![Folio library with search, filters, reading status, and document actions](docs/screenshots/library.png)

</details>

## A typical workflow

1. Open **Extract a page** and paste a public article URL.
2. Keep **Save the full content to my library** enabled and extract the page.
3. Read the document, inspect its tables and lists, or copy its content.
4. Open **Sources** to collect additional links.
5. In **My library**, select **Extract & read** to turn a collected link into a saved document.
6. Search inside saved content and export the matching collection.

Custom extractions are saved by default. Disable the save option for a temporary preview.

## Architecture

```mermaid
flowchart LR
    UI[Next.js workspace] -->|Axios / JSON| API[FastAPI]
    API --> Fetch[HTTPX fetcher]
    Fetch --> Extract[Trafilatura + BeautifulSoup]
    Extract --> Library[Saved documents]
    API --> Import[Background source importer]
    Import --> Links[Collected links]
    Library --> DB[(PostgreSQL)]
    Links --> DB
    DB --> Search[Search / filters / exports]
    Search --> API
    Schedule[APScheduler] --> Import
```

**Custom URLs:** Pydantic validates the request. HTTPX downloads the page with bounded responses, redirect checks, timeouts, and retries. Trafilatura identifies the main article; BeautifulSoup provides fallback text extraction, metadata, tables, and lists. SQLAlchemy persists the result using a unique URL.

**Source imports:** An in-process background task fetches listing pages, extracts their titles and links, and inserts new URLs. Collection runs record status, added counts, and errors. The Sources screen polls those records.

**Library queries:** PostgreSQL stores content and JSONB metadata. Search combines case-insensitive matching with optional `pg_trgm` similarity. Filters and pagination are applied by the API, and exports use the same filters.

### Technology

| Layer | Tools |
| --- | --- |
| Frontend | Next.js 14, React 18, TypeScript, Tailwind CSS, Lucide icons |
| API | FastAPI, Pydantic, Uvicorn |
| Extraction | HTTPX, Trafilatura, BeautifulSoup, lxml |
| Persistence | PostgreSQL 16, SQLAlchemy, psycopg2 |
| Scheduling | APScheduler |
| Reports | ReportLab, Python CSV and JSON utilities |
| Local database | Docker Compose with persistent storage |

## Getting started

### Prerequisites

- Python **3.11** — the locally tested Python version.
- Node.js **18.17 or newer** and npm; local development used Node.js 22.
- Docker Desktop with its Linux engine running, or an existing PostgreSQL instance.
- Internet access from the backend process to fetch public pages.

### 1. Clone the project

```bash
git clone https://github.com/hashirShahzad0070/folio.git
cd folio
```

### 2. Start PostgreSQL

```bash
docker compose up -d
```

The database is bound to `127.0.0.1:5432` and persists in a named Docker volume. The Compose configuration and example backend environment use the same local-development credentials.

If PostgreSQL already uses port 5432, reuse that instance and set its connection URL in the next step.

### 3. Configure the backend

Windows PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
python -m venv backend/venv
backend/venv/Scripts/python.exe -m pip install -r backend/requirements.txt
```

macOS / Linux:

```bash
cp backend/.env.example backend/.env
python3.11 -m venv backend/venv
backend/venv/bin/python -m pip install -r backend/requirements.txt
```

Set `DATABASE_URL` in `backend/.env` if you use another database. Startup creates missing tables, adds the library fields without deleting existing records, and enables the trigram search extension and indexes. The database account needs permission to perform those operations.

### 4. Configure the frontend

```bash
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env.local`. Its default API URL is `http://localhost:8000`.

### 5. Run the application

From the project root on Windows:

```powershell
powershell -ExecutionPolicy Bypass -File ./start-folio.ps1
```

Add `-Database` to start the Compose service as well. The launcher checks occupied ports, prints process IDs, and writes logs in the backend and frontend directories.

For manual startup, use two terminals:

```powershell
# Terminal 1 — Windows
cd backend
$env:PYTHONIOENCODING='utf-8'
./venv/Scripts/python.exe run.py
```

```bash
# Terminal 1 — macOS / Linux
cd backend
./venv/bin/python run.py
```

```bash
# Terminal 2 — all platforms
cd frontend
npm run dev
```

| Service | Address |
| --- | --- |
| Workspace | http://localhost:3000 |
| Interactive API documentation | http://localhost:8000/docs |
| API health | http://localhost:8000/health |

### Environment settings

| Variable | Purpose | Default |
| --- | --- | --- |
| `DATABASE_URL` | Backend PostgreSQL connection | Local Compose database |
| `NEXT_PUBLIC_API_URL` | API address used by the frontend | `http://localhost:8000` |
| `SCRAPE_INTERVAL_HOURS` | Scheduled Hacker News collection interval | `6` |
| `CORS_ORIGINS` | Additional allowed frontend origins | Local frontend origins are included |
| `HOST` / `PORT` | API listener settings | `127.0.0.1` / `8000` |

Actual environment files, credentials, downloaded datasets, logs, and build output are excluded from Git. Only example configurations are included.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/stats` | Database-wide library statistics |
| `GET` | `/library` | Search, filter, and paginate documents |
| `GET` | `/library/{id}` | Retrieve a document |
| `POST` | `/library/{id}/extract` | Extract or refresh a collected page |
| `DELETE` | `/library/{id}` | Remove a document |
| `POST` | `/scrape/url` | Extract a custom URL; saves by default |
| `GET` | `/library/export?format=md` | Export the matching collection |
| `POST` | `/collections?source=news` | Queue a source import; returns HTTP 202 |
| `GET` | `/collections` | Retrieve recent collection runs |

Example extraction request:

```json
{
  "url": "https://example.com/article",
  "extract_type": "auto",
  "wait_for": 2,
  "save": true
}
```

Supported extraction modes: `auto`, `article`, `text`, and `structured`. The wait setting adjusts request timeout and retry pacing; it does not render JavaScript.

## Project structure

```text
folio/
├── frontend/
│   ├── app/                 # Overview, library, extraction, and sources
│   ├── components/          # Navigation, document rows, reader, shared states
│   ├── lib/                 # API client and interface utilities
│   └── types/               # API response and application types
├── backend/
│   ├── main.py              # FastAPI app and compatibility endpoints
│   ├── library.py           # Persistence, library queries, exports, imports
│   ├── models.py            # Document and collection-run models
│   ├── scraper_engine/      # Bounded fetching and content extraction
│   ├── scheduler.py         # Periodic source collection
│   └── tests/               # Extraction and database integration checks
├── scraper/                 # Earlier Scrapy examples retained for reference
├── docs/
│   ├── screenshots/         # Current application screenshots
│   └── legacy/              # Historical project documentation
├── compose.yaml             # PostgreSQL service and persistent volume
└── start-folio.ps1           # Windows development launcher
```

## Testing

Run deterministic backend tests from `backend/`:

```powershell
./venv/Scripts/python.exe -m unittest discover -s tests -v
```

On macOS / Linux, replace the Python path with `./venv/bin/python`.

To include database integration tests, start the API once to initialize the configured database, then set `FOLIO_INTEGRATION_TESTS=1` before running the suite. Integration tests create unique temporary records and remove them afterward.

The suite covers extraction modes, metadata and structured elements, retries, URL restrictions, redirects, response limits, persistence, deduplication, content search, exports, request validation, deletion, refresh, and collection scheduling.

Frontend checks:

```bash
cd frontend
node node_modules/typescript/bin/tsc --noEmit
npm run build
```

## Engineering details

- **Content and links are separate states.** Importing a source does not silently pretend to save full articles.
- **Unique URLs prevent duplicate documents.** Re-extraction updates stored content; repeated imports skip existing links.
- **Untrusted HTML is displayed as text.** The reader does not inject scraped HTML into the interface.
- **Validation errors are human-readable.** Structured API errors are converted to strings before React renders them.
- **CSV formulas are neutralized.** Exported spreadsheet cells are escaped when they could be interpreted as formulas.
- **Fetching is bounded.** Public-address checks run before requests and redirects, unsupported files are rejected, and page responses are limited to 5 MB.
- **Imports are observable.** A source failure produces a recorded error; interrupted runs are marked failed on restart.

## Current scope

Folio is a single-user local application. It does not yet provide authentication, per-user authorization, rate limits, or a durable worker queue. Add those before public application hosting.

HTTP extraction does not execute JavaScript, sign in, or bypass access restrictions. Source markup can change, automated requests may be blocked, and extraction quality depends on page structure. Imports currently collect up to 30 listing links without pagination.

DNS checks are defense in depth: they do not pin the checked address to the transport. Public deployments should also isolate extraction and restrict outbound network access. The custom extractor does not automatically enforce robots.txt; use authorized pages and respect source terms.

The scheduler runs inside the API process. Use one API worker with this setup, or move scheduling and imports into a shared worker service. Startup schema updates are convenient for local development; production deployments should use versioned migrations and backups.

Descriptions and excerpts come from the source page. Folio does not use an LLM or generate AI summaries.

## Acknowledgments

Folio builds on [CrawlX by juni2003](https://github.com/juni2003/CrawlX-Data-Scrapping-Project). This version develops the project into a research workspace with persistent full-content extraction, an integrated reader, library search and exports, recorded imports, a dark editorial interface, and live analytics. Historical notes and the original Scrapy examples are retained for reference.

Thanks to the maintainers of the open-source frameworks and extraction libraries used throughout the project.
