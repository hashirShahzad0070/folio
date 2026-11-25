"""Deterministic tests: no third-party website or database needed."""
import socket
import unittest
from unittest.mock import AsyncMock, patch
import httpx

from scraper_engine.safe_fetch import fetch_page, validate_public_url
from scraper_engine.simple_scraper import scrape_with_httpx, ScrapeRequestError

HTML = """<html><head><title>Research &amp; Notes</title>
<meta name="author" content="A Researcher"><meta name="keywords" content="python, testing">
</head><body><main><h1>Research notes</h1><p>A useful paragraph about testing software
and making a reliable research workspace for readers.</p><table><tr><th>Topic</th><th>Count</th></tr>
<tr><td>Tests</td><td>12</td></tr></table><ul><li>First insight</li><li>Second insight</li></ul>
</main><script>unwanted script</script></body></html>"""


class FetchTests(unittest.IsolatedAsyncioTestCase):
    async def test_private_and_loopback_addresses_are_blocked(self):
        for address in ["127.0.0.1", "10.0.0.2", "169.254.169.254", "::1"]:
            with self.subTest(address=address), patch("socket.getaddrinfo", return_value=[
                    (socket.AF_INET, socket.SOCK_STREAM, 6, "", (address, 80))]):
                with self.assertRaisesRegex(ValueError, "public websites"):
                    await validate_public_url("http://example.test")

    async def test_credentials_ports_and_schemes_are_blocked(self):
        for url in ["file:///etc/passwd", "http://user:pass@example.com", "http://example.com:8080"]:
            with self.subTest(url=url), self.assertRaises(ValueError):
                await validate_public_url(url)

    async def test_redirect_destination_is_validated(self):
        def handler(request):
            return httpx.Response(302, headers={"location": "http://127.0.0.1/secret"})
        validator = AsyncMock(side_effect=[None, ValueError("private address")])
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            with patch("scraper_engine.safe_fetch.validate_public_url", validator):
                with self.assertRaisesRegex(ValueError, "private address"):
                    await fetch_page(client, "https://example.com", {})
        self.assertEqual(validator.await_count, 2)

    async def test_binary_and_oversized_responses_are_rejected(self):
        for headers, content in [({"content-type": "application/pdf"}, b"pdf"),
                                 ({"content-type": "text/html"}, b"a" * 100)]:
            async with httpx.AsyncClient(transport=httpx.MockTransport(
                lambda request: httpx.Response(200, headers=headers, content=content))) as client:
                with patch("scraper_engine.safe_fetch.validate_public_url", AsyncMock()), \
                     patch("scraper_engine.safe_fetch.MAX_PAGE_BYTES", 50):
                    with self.assertRaises(ValueError):
                        await fetch_page(client, "https://example.com", {})


class ExtractionTests(unittest.IsolatedAsyncioTestCase):
    async def test_modes_extract_metadata_tables_and_lists(self):
        response = httpx.Response(200, text=HTML, request=httpx.Request("GET", "https://example.com/article"))
        for mode in ["auto", "article", "text", "structured"]:
            with self.subTest(mode=mode), patch("scraper_engine.simple_scraper.fetch_page", AsyncMock(return_value=response)):
                result = await scrape_with_httpx("https://example.com/article", extract_type=mode)
                self.assertEqual(result["title"], "Research & Notes")
                self.assertEqual(result["author"], "A Researcher")
                self.assertEqual(result["tags"], ["python", "testing"])
                self.assertTrue(result["tables"])
                self.assertTrue(result["lists"])
                self.assertNotIn("unwanted script", result["content"])

    async def test_upstream_404_has_a_readable_error(self):
        response = httpx.Response(404, request=httpx.Request("GET", "https://example.com/missing"))
        with patch("scraper_engine.simple_scraper.fetch_page", AsyncMock(return_value=response)):
            with self.assertRaises(ScrapeRequestError) as caught:
                await scrape_with_httpx("https://example.com/missing")
        self.assertEqual(caught.exception.status_code, 404)

    async def test_transient_failure_is_retried(self):
        request = httpx.Request("GET", "https://example.com")
        fetch = AsyncMock(side_effect=[httpx.Response(503, request=request), httpx.Response(200, text=HTML, request=request)])
        with patch("scraper_engine.simple_scraper.fetch_page", fetch), patch("asyncio.sleep", AsyncMock()):
            result = await scrape_with_httpx("https://example.com")
        self.assertEqual(fetch.await_count, 2)
        self.assertEqual(result["http_status"], 200)


if __name__ == "__main__":
    unittest.main()
