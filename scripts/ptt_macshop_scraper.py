"""Scrape listings from the PTT MacShop index and save article content locally.

This is a stopgap backfill script so we can populate Supabase with historical
data before the Edge Function pipeline is ready. Usage example:

    python scripts/ptt_macshop_scraper.py --start-page 2500 --end-page 4017 \
        --output data/macshop_2500_4017.json

The script fetches the index page, extracts each article link, follows the link
to retrieve the full post content, and serialises the results to JSON.

References:
- PTT HTML structure (r-ent entries) observed on https://www.ptt.cc/bbs/MacShop/indexXXXX.html
- mac_shop_radar_summary_brd_prd（最終版_v_1_）.md for downstream data requirements.
"""

from __future__ import annotations

import argparse
import json
import logging
import pathlib
import sys
from dataclasses import dataclass, asdict
from typing import Iterable, Optional

import requests
from bs4 import BeautifulSoup


PTT_BASE_URL = "https://www.ptt.cc"
MACSHOP_INDEX_TEMPLATE = PTT_BASE_URL + "/bbs/MacShop/index{page}.html"


@dataclass
class MacShopListing:
    """Structured representation of a MacShop index entry."""

    title: str
    url: str
    author: str
    date: str
    post_id: str
    content: str
    raw_html: Optional[str]


def parse_arguments(argv: Optional[Iterable[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Scrape PTT MacShop listings")
    parser.add_argument(
        "--start-page",
        type=int,
        default=2500,
        help="Oldest index page to scrape (e.g. 2500 -> index2500.html)",
    )
    parser.add_argument(
        "--end-page",
        type=int,
        default=4017,
        help="Newest index page to scrape inclusively",
    )
    parser.add_argument(
        "--output",
        type=pathlib.Path,
        default=pathlib.Path("data/macshop_index.json"),
        help="File path to write the scraped JSON payload",
    )
    parser.add_argument(
        "--include-html",
        action="store_true",
        help="Persist the article raw HTML alongside the extracted text",
    )
    return parser.parse_args(list(argv) if argv is not None else None)


def build_session() -> requests.Session:
    session = requests.Session()
    # PTT boards sometimes require an 18+ prompt; this cookie skips the dialog.
    session.cookies.set("over18", "1")
    session.headers.update(
        {
            "User-Agent": (
                "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0.0.0 Safari/537.36"
            )
        }
    )
    return session


def fetch_html(session: requests.Session, url: str) -> str:
    logging.debug("Fetching URL %s", url)
    resp = session.get(url, timeout=10)
    resp.raise_for_status()
    return resp.text


def extract_post_id(href: str) -> str:
    return href.rstrip("/").split("/")[-1].split(".")[1]


def parse_index(html: str) -> list[dict[str, str]]:
    soup = BeautifulSoup(html, "html.parser")
    entries = []
    for entry in soup.select("div.r-list-container div.r-ent"):
        anchor = entry.select_one("div.title > a")
        if anchor is None:
            # Deleted posts will not have an anchor; safe to skip.
            continue
        href = anchor.get("href", "").strip()
        author = entry.select_one("div.meta > div.author")
        date = entry.select_one("div.meta > div.date")
        entries.append(
            {
                "title": anchor.get_text(strip=True),
                "href": href,
                "author": author.get_text(strip=True) if author else "",
                "date": date.get_text(strip=True) if date else "",
            }
        )
    logging.info("Parsed %d entries from index", len(entries))
    return entries


def fetch_article(session: requests.Session, href: str) -> tuple[str, str]:
    url = href if href.startswith("http") else f"{PTT_BASE_URL}{href}"
    html = fetch_html(session, url)
    soup = BeautifulSoup(html, "html.parser")
    main_content = soup.select_one("#main-content")
    text = main_content.get_text("\n", strip=True) if main_content else ""
    return text, html


def scrape_page(session: requests.Session, page: int, include_html: bool) -> list[MacShopListing]:
    index_url = MACSHOP_INDEX_TEMPLATE.format(page=page)
    index_html = fetch_html(session, index_url)
    entries = parse_index(index_html)

    listings: list[MacShopListing] = []
    for entry in entries:
        content_text, raw_html = fetch_article(session, entry["href"])
        listing = MacShopListing(
            title=entry["title"],
            url=f"{PTT_BASE_URL}{entry['href']}",
            author=entry["author"],
            date=entry["date"],
            post_id=extract_post_id(entry["href"]),
            content=content_text,
            raw_html=raw_html if include_html else None,
        )
        listings.append(listing)
        logging.info("Fetched article %s", listing.url)

    return listings


def write_listings_stream(
    output_path: pathlib.Path,
    start_page: int,
    end_page: int,
    include_html: bool,
) -> int:
    if start_page > end_page:
        logging.info(
            "Start page %s is greater than end page %s. Swapping values.",
            start_page,
            end_page,
        )
        start_page, end_page = end_page, start_page

    ensure_output_dir(output_path)
    session = build_session()
    total_records = 0

    with output_path.open("w", encoding="utf-8") as handle:
        handle.write("[")
        first_record = True

        for page in range(start_page, end_page + 1):
            logging.info("Scraping index page %s", page)
            listings = scrape_page(session, page, include_html=include_html)
            logging.info("Page %s yielded %s listings", page, len(listings))

            for listing in listings:
                payload = json.dumps(asdict(listing), ensure_ascii=False)
                if not first_record:
                    handle.write(",\n")
                else:
                    handle.write("\n")
                    first_record = False
                handle.write(payload)
                total_records += 1

            handle.flush()

        if not first_record:
            handle.write("\n")
        handle.write("]\n")

    return total_records


def ensure_output_dir(path: pathlib.Path) -> None:
    if not path.parent.exists():
        path.parent.mkdir(parents=True, exist_ok=True)


def main(argv: Optional[Iterable[str]] = None) -> int:
    args = parse_arguments(argv)
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")

    try:
        total_records = write_listings_stream(
            output_path=args.output,
            start_page=args.start_page,
            end_page=args.end_page,
            include_html=args.include_html,
        )
    except requests.HTTPError as exc:
        logging.error("HTTP error while scraping: %s", exc)
        return 1
    except requests.RequestException as exc:
        logging.error("Network error while scraping: %s", exc)
        return 1
    logging.info("Wrote %d records to %s", total_records, args.output)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
