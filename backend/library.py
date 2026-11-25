"""Persistent research library, source collection, and export API."""
import asyncio
import csv
import io
import json
import logging
from datetime import datetime, timezone
from urllib.parse import urljoin, urlsplit
from uuid import uuid4

import httpx
from bs4 import BeautifulSoup
from fastapi import APIRouter, BackgroundTasks, HTTPException, Query
from fastapi.responses import Response
from sqlalchemy import select, func, or_, text
from sqlalchemy.dialects.postgresql import insert

from db import SessionLocal, engine
from models import ScrapedItem, CollectionRun
from schemas import ScrapedItemOut
from scraper_engine.simple_scraper import scrape_with_httpx, ScrapeRequestError

logger = logging.getLogger(__name__)
router = APIRouter()
SOURCES = {
    "news": {"name": "Hacker News", "url": "https://news.ycombinator.com/", "tags": ["news", "tech"]},
    "jobs": {"name": "RemoteOK", "url": "https://remoteok.com/remote-dev-jobs", "tags": ["jobs", "remote"]},
}


def migrate_library():
    """Idempotent additive upgrade: preserve existing records."""
    with engine.begin() as conn:
        for statement in (
            "ALTER TABLE scraped_items ADD COLUMN IF NOT EXISTS content TEXT",
            "ALTER TABLE scraped_items ADD COLUMN IF NOT EXISTS metadata_json JSONB",
            "ALTER TABLE scraped_items ADD COLUMN IF NOT EXISTS extracted_at TIMESTAMP",
            "CREATE EXTENSION IF NOT EXISTS pg_trgm",
            "CREATE INDEX IF NOT EXISTS idx_folio_title_trgm ON scraped_items USING gin (title gin_trgm_ops)",
            "CREATE INDEX IF NOT EXISTS idx_folio_tags ON scraped_items USING gin (tags)",
        ):
            conn.execute(text(statement))
    with SessionLocal.begin() as db:
        # A process restart interrupts in-process tasks; expose that truth in the UI.
        db.query(CollectionRun).filter(CollectionRun.status.in_(["queued", "running"])).update(
            {"status": "failed", "error": "Collection interrupted by a server restart. Please retry.",
             "finished_at": datetime.now(timezone.utc)}, synchronize_session=False)


def save_extraction(result: dict, original_url: str, item_id: int | None = None) -> int:
    content = result.get("content", "")
    if not content.strip():
        raise HTTPException(422, "No readable content found. The page may require JavaScript or a login.")
    metadata = {key: result.get(key) for key in (
        "author", "published_date", "description", "tables", "lists", "word_count",
        "http_status", "extraction_method", "final_url")}
    values = {
        "content": content, "metadata_json": metadata,
        "extracted_at": datetime.now(timezone.utc),
        "summary": (result.get("description") or content[:350])[:1000],
    }
    with SessionLocal.begin() as db:
        if item_id is not None:
            item = db.get(ScrapedItem, item_id)
            if not item:
                raise HTTPException(404, "This document no longer exists.")
            for key, value in values.items():
                setattr(item, key, value)
            if result.get("title"):
                item.title = result["title"][:500]
            return item.id
        values.update({
            "source": (urlsplit(original_url).hostname or "Custom URL")[:100],
            "title": (result.get("title") or original_url)[:500],
            "url": original_url,
            "tags": result.get("tags") or ["research"],
        })
        statement = insert(ScrapedItem).values(**values)
        statement = statement.on_conflict_do_update(
            index_elements=[ScrapedItem.url],
            set_={key: statement.excluded[key] for key in values if key not in {"url", "tags", "source"}},
        ).returning(ScrapedItem.id)
        return db.execute(statement).scalar_one()


