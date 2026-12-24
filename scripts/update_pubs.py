#!/usr/bin/env python3
"""Build the public pubs.json and pubs.html files from the Pints of Bangkok Google Sheet."""

import html
import json
import math
import re
from statistics import median
import urllib.request
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]

SHEET_URL = "https://opensheet.elk.sh/1FENGaj61vr2_6BWbqnYL7k6lkANGIdcBpRciPQU3SOI/Sheet1"

JSON_OUTPUT = ROOT / "pubs.json"
HTML_OUTPUT = ROOT / "pubs.html"
STATS_OUTPUT = ROOT / "stats.json"
HOME_OUTPUT = ROOT / "index.html"
HAPPY_OUTPUT = ROOT / "happy-hour.json"


def text(value):
    value = (value or "").strip()
    return value or None


def number(value, *, integer=False):
    value = text(value)
    if value is None:
        return None

    try:
        parsed = float(value.replace(",", ""))
    except ValueError:
        return None
    if not math.isfinite(parsed):
        return None
    return int(parsed) if integer else parsed


def transform(pub):
    return {
        "name": text(pub.get("name")),
        "area": text(pub.get("area")),
        "type": text(pub.get("type")),
        "guinness_draught": True,
        "price_thb": number(pub.get("price"), integer=True),
        "happy_hour_price_thb": number(pub.get("happy_hour_price"), integer=True),
        "special": text(pub.get("special")),
        "nearest_station": text(pub.get("nearest_station")),
        "station_distance_metres": number(pub.get("station_distance"), integer=True),
        "latitude": number(pub.get("lat")),
        "longitude": number(pub.get("lon")),
        "google_maps_url": text(pub.get("google_maps_link")),
        "venue_url": text(pub.get("link")),
        "price_verified": text(pub.get("last_updated")),
    }


def esc(value):
    if value is None:
        return ""
    return html.escape(str(value), quote=True)


def build_pub_html(pub):
    facts = []

    if pub["area"]:
        facts.append(
            f"<dt>Area</dt><dd>{esc(pub['area'])}</dd>"
        )

    if pub["type"]:
        facts.append(
            f"<dt>Venue type</dt><dd>{esc(pub['type'])}</dd>"
        )

    if pub["price_thb"] is not None:
        facts.append(
            f"<dt>Guinness Draught price</dt><dd>฿{pub['price_thb']}</dd>"
        )
    else:
        facts.append(
            "<dt>Guinness Draught price</dt><dd>Price not currently listed</dd>"
        )

    if pub["happy_hour_price_thb"] is not None:
        facts.append(
            f"<dt>Happy hour price</dt><dd>฿{pub['happy_hour_price_thb']}</dd>"
        )

    if pub["special"]:
        facts.append(
            f"<dt>Deal or special</dt><dd>{esc(pub['special'])}</dd>"
        )

    if pub["nearest_station"]:
        station = esc(pub["nearest_station"])

        if pub["station_distance_metres"] is not None:
            station += f" ({pub['station_distance_metres']} m)"

        facts.append(
            f"<dt>Nearest station</dt><dd>{station}</dd>"
        )

    if pub["price_verified"]:
        facts.append(
            f"<dt>Price verified</dt><dd>{esc(pub['price_verified'])}</dd>"
        )

    links = []

    if pub["google_maps_url"]:
        links.append(
            f'<a href="{esc(pub["google_maps_url"])}" '
            'target="_blank" rel="noopener noreferrer">View on Google Maps</a>'
        )

    if pub["venue_url"]:
        links.append(
            f'<a href="{esc(pub["venue_url"])}" '
            'target="_blank" rel="noopener noreferrer">Venue website</a>'
        )

    links_html = ""

    if links:
        links_html = '<p class="pub-links">' + " · ".join(links) + "</p>"

    return f"""
      <article class="pub">
        <h2>{esc(pub["name"])}</h2>
        <dl>
          {''.join(facts)}
        </dl>
        {links_html}
      </article>
    """
