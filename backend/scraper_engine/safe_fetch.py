"""Bounded HTTP fetching with public-address checks on every redirect."""
import asyncio
import ipaddress
import socket
from urllib.parse import urlsplit

import httpx

MAX_PAGE_BYTES = 5 * 1024 * 1024


async def validate_public_url(url: str):
    parsed = urlsplit(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise ValueError("Enter a valid HTTP or HTTPS URL.")
    if parsed.username or parsed.password or parsed.port not in {None, 80, 443}:
        raise ValueError("URLs with credentials or nonstandard ports are not supported.")
    try:
        addresses = await asyncio.to_thread(socket.getaddrinfo, parsed.hostname,
                                           parsed.port or (443 if parsed.scheme == "https" else 80),
                                           type=socket.SOCK_STREAM)
    except socket.gaierror as exc:
        raise ValueError("The website hostname could not be resolved. Check the URL or your network.") from exc
    if not addresses or any(not ipaddress.ip_address(address[4][0]).is_global for address in addresses):
        raise ValueError("Only public websites are supported. Local and private network addresses are blocked.")


async def fetch_page(client: httpx.AsyncClient, url: str, headers: dict) -> httpx.Response:
    for _ in range(6):
        await validate_public_url(url)
        async with client.stream("GET", url, headers=headers, follow_redirects=False) as response:
            if response.is_redirect:
                location = response.headers.get("location")
                if not location:
                    raise ValueError("The website returned a redirect without a destination.")
                url = str(response.url.join(location))
                continue
            if response.is_success:
                content_type = response.headers.get("content-type", "").lower()
                if content_type and not any(t in content_type for t in ("text/html", "application/xhtml+xml", "text/plain")):
                    raise ValueError("This URL is not an HTML or text page. PDFs, images, and other files are not supported.")
            chunks, size = [], 0
            async for chunk in response.aiter_bytes():
                size += len(chunk)
                if size > MAX_PAGE_BYTES:
                    raise ValueError("This page exceeds the 5 MB extraction limit.")
                chunks.append(chunk)
            return httpx.Response(response.status_code, headers={
                key: value for key, value in response.headers.items()
                if key.lower() not in {"content-encoding", "content-length", "transfer-encoding"}
            }, content=b"".join(chunks), request=response.request)
    raise ValueError("The website redirected too many times.")
