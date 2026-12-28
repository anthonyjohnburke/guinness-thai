#!/usr/bin/env python3
"""Build independent Pattaya Guinness datasets."""

import argparse
import json
import math
import urllib.request

from datetime import datetime
from pathlib import Path
from statistics import median
from zoneinfo import ZoneInfo


ROOT = Path(__file__).resolve().parents[1]

SHEET_URL = (
    "https://opensheet.elk.sh/"
    "1FENGaj61vr2_6BWbqnYL7k6lkANGIdcBpRciPQU3SOI/Pattaya"
)

JSON_OUTPUT = ROOT / "pattaya.json"
STATS_OUTPUT = ROOT / "pattaya-stats.json"


AREAS = {
    "Central Pattaya",
    "Soi Buakhao",
    "North Pattaya",
    "South Pattaya",
    "Jomtien",
    "East Pattaya",
}

TYPES = {
    "Irish Pub",
    "British Pub",
    "International",
}


def text(value):
    return str(value or "").strip() or None


def number(value):
    try:
        result = float(str(value).replace(",", ""))

        if not math.isfinite(result):
            return None

        return int(result) if result.is_integer() else result

    except (ValueError, TypeError):
        return None


def positive(value):
    result = number(value)

    return result if result is not None and result > 0 else None


def transform(row):
    return {
        "pub_id": text(row.get("pub_id")),
        "name": text(row.get("name")),
        "city": "Pattaya",
        "area": text(row.get("area")),
        "type": text(row.get("type")),
        "guinness_draught": True,
        "price_thb": positive(row.get("price")),
        "happy_hour_price_thb": positive(
            row.get("happy_hour_price")
        ),
        "special": text(row.get("special")),
        "is_new": (
            text(row.get("isNew")) or ""
        ).lower() == "yes",
        "latitude": number(row.get("lat")),
        "longitude": number(row.get("lon")),
        "google_maps_url": text(
            row.get("google_maps_link")
        ),
        "venue_url": text(row.get("link")),
        "price_verified": text(row.get("last_updated")),
    }


def validate(pubs):

    ids = [pub["pub_id"] for pub in pubs]

    if None in ids or len(ids) != len(set(ids)):
        raise ValueError("Missing or duplicate pub IDs.")

    for pub in pubs:

        if pub["area"] not in AREAS:
            raise ValueError(
                f"Invalid area: {pub['name']}"
            )

        if pub["type"] not in TYPES:
            raise ValueError(
                f"Invalid venue type: {pub['name']}"
            )

        lat = pub["latitude"]
        lon = pub["longitude"]

        if not (
            lat is not None
            and lon is not None
            and -90 <= lat <= 90
            and -180 <= lon <= 180
        ):
            raise ValueError(
                f"Invalid coordinates: {pub['name']}"
            )


def build_stats(pubs, generated, modified):

    prices = [pub["price_thb"] for pub in pubs]

    return {
        "currency": "THB",
        "city": "Pattaya",
        "country": "Thailand",
        "geographic_scope": "Pattaya and surrounding areas",
        "pub_count": len(pubs),
        "cheapest_price_thb": min(prices),
        "most_expensive_price_thb": max(prices),
        "price_gap_thb": max(prices) - min(prices),
        "average_price_thb": math.floor(
            sum(prices) / len(prices) + 0.5
        ),
        "median_price_thb": median(prices),
        "date_generated": generated,
        "date_modified": modified,
        "publisher": "Pints of Bangkok",
        "source": (
            "https://www.guinnessthailand.com/pattaya.json"
        ),
        "methodology": (
            "Active Pattaya venues with recorded regular "
            "Guinness Draught prices. Verification dates "
            "are venue-specific."
        ),
    }


def main():

    parser = argparse.ArgumentParser()

    parser.add_argument(
        "--publish",
        action="store_true",
        help="Write public Pattaya JSON files.",
    )

    args = parser.parse_args()

    request = urllib.request.Request(
        SHEET_URL,
        headers={
            "User-Agent": "Pints-of-Bangkok-Pattaya/1.0"
        },
    )

    with urllib.request.urlopen(
        request, timeout=30
    ) as response:
        rows = json.load(response)

    if not isinstance(rows, list) or not rows:
        raise ValueError("Invalid or empty Pattaya dataset.")

    if not all(isinstance(row, dict) for row in rows):
        raise ValueError("Invalid Pattaya row format.")

    venues = [
        row for row in rows
        if text(row.get("name"))
    ]

    if not venues:
        raise ValueError("No named Pattaya venues found.")

    recorded = [
        row for row in venues
        if positive(row.get("price"))
    ]

    pubs = [
        transform(row)
        for row in recorded
        if (text(row.get("status")) or "").lower() == "active"
    ]

    pubs.sort(
        key=lambda pub: (
            pub["price_thb"],
            pub["name"].casefold()
        )
    )

    validate(pubs)

    print(f"Venues identified: {len(venues)}")
    print(f"Recorded prices: {len(recorded)}")
    print(f"Eligible for publication: {len(pubs)}")
    print(f"Excluded venues: {len(venues) - len(pubs)}")

    for row in venues:

        if not positive(row.get("price")):

            print(
                f"Missing price: {text(row.get('name'))}"
            )

        elif (
            text(row.get("status")) or ""
        ).lower() != "active":

            print(
                f"Excluded: {text(row.get('name'))} "
                f"({text(row.get('status')) or 'No status'})"
            )

    if pubs:

        generated = datetime.now(
            ZoneInfo("Asia/Bangkok")
        ).date().isoformat()

        stats = build_stats(
            pubs, generated, generated
        )

        print(
            f"Average price: "
            f"{stats['average_price_thb']} THB"
        )

        print(
            f"Median price: "
            f"{stats['median_price_thb']} THB"
        )

        print(
            f"Cheapest price: "
            f"{stats['cheapest_price_thb']} THB"
        )

        print(
            f"Highest price: "
            f"{stats['most_expensive_price_thb']} THB"
        )

    if not args.publish:
        print("Preview complete. No files changed.")
        return

    if not pubs:
        raise ValueError(
            "No eligible venues. Refusing to publish."
        )

    public_json = json.dumps(
        pubs,
        ensure_ascii=False,
        indent=2,
        allow_nan=False
    ) + "\n"

    previous = {}

    if STATS_OUTPUT.exists():
        previous = json.loads(
            STATS_OUTPUT.read_text(encoding="utf-8")
        )

    unchanged = (
        JSON_OUTPUT.exists()
        and JSON_OUTPUT.read_text(encoding="utf-8")
        == public_json
    )

    modified = (
        previous.get("date_modified")
        if unchanged else None
    ) or generated

    stats = build_stats(
        pubs, generated, modified
    )

    JSON_OUTPUT.write_text(
        public_json, encoding="utf-8"
    )

    STATS_OUTPUT.write_text(
        json.dumps(
            stats,
            ensure_ascii=False,
            indent=2,
            allow_nan=False
        ) + "\n",
        encoding="utf-8"
    )

    print(f"Published {len(pubs)} Pattaya venues.")


if __name__ == "__main__":
    main()
