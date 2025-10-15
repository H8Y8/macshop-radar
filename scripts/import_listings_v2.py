"""Import MacShop listings into Supabase using TypeScript parser and normalizer.

This improved version:
1. Uses the TypeScript parser (@macshop-radar/parser) via Node.js
2. Uses the TypeScript normalizer (@macshop-radar/normalization)
3. Implements better duplicate checking
4. Shows detailed progress
5. Validates data before import
6. Only imports posts with single, unambiguous prices
"""

from __future__ import annotations

import json
import os
import pathlib
import subprocess
import sys
from datetime import datetime
from typing import Optional

import requests
from tqdm import tqdm


# Paths
DATA_DIR = pathlib.Path("data")
ENV_FILES = [pathlib.Path(".env.local"), pathlib.Path(".env")]

# Constants
ALLOWED_CATEGORIES = {"iphone", "ipad", "mac", "watch", "airpods"}
BATCH_SIZE = 100  # Smaller batches for better progress tracking


def load_env_files() -> None:
    """Load environment variables from .env files."""
    for env_path in ENV_FILES:
        if not env_path.exists():
            continue
        for line in env_path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip("\"'")
            os.environ.setdefault(key, value)


def parse_post_with_typescript(post: dict) -> Optional[dict]:
    """Parse a post using the TypeScript parser via Node.js."""
    # Create a temporary Node.js script to use our parser
    script = """
    const { parsePost } = require('./packages/shared/parser/dist/index.js');

    const input = JSON.parse(process.argv[1]);
    const result = parsePost(input);
    console.log(JSON.stringify(result));
    """

    parser_input = {
        "postUrl": post["url"],
        "postId": post["post_id"],
        "title": post["title"],
        "author": post.get("author"),
        "content": post["content"],
        "postTime": post.get("post_time"),
    }

    try:
        result = subprocess.run(
            ["node", "-e", script, json.dumps(parser_input)],
            capture_output=True,
            text=True,
            timeout=10,
        )
        if result.returncode == 0:
            return json.loads(result.stdout.strip())
        else:
            print(f"Parser error for {post['post_id']}: {result.stderr}", file=sys.stderr)
            return None
    except Exception as e:
        print(f"Exception parsing {post['post_id']}: {e}", file=sys.stderr)
        return None


def normalize_with_typescript(parsed: dict) -> Optional[dict]:
    """Normalize parsed data using the TypeScript normalizer."""
    script = """
    const { NormalizationEngine } = require('./packages/shared/normalization/dist/index.js');
    const catalog = JSON.parse(require('fs').readFileSync('./data/catalog.json', 'utf-8'));

    const engine = NormalizationEngine.fromRawCatalog(catalog);
    const input = JSON.parse(process.argv[1]);
    const result = engine.normalize(input);
    console.log(JSON.stringify(result));
    """

    normalizer_input = {
        "title": parsed["title"],
        "body": parsed.get("cleanBody"),
        "categoryHint": parsed.get("category"),
        "capacityHintGb": parsed.get("capacityGb"),
        "colorHint": parsed.get("colorRaw"),
        "chip": parsed.get("chip"),
        "ramGb": parsed.get("ramGb"),
        "ssdGb": parsed.get("ssdGb"),
        "year": parsed.get("year"),
    }

    try:
        result = subprocess.run(
            ["node", "-e", script, json.dumps(normalizer_input)],
            capture_output=True,
            text=True,
            timeout=10,
        )
        if result.returncode == 0:
            return json.loads(result.stdout.strip())
        else:
            print(f"Normalizer error: {result.stderr}", file=sys.stderr)
            return None
    except Exception as e:
        print(f"Exception normalizing: {e}", file=sys.stderr)
        return None