def filtered_query(q: str = "", tag: str = "", status: str = "all", fuzzy: bool = False):
    stmt = select(ScrapedItem)
    if tag:
        stmt = stmt.where(ScrapedItem.tags.contains([tag]))
    if status == "ready":
        stmt = stmt.where(ScrapedItem.content.is_not(None))
    elif status == "links":
        stmt = stmt.where(ScrapedItem.content.is_(None))
    if q.strip():
        query = q.strip()
        conditions = [field.ilike(f"%{query}%") for field in (
            ScrapedItem.title, ScrapedItem.summary, ScrapedItem.content)]
        if fuzzy:
            conditions.append(func.similarity(ScrapedItem.title, query) > 0.2)
        stmt = stmt.where(or_(*conditions))
        if fuzzy:
            stmt = stmt.order_by(func.similarity(ScrapedItem.title, query).desc())
    return stmt.order_by(ScrapedItem.scraped_at.desc(), ScrapedItem.id.desc())


@router.get("/library")
def list_library(q: str = "", tag: str = "", status: str = Query("all", pattern="^(all|ready|links)$"),
                 fuzzy: bool = False, skip: int = Query(0, ge=0), limit: int = Query(12, ge=1, le=100)):
    stmt = filtered_query(q, tag, status, fuzzy)
    with SessionLocal() as db:
        total = db.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
        items = db.scalars(stmt.offset(skip).limit(limit)).all()
        return {"items": [ScrapedItemOut.model_validate(i).model_dump(mode="json") for i in items], "total": total}


@router.get("/stats")
def stats():
    with SessionLocal() as db:
        total = db.scalar(select(func.count()).select_from(ScrapedItem))
        ready = db.scalar(select(func.count()).select_from(ScrapedItem).where(ScrapedItem.content.is_not(None)))
        sources = db.scalar(select(func.count(func.distinct(ScrapedItem.source))))
        words = db.scalar(select(func.coalesce(func.sum(func.coalesce(
            ScrapedItem.metadata_json["word_count"].as_integer(), 0)), 0)))
        return {"total": total, "ready": ready, "links": total - ready, "sources": sources, "words": words}


@router.get("/library/export")
def export_library(format: str = Query("json", pattern="^(json|csv|md|pdf)$"), q: str = "", tag: str = "",
                   status: str = "all", fuzzy: bool = False):
    with SessionLocal() as db:
        items = db.scalars(filtered_query(q, tag, status, fuzzy)).all()
        data = [ScrapedItemOut.model_validate(i).model_dump(mode="json") for i in items]
    if format == "pdf":
        from pdf_export import generate_items_pdf
        return Response(generate_items_pdf(items).getvalue(), media_type="application/pdf",
                        headers={"Content-Disposition": 'attachment; filename="folio-library.pdf"'})
    if format == "json":
        body, media = json.dumps(data, ensure_ascii=False, indent=2), "application/json"
    elif format == "md":
        body = "# Folio research library\n\n" + "\n\n---\n\n".join(
            f"## {i['title']}\n\nSource: {i['url']}\n\n{i['content'] or i['summary'] or 'Link only — extract to read.'}" for i in data)
        media = "text/markdown"
    else:
        output = io.StringIO()
        writer = csv.writer(output)
        fields = ["title", "source", "url", "summary", "content", "tags", "scraped_at"]
        writer.writerow(fields)
        for item in data:
            # Neutralize spreadsheet formulas in untrusted scraped values.
            cells = [json.dumps(item[key]) if isinstance(item[key], list) else str(item[key] or "") for key in fields]
            writer.writerow(["'" + cell if cell.lstrip().startswith(("=", "+", "-", "@")) else cell for cell in cells])
        body, media = output.getvalue(), "text/csv"
    return Response(body, media_type=media, headers={"Content-Disposition": f'attachment; filename="folio-library.{format}"'})


@router.get("/library/{item_id}", response_model=ScrapedItemOut)
def get_document(item_id: int):
    with SessionLocal() as db:
        item = db.get(ScrapedItem, item_id)
        if not item:
            raise HTTPException(404, "Document not found.")
        return ScrapedItemOut.model_validate(item)