def build_structured_data(pubs):
    
    items = []

    for position, pub in enumerate(
        sorted(
            pubs,
            key=lambda item: (item["name"] or "").lower()
        ),
        start=1,
    ):
        business = {
            "@type": "BarOrPub",
            "name": pub["name"],
        }

        if (
            pub["latitude"] is not None
            and pub["longitude"] is not None
        ):
            business["geo"] = {
                "@type": "GeoCoordinates",
                "latitude": pub["latitude"],
                "longitude": pub["longitude"],
            }

        if pub["venue_url"]:
            business["url"] = pub["venue_url"]

        if pub["price_thb"] is not None:
            business["hasMenu"] = {
                "@type": "Menu",
                "hasMenuItem": {
                    "@type": "MenuItem",
                    "name": "Guinness Draught",
                    "offers": {
                        "@type": "Offer",
                        "price": pub["price_thb"],
                        "priceCurrency": "THB",
                    },
                },
            }

        items.append({
            "@type": "ListItem",
            "position": position,
            "item": business,
        })

    data = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": "Bangkok Guinness Pub List",
        "numberOfItems": len(items),
        "itemListElement": items,
    }

    json_ld = json.dumps(
        data,
        ensure_ascii=False,
        indent=2,
    )

    json_ld = json_ld.replace("<", "\\u003c")
    return f"""
  <script type="application/ld+json">
{json_ld}
  </script>
"""
def build_html(pubs):
    updated = datetime.now(
        ZoneInfo("Asia/Bangkok")
    ).date().isoformat()

    structured_data = build_structured_data(pubs)

    pub_blocks = "\n".join(
        build_pub_html(pub)
        for pub in sorted(
            pubs,
            key=lambda item: (item["name"] or "").lower()
        )
    )

    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">

  <title>Bangkok Guinness Pub List | Prices & Verification Dates | Pints of Bangkok</title>

  <meta
    name="description"
    content="Browse Bangkok pubs serving Guinness Draught, with pint prices, happy hour deals, nearby stations and price verification dates."
  >

  <meta name="robots" content="index, follow">

  <link rel="canonical" href="https://www.guinnessthailand.com/pubs.html">
  <link rel="alternate" type="application/json" href="/pubs.json" title="Pints of Bangkok pub data">

{structured_data}

  <style>
    body {{
      font-family: Arial, sans-serif;
      max-width: 900px;
      margin: 0 auto;
      padding: 24px;
      line-height: 1.5;
      color: #222;
    }}

    a {{
      color: inherit;
    }}

    header {{
      margin-bottom: 32px;
    }}

    .pub {{
      padding: 20px 0;
      border-top: 1px solid #ddd;
    }}

    .pub h2 {{
      margin: 0 0 12px;
    }}

    dl {{
      display: grid;
      grid-template-columns: minmax(150px, 220px) 1fr;
      gap: 6px 16px;
      margin: 0;
    }}

    dt {{
      font-weight: bold;
    }}

    dd {{
      margin: 0;
    }}

    .pub-links {{
      margin-bottom: 0;
    }}

    footer {{
      margin-top: 40px;
      padding-top: 20px;
      border-top: 1px solid #ddd;
      font-size: 0.9rem;
    }}

    @media (max-width: 600px) {{
      dl {{
        grid-template-columns: 1fr;
      }}

      dd {{
        margin-bottom: 8px;
      }}
    }}
  </style>
</head>

<body>

  <header>
    <p><a href="/">Pints of Bangkok</a></p>

    <h1>Bangkok Guinness Pub List</h1>

    <p>
      A directory of Bangkok venues tracked by Pints of Bangkok, including Guinness Draught prices, happy hour deals, nearby transport and price verification dates.
    </p>

    <p>
      <strong>{len(pubs)} pubs currently listed.</strong>
      Data last generated: {updated}.
    </p>
  </header>

  <main>
{pub_blocks}
  </main>

  <footer>
    <p>
      Prices may change at any time. Verification dates show when a listed
      price was most recently checked by Pints of Bangkok.
    </p>

    <p>
      <a href="/">Return to the interactive Pints of Bangkok map and rankings</a>
    </p>
  </footer>