def validate_listing(parsed: dict, normalized: Optional[dict]) -> tuple[bool, str]:
    """Validate a listing before import.

    Returns:
        (is_valid, reason)
    """
    # Must have price
    if not parsed.get("priceTwd"):
        return False, "missing_price"

    # Must have category
    if parsed.get("category") not in ALLOWED_CATEGORIES:
        return False, "invalid_category"

    # Must have post intent (sale or wanted)
    if parsed.get("postIntent") not in ("sale", "wanted"):
        return False, "invalid_intent"

    # For stats inclusion, must have normalized key
    if normalized and normalized.get("matched"):
        if not normalized.get("normalizedKey"):
            return False, "missing_normalized_key"

    return True, "valid"


def prepare_listing_row(parsed: dict, normalized: Optional[dict]) -> dict:
    """Prepare a listing row for database insertion."""
    # Determine if this should be included in stats
    stats_included = False
    if normalized and normalized.get("matched") and normalized.get("normalizedKey"):
        stats_included = True

    # Calculate confidence (placeholder - in real scenario, parser should provide this)
    overall_confidence = 0.8 if stats_included else 0.5

    row = {
        "post_url": parsed["postUrl"],
        "post_intent": parsed["postIntent"],
        "category": parsed["category"],
        "model": normalized.get("productName") if normalized else None,
        "capacity": parsed.get("capacityGb"),
        "color_raw": parsed.get("colorRaw"),
        "color_series": normalized.get("color", {}).get("series") if normalized else None,
        "color_family": normalized.get("color", {}).get("family") if normalized else None,
        "price_twd": parsed["priceTwd"],
        "trade_type": parsed.get("tradeType"),
        "post_time": parsed.get("postTime"),
        "seller_id": parsed.get("author"),
        "sold_or_acquired": False,  # Would need additional logic to detect
        "chip": parsed.get("chip"),
        "ram_gb": parsed.get("ramGb"),
        "ssd_gb": parsed.get("ssdGb"),
        "year": parsed.get("year"),
        "normalized_key": normalized.get("normalizedKey") if normalized else None,
        "stats_included": stats_included,
        "overall_confidence": overall_confidence,
        "raw_title": parsed["title"],
        "raw_content": parsed.get("cleanBody", ""),
    }

    return row


def check_existing_urls(urls: list[str], supabase_url: str, service_key: str) -> set[str]:
    """Check which URLs already exist in the database."""
    endpoint = supabase_url.rstrip("/") + "/rest/v1/listings"
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
    }

    # Query in batches
    existing = set()
    for i in range(0, len(urls), 1000):
        batch = urls[i:i+1000]
        params = {"select": "post_url", "post_url": f"in.({','.join(batch)})"}

        try:
            response = requests.get(endpoint, headers=headers, params=params, timeout=30)
            if response.status_code == 200:
                for item in response.json():
                    existing.add(item["post_url"])
        except Exception as e:
            print(f"Warning: Failed to check existing URLs: {e}", file=sys.stderr)

    return existing


def import_batch(batch: list[dict], supabase_url: str, service_key: str) -> tuple[int, int]:
    """Import a batch of listings.

    Returns:
        (success_count, failed_count)
    """
    endpoint = supabase_url.rstrip("/") + "/rest/v1/listings"
    headers = {
        "apikey": service_key,
        "Authorization": f"Bearer {service_key}",
        "Content-Type": "application/json",
        "Prefer": "resolution=merge-duplicates,return=minimal",
    }

    try:
        response = requests.post(endpoint, headers=headers, json=batch, timeout=60)
        if response.status_code in (200, 201, 204):
            return len(batch), 0
        else:
            print(f"Batch import failed ({response.status_code}): {response.text[:200]}", file=sys.stderr)
            return 0, len(batch)
    except Exception as e:
        print(f"Exception during import: {e}", file=sys.stderr)
        return 0, len(batch)


