from datetime import datetime
from typing import Any, Optional, List
from pydantic import BaseModel, HttpUrl, Field


class ScrapedItemOut(BaseModel):
    id: int
    source: str
    title: str
    url: str
    summary: Optional[str]
    tags: Optional[Any]
    published_at: Optional[datetime]
    scraped_at: datetime
    content: Optional[str] = None
    metadata_json: Optional[dict] = None
    extracted_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# Custom URL Scraping Schemas

class UrlScrapeRequest(BaseModel):
    """Request schema for custom URL scraping."""
    url: HttpUrl = Field(..., max_length=1000, description="URL to scrape")
    extract_type: str = Field(
        default="auto",
        description="Extraction type: 'auto', 'article', 'text', or 'structured'",
        pattern="^(auto|article|text|structured)$"
    )
    wait_for: int = Field(
        default=2,
        description="Retry pacing and timeout adjustment in seconds (1-30); does not render JavaScript",
        ge=1,
        le=30
    )
    save: bool = True

    class Config:
        json_schema_extra = {
            "example": {
                "url": "https://example.com/article",
                "extract_type": "auto",
                "wait_for": 2
            }
        }


class UrlScrapeResponse(BaseModel):
    """Response schema for custom URL scraping."""
    success: bool
    url: str
    title: Optional[str] = None
    content: Optional[str] = None
    author: Optional[str] = None
    published_date: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None
    tables: Optional[List[List[List[str]]]] = None
    lists: Optional[List[List[str]]] = None
    word_count: Optional[int] = None
    http_status: Optional[int] = None
    extracted_at: str
    extraction_method: Optional[str] = None
    error: Optional[str] = None
    item_id: Optional[int] = None

    class Config:
        json_schema_extra = {
            "example": {
                "success": True,
                "url": "https://example.com/article",
                "title": "Example Article Title",
                "content": "Full article content...",
                "author": "John Doe",
                "published_date": "2026-02-01",
                "description": "Article description",
                "tags": ["tech", "ai"],
                "word_count": 784,
                "http_status": 200,
                "extracted_at": "2026-02-01T12:00:00",
                "extraction_method": "article"
            }
        }