</body>
</html>
"""


def main():
    request = urllib.request.Request(
        SHEET_URL,
        headers={"User-Agent": "Pints-of-Bangkok-pub-data/1.0"},
    )

    with urllib.request.urlopen(request, timeout=30) as response:
        rows = json.load(response)

    publish(rows)


def update_home_metadata(home, stats):
    base = "https://www.guinnessthailand.com/"
    org = base + "#organization"
    dataset = base + "#dataset"
    graph = {"@context": "https://schema.org", "@graph": [
        {"@type": "Organization", "@id": org, "name": "Pints of Bangkok",
         "url": base, "sameAs": ["https://www.instagram.com/pintsofbangkok/"]},
        {"@type": "WebSite", "@id": base + "#website", "name": "Pints of Bangkok",
         "url": base, "inLanguage": "en", "publisher": {"@id": org}},
        {"@type": "Dataset", "@id": dataset, "name": "Pints of Bangkok Guinness Price Dataset",
         "description": "Regular Guinness Draught prices, happy hour deals, venue locations and price verification dates for active tracked venues in Bangkok and surrounding areas.",
         "url": base + "pubs.html", "creator": {"@id": org}, "publisher": {"@id": org},
         "dateModified": stats["date_modified"], "isAccessibleForFree": True,
         "spatialCoverage": {"@type": "Place", "name": "Bangkok and surrounding areas, Thailand"},
         "variableMeasured": ["Regular Guinness Draught price (THB)", "Happy hour price (THB)", "Venue location", "Price verification date"],
         "distribution": [{"@type": "DataDownload", "name": name,
                           "encodingFormat": "application/json", "contentUrl": base + path}
                          for name, path in [("Venue data", "pubs.json"), ("Summary statistics", "stats.json"), ("Happy hour offers", "happy-hour.json")]]}
    ]}
    schema = '<script type="application/ld+json">\n' + json.dumps(graph, ensure_ascii=False, indent=2).replace("<", "\\u003c") + '\n</script>'
    for marker, content in [("DATA SCHEMA", schema)]:
        pattern = r'(<!-- BEGIN GENERATED ' + marker + r' -->).*?(<!-- END GENERATED ' + marker + r' -->)'
        home, count = re.subn(pattern, lambda m: m[1] + "\n" + content + "\n" + m[2], home, flags=re.S)
        if count != 1:
            raise ValueError(f"Missing or duplicate generated block: {marker}")
    return home


def build_happy_hours(pubs, generated):
    offers = []
    for pub in pubs:
        price = pub["happy_hour_price_thb"]
        if not price or price <= 0:
            continue
        special = pub["special"] or ""
        times = re.findall(r"(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)", special)
        start = end = None
        # Only extract a single unambiguous 24-hour range.
        if len(times) == 2 and not re.search(r"\b(?:am|pm)\b", special, re.I):
            start, end = [f"{int(h):02d}:{m}" for h, m in times]
        days = "daily" if re.search(r"\b(?:daily|every day|everyday)\b", special, re.I) and not re.search(r"\b(?:except|excluding|only|not)\b", special, re.I) else None
        saving = pub["price_thb"] - price
        offers.append({**pub, "start_time": start, "end_time": end,
                       "applicable_days": days, "saving_thb": saving,
                       "discount_percent": round(100 * saving / pub["price_thb"], 1)})
    offers.sort(key=lambda p: (p["happy_hour_price_thb"], p["name"].casefold()))
    return {"publisher": "Pints of Bangkok", "currency": "THB",
            "timezone": "Asia/Bangkok", "date_generated": generated,
            "source": "https://www.guinnessthailand.com/pubs.json",
            "radar_url": "https://www.guinnessthailand.com/happy-hour/",
            "methodology": "Active venues with positive regular and happy hour prices. Original special text governs days, times and conditions. Null schedule fields mean unspecified or not safely parsed; not a live availability feed. Price verification dates are venue-specific, not necessarily offer-specific.",
            "offer_count": len(offers), "offers": offers}


def build_enhanced_stats(pubs, happy, generated):
    """Add machine-readable summaries without changing existing statistics."""
    def venue_summary(pub):
        return {key: pub.get(key) for key in (
            "name", "area", "type", "price_thb", "price_verified",
            "venue_url", "google_maps_url",
        )}

    def restricted(pub):
        # The source currently identifies The British Club with "(members)"
        # in its name. Do not exclude ordinary bars offering member discounts.
        label = " ".join((pub.get("name") or "", pub.get("type") or ""))
        return bool(re.search(
            r"\(\s*members?\s*\)|\bmembers?[-\s]+only\b|"
            r"\bprivate\s+(?:members'?\s+)?club\b",
            label, re.I,
        ))

    def price_summary(group):
        if not group:
            return {"pub_count": 0, "cheapest_price_thb": None,
                    "most_expensive_price_thb": None,
                    "average_price_thb": None, "median_price_thb": None}
        prices = [pub["price_thb"] for pub in group]
        return {"pub_count": len(group), "cheapest_price_thb": min(prices),
                "most_expensive_price_thb": max(prices),
                "average_price_thb": math.floor(sum(prices) / len(prices) + 0.5),
                "median_price_thb": median(prices)}

    def cheapest(group, key, summarize):
        price = min((pub[key] for pub in group), default=None)
        return {"price_thb": price, "venues": [
            summarize(pub) for pub in sorted(
                (pub for pub in group if pub[key] == price),
                key=lambda pub: (pub["name"].casefold(), pub.get("area") or ""),
            )
        ]}

    excluded = [pub for pub in pubs if restricted(pub)]
    eligible = [pub for pub in pubs if not restricted(pub)]
    deals = [pub for pub in happy["offers"]
             if pub["saving_thb"] > 0 and not restricted(pub)]

    def offer_summary(pub):
        return {**venue_summary(pub), **{key: pub.get(key) for key in (
            "happy_hour_price_thb", "special", "start_time", "end_time",
            "applicable_days", "saving_thb",
        )}}

    areas = {}
    for pub in pubs:
        areas.setdefault(pub.get("area"), []).append(pub)
    by_area = [
        {"area": area, **price_summary(group)}
        for area, group in sorted(areas.items(),
                                  key=lambda item: (item[0] is None, (item[0] or "").casefold()))
    ]

    price_bands = []
    for low, high in [(0, 249), (250, 299), (300, 349),
                      (350, 399), (400, None)]:
        count = sum(low <= pub["price_thb"] and
                    (high is None or pub["price_thb"] <= high) for pub in pubs)
        price_bands.append({"min_price_thb": low, "max_price_thb": high,
                            "pub_count": count})

    today = datetime.strptime(generated, "%Y-%m-%d").date()
    ages = {"verified_0_30_days": 0, "verified_31_90_days": 0,
            "verified_over_90_days": 0, "missing_date": 0,
            "invalid_or_future_date": 0}
    dates = []
    for pub in pubs:
        raw = pub.get("price_verified")
        if not raw:
            ages["missing_date"] += 1
            continue
        try:
            if not re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
                raise ValueError("Expected ISO date")
            verified = datetime.strptime(raw, "%Y-%m-%d").date()
        except ValueError:
            ages["invalid_or_future_date"] += 1
            continue
        age = (today - verified).days
        if age < 0:
            ages["invalid_or_future_date"] += 1
            continue
        dates.append(verified)
        bucket = ("verified_0_30_days" if age <= 30 else
                  "verified_31_90_days" if age <= 90 else "verified_over_90_days")
        ages[bucket] += 1

    return {
        "stats_schema_version": 2,
        "city": "Bangkok",
        "country": "Thailand",
        "geographic_scope": "Bangkok and surrounding areas",
        "cheapest_excluding_members_only": {
            **cheapest(eligible, "price_thb", venue_summary),
            "eligible_pub_count": len(eligible),
            "excluded_venues": [venue_summary(pub) for pub in excluded],
            "methodology": "Excludes explicit membership-only or private-club labels in venue names or types. Public access is not independently verified; unlabelled restrictions may exist.",
        },
        "cheapest_happy_hour": {
            **cheapest(deals, "happy_hour_price_thb", offer_summary),
            "eligible_offer_count": len(deals),
            "source": "https://www.guinnessthailand.com/happy-hour.json",
            "methodology": "Lowest recorded happy hour price below regular price, excluding explicitly labelled members-only venues. Not a live availability claim; original special text governs conditions, including membership restrictions on offers. Verification dates refer to venue prices, not necessarily the offer.",
        },
        "area_statistics": by_area,
        "price_distribution": price_bands,
        "verification_freshness": {
            "as_of": generated,
            **ages,
            "oldest_valid_verification_date": min(dates).isoformat() if dates else None,
            "latest_valid_verification_date": max(dates).isoformat() if dates else None,
            "methodology": "Age of recorded venue price verification in Bangkok calendar days. Missing, invalid and future dates are not counted as verified.",
        },
    }


def publish(rows):
    pubs = [transform(row) for row in rows
            if text(row.get("name"))
            and (text(row.get("status")) or "").casefold() == "active"
            and (number(row.get("price"), integer=True) or 0) > 0]
    if not pubs:
        raise ValueError("No eligible pubs; refusing to overwrite public data")
    prices = [p["price_thb"] for p in pubs]
    stats = {
        "currency": "THB", "scope": "Active Bangkok venues with recorded regular Guinness Draught prices",
        "pub_count": len(pubs), "cheapest_price_thb": min(prices),
        "most_expensive_price_thb": max(prices),
        "price_gap_thb": max(prices) - min(prices),
        "average_price_thb": math.floor(sum(prices) / len(prices) + 0.5),
        "median_price_thb": median(prices),
        "source": "https://www.guinnessthailand.com/pubs.json",
    }
    generated = datetime.now(ZoneInfo("Asia/Bangkok")).date().isoformat()
    public_json = json.dumps(pubs, ensure_ascii=False, indent=2) + "\n"
    previous = {}
    if STATS_OUTPUT.exists():
        previous = json.loads(STATS_OUTPUT.read_text(encoding="utf-8"))
    unchanged = JSON_OUTPUT.exists() and JSON_OUTPUT.read_text(encoding="utf-8") == public_json
    modified = (previous.get("date_modified") if unchanged else None) or generated
    stats.update({"date_generated": generated, "date_modified": modified,
                  "publisher": "Pints of Bangkok",
                  "methodology": "Active venues with a positive recorded regular price; verification dates are venue-specific."})
    home = HOME_OUTPUT.read_text(encoding="utf-8")
    home = update_home_metadata(home, stats)
    for key, value in {"pubs": str(len(pubs)), "cheapest": f"฿{min(prices)}",
                       "expensive": f"฿{max(prices)}", "gap": f"฿{stats['price_gap_thb']}",
                       "average": f"฿{stats['average_price_thb']}"}.items():
        home, count = re.subn(r'(id="stat-' + key + r'">)[^<]*(</div>)',
                              lambda m: m[1] + value + m[2], home)
        if count != 1:
            raise ValueError(f"Missing or duplicate homepage statistic: {key}")
    directory = build_html(pubs)
    happy = build_happy_hours(pubs, generated)
    stats.update(build_enhanced_stats(pubs, happy, generated))
    for path, content in [(JSON_OUTPUT, json.dumps(pubs, ensure_ascii=False, indent=2) + "\n"),
                          (HAPPY_OUTPUT, json.dumps(happy, ensure_ascii=False, indent=2) + "\n"),
                          (STATS_OUTPUT, json.dumps(stats, ensure_ascii=False, indent=2) + "\n"),
                          (HTML_OUTPUT, directory), (HOME_OUTPUT, home)]:
        path.write_text(content, encoding="utf-8")
    print(f"Published {len(pubs)} active priced pubs")


if __name__ == "__main__":
    main()