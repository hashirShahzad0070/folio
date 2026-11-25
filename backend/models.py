from sqlalchemy import Column, Integer, String, Text, DateTime
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.sql import func
from db import Base


class ScrapedItem(Base):
    __tablename__ = "scraped_items"

    id = Column(Integer, primary_key=True, index=True)
    source = Column(String(100), nullable=False)
    title = Column(String(500), nullable=False)
    url = Column(String(1000), unique=True, nullable=False)
    summary = Column(Text, nullable=True)
    tags = Column(JSONB, nullable=True)  # list of tags or keywords
    published_at = Column(DateTime, nullable=True)
    scraped_at = Column(DateTime, server_default=func.now(), nullable=False)
    content = Column(Text, nullable=True)
    metadata_json = Column(JSONB, nullable=True)
    extracted_at = Column(DateTime, nullable=True)


class CollectionRun(Base):
    __tablename__ = "collection_runs"
    id = Column(String(36), primary_key=True)
    status = Column(String(20), nullable=False, default="queued")
    sources = Column(JSONB, nullable=False)
    added = Column(Integer, nullable=False, default=0)
    error = Column(Text, nullable=True)
    created_at = Column(DateTime, server_default=func.now(), nullable=False)
    finished_at = Column(DateTime, nullable=True)
