"""Opt-in integration checks against the configured PostgreSQL database.

Creates a uniquely named test document, then deletes it; preserves user records.
Run after schema initialization with FOLIO_INTEGRATION_TESTS=1.
"""
import os
import unittest
from uuid import uuid4
from unittest.mock import AsyncMock, patch
from fastapi.testclient import TestClient


@unittest.skipUnless(os.getenv("FOLIO_INTEGRATION_TESTS") == "1", "Requires configured PostgreSQL")
class LibraryTests(unittest.TestCase):
    def test_collection_response_survives_session_commit(self):
        from main import app
        from db import SessionLocal
        from models import CollectionRun
        client = TestClient(app)
        with SessionLocal() as db:
            active = db.query(CollectionRun).filter(CollectionRun.status.in_(["queued", "running"])).first()
            if active:
                self.skipTest("A real collection is active")
        run_id = None
        try:
            with patch("library.collect_sources", AsyncMock()) as collect:
                response = client.post("/collections?source=news")
                self.assertEqual(response.status_code, 202, response.text)
                run_id = response.json()["id"]
                collect.assert_awaited_once_with(run_id)
        finally:
            if run_id:
                with SessionLocal.begin() as db:
                    db.query(CollectionRun).filter_by(id=run_id).delete()

    def test_save_deduplicate_search_export_and_remove(self):
        from main import app
        client = TestClient(app)
        marker = f"folio-test-{uuid4()}"
        url = f"https://example.com/{marker}"
        result = {"title": "Research <note> & safety", "content": f"Important findings {marker}",
                  "description": "=untrusted spreadsheet formula", "word_count": 4,
                  "tags": ["research"], "tables": [], "lists": [], "http_status": 200,
                  "extraction_method": "text", "final_url": url}
        item_id = None
        try:
            with patch("scraper_engine.simple_scraper.scrape_with_httpx", AsyncMock(return_value=result)):
                first = client.post("/scrape/url", json={"url": url})
                self.assertEqual(first.status_code, 200, first.text)
                item_id = first.json()["item_id"]
                second = client.post("/scrape/url", json={"url": url})
                self.assertEqual(second.json()["item_id"], item_id)
                preview = client.post("/scrape/url", json={"url": url + "/preview", "save": False})
                self.assertIsNone(preview.json()["item_id"])
            found = client.get("/library", params={"q": marker, "status": "ready"}).json()
            self.assertEqual(found["total"], 1)
            self.assertEqual(found["items"][0]["content"], result["content"])
            refreshed = {**result, "content": f"Updated findings {marker}"}
            with patch("library.scrape_with_httpx", AsyncMock(return_value=refreshed)):
                response = client.post(f"/library/{item_id}/extract")
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response.json()["content"], refreshed["content"])
            result = refreshed
            for format in ["json", "csv", "md", "pdf"]:
                response = client.get("/library/export", params={"q": marker, "format": format})
                self.assertEqual(response.status_code, 200, response.text[:300])
                if format == "csv":
                    self.assertIn("'=untrusted", response.text)
                if format == "md":
                    self.assertIn(result["content"], response.text)
                if format == "pdf":
                    self.assertTrue(response.content.startswith(b"%PDF"))
            invalid = client.post("/scrape/url", json={"url": "not a URL"})
            self.assertEqual(invalid.status_code, 422)
            self.assertIsInstance(invalid.json()["detail"], list)
            self.assertEqual(client.delete(f"/library/{item_id}").status_code, 204)
            self.assertEqual(client.get(f"/library/{item_id}").status_code, 404)
            item_id = None
        finally:
            if item_id is not None:
                client.delete(f"/library/{item_id}")


if __name__ == "__main__":
    unittest.main()