def process_and_import(
    input_file: pathlib.Path,
    supabase_url: str,
    service_key: str,
    skip_existing: bool = True,
) -> dict:
    """Process posts and import to database.

    Returns:
        Statistics dictionary
    """
    stats = {
        "total": 0,
        "parsed": 0,
        "validated": 0,
        "skipped_existing": 0,
        "imported": 0,
        "failed": 0,
        "validation_failures": {},
    }

    # Load all posts
    posts = []
    with input_file.open("r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line:
                continue
            posts.append(json.loads(line))

    stats["total"] = len(posts)
    print(f"Loaded {len(posts)} posts from {input_file}")

    # Check existing URLs if skip_existing is enabled
    existing_urls = set()
    if skip_existing:
        print("Checking for existing posts...")
        urls = [p["url"] for p in posts]
        existing_urls = check_existing_urls(urls, supabase_url, service_key)
        print(f"Found {len(existing_urls)} existing posts")

    # Process posts
    print("Processing posts...")
    rows_to_import = []

    for post in tqdm(posts, desc="Processing"):
        # Skip if exists
        if skip_existing and post["url"] in existing_urls:
            stats["skipped_existing"] += 1
            continue

        # Parse with TypeScript parser
        parsed = parse_post_with_typescript(post)
        if not parsed:
            continue
        stats["parsed"] += 1

        # Normalize
        normalized = normalize_with_typescript(parsed)

        # Validate
        is_valid, reason = validate_listing(parsed, normalized)
        if not is_valid:
            stats["validation_failures"][reason] = stats["validation_failures"].get(reason, 0) + 1
            continue
        stats["validated"] += 1

        # Prepare row
        row = prepare_listing_row(parsed, normalized)
        rows_to_import.append(row)

    print(f"\nValidated {stats['validated']} listings for import")

    # Import in batches
    if rows_to_import:
        print(f"Importing {len(rows_to_import)} listings...")
        for i in tqdm(range(0, len(rows_to_import), BATCH_SIZE), desc="Importing"):
            batch = rows_to_import[i:i+BATCH_SIZE]
            success, failed = import_batch(batch, supabase_url, service_key)
            stats["imported"] += success
            stats["failed"] += failed

    return stats


def main() -> None:
    """Main entry point."""
    import argparse

    parser = argparse.ArgumentParser(description="Import MacShop listings to Supabase")
    parser.add_argument(
        "--input",
        type=pathlib.Path,
        help="Input JSONL file (default: latest in data/)",
    )
    parser.add_argument(
        "--no-skip-existing",
        action="store_true",
        help="Don't skip existing posts (will upsert)",
    )

    args = parser.parse_args()

    # Load environment
    load_env_files()
    supabase_url = os.environ.get("NEXT_PUBLIC_SUPABASE_URL") or os.environ.get("SUPABASE_URL")
    service_key = os.environ.get("SUPABASE_SERVICE_ROLE_KEY")

    if not supabase_url or not service_key:
        print("Error: Supabase credentials not found in environment.", file=sys.stderr)
        print("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY", file=sys.stderr)
        sys.exit(1)

    # Determine input file
    input_file = args.input
    if not input_file:
        # Find latest file in data/
        candidates = list(DATA_DIR.glob("macshop_*.json"))
        if not candidates:
            print("Error: No input files found in data/", file=sys.stderr)
            sys.exit(1)
        input_file = max(candidates, key=lambda p: p.stat().st_mtime)
        print(f"Using latest input file: {input_file}")

    if not input_file.exists():
        print(f"Error: Input file not found: {input_file}", file=sys.stderr)
        sys.exit(1)

    # Build TypeScript packages first
    print("Building TypeScript packages...")
    subprocess.run(["pnpm", "build"], cwd=pathlib.Path.cwd(), check=True)

    # Process and import
    stats = process_and_import(
        input_file,
        supabase_url,
        service_key,
        skip_existing=not args.no_skip_existing,
    )

    # Print summary
    print("\n" + "="*60)
    print("IMPORT SUMMARY")
    print("="*60)
    print(f"Total posts: {stats['total']}")
    print(f"Successfully parsed: {stats['parsed']}")
    print(f"Validated: {stats['validated']}")
    print(f"Skipped (existing): {stats['skipped_existing']}")
    print(f"Imported: {stats['imported']}")
    print(f"Failed: {stats['failed']}")

    if stats["validation_failures"]:
        print("\nValidation failures:")
        for reason, count in sorted(stats["validation_failures"].items()):
            print(f"  {reason}: {count}")

    print("="*60)


if __name__ == "__main__":
    main()