@router.post("/library/{item_id}/extract", response_model=ScrapedItemOut)
async def extract_document(item_id: int):
    with SessionLocal() as db:
        item = db.get(ScrapedItem, item_id)
        if not item:
            raise HTTPException(404, "Document not found.")
        url = item.url
    try:
        result = await scrape_with_httpx(url)
        save_extraction(result, url, item_id)
    except ScrapeRequestError as exc:
        raise HTTPException(exc.status_code, exc.detail) from exc
    return get_document(item_id)


@router.delete("/library/{item_id}", status_code=204)
def delete_document(item_id: int):
    with SessionLocal.begin() as db:
        item = db.get(ScrapedItem, item_id)
        if not item:
            raise HTTPException(404, "Document not found.")
        db.delete(item)


def run_dict(run):
    return {"id": run.id, "status": run.status, "sources": run.sources, "added": run.added,
            "error": run.error, "created_at": run.created_at, "finished_at": run.finished_at}


@router.get("/collections")
def collections():
    with SessionLocal() as db:
        runs = db.scalars(select(CollectionRun).order_by(CollectionRun.created_at.desc()).limit(10)).all()
        return [run_dict(run) for run in runs]


@router.post("/collections", status_code=202)
def start_collection(background: BackgroundTasks, source: str = Query("news", pattern="^(news|jobs|all)$")):
    sources = list(SOURCES) if source == "all" else [source]
    with SessionLocal.begin() as db:
        active = db.scalar(select(CollectionRun).where(CollectionRun.status.in_(["queued", "running"])))
        if active:
            return run_dict(active)
        run = CollectionRun(id=str(uuid4()), status="queued", sources=sources, added=0)
        db.add(run)
        db.flush()
        result = run_dict(run)
    background.add_task(collect_sources, result["id"])
    return result


async def collect_sources(run_id: str):
    added = 0
    errors = []
    with SessionLocal.begin() as db:
        run = db.get(CollectionRun, run_id)
        run.status = "running"
        sources = run.sources
    for source in sources:
        config = SOURCES[source]
        try:
            async with httpx.AsyncClient(timeout=30, follow_redirects=True) as client:
                response = await client.get(config["url"], headers={"User-Agent": "FolioResearch/1.0"})
                response.raise_for_status()
            soup = BeautifulSoup(response.text, "lxml")
            records = []
            if source == "news":
                for link in soup.select("tr.athing .titleline > a")[:30]:
                    records.append((link.get_text(" ", strip=True), urljoin(config["url"], link.get("href", ""))))
            else:
                for row in soup.select("tr.job")[:30]:
                    title, link = row.select_one("h2"), row.select_one("a.preventLink")
                    company = row.select_one("h3")
                    if title and link:
                        label = title.get_text(" ", strip=True)
                        if company:
                            label += " — " + company.get_text(" ", strip=True)
                        records.append((label, urljoin(config["url"], link.get("href", ""))))
            if not records:
                raise ValueError("No listings found. The source may have changed its layout or blocked collection.")
            with SessionLocal.begin() as db:
                for title, url in records:
                    if urlsplit(url).scheme not in {"http", "https"}:
                        continue
                    stmt = insert(ScrapedItem).values(source=config["name"], title=title[:500], url=url[:1000],
                        tags=config["tags"], summary=None).on_conflict_do_nothing(index_elements=[ScrapedItem.url]).returning(ScrapedItem.id)
                    if db.execute(stmt).scalar_one_or_none() is not None:
                        added += 1
        except Exception as exc:
            logger.exception("Source collection failed: %s", source)
            errors.append(f"{config['name']}: {str(exc)[:250]}")
    with SessionLocal.begin() as db:
        run = db.get(CollectionRun, run_id)
        run.added = added
        run.error = "; ".join(errors) or None
        run.status = "failed" if len(errors) == len(sources) else "partial" if errors else "completed"
        run.finished_at = datetime.now(timezone.utc)


def scheduled_collection():
    with SessionLocal.begin() as db:
        if db.scalar(select(CollectionRun).where(CollectionRun.status.in_(["queued", "running"]))):
            return
        run_id = str(uuid4())
        db.add(CollectionRun(id=run_id, status="queued", sources=["news"], added=0))
    asyncio.run(collect_sources(run_id))
