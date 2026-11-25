# Folio frontend

Next.js workspace for the Folio research library. See the repository's root README for complete setup, architecture, testing, and portfolio demo instructions.

```powershell
npm install
npm run dev
```

The frontend expects the API at `http://localhost:8000`. Set `NEXT_PUBLIC_API_URL` in `.env.local` before building for another environment.

Screens: Overview (`/`), My library (`/data`), Extract a page (`/scraper`), Sources (`/sources`).

The design uses CSS variables in `app/globals.css`, serif editorial headings, a charcoal, ivory, and muted-copper palette, and a mobile navigation layout. No external fonts or image services are required.
