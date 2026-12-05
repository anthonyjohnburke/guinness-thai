#!/usr/bin/env python3
"""Publish the seasonal Christmas guide as JSON without changing the website."""
import json
import re
import math
from datetime import datetime
from pathlib import Path
from urllib.parse import urljoin, urlparse
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
BASE = 'https://www.guinnessthailand.com/'
SOURCE = 'https://opensheet.elk.sh/1FENGaj61vr2_6BWbqnYL7k6lkANGIdcBpRciPQU3SOI/ChristmasDinners'
EVENT_DATE = '2026-12-25'
FIELDS = ('price_1_course', 'price_2_course', 'price_3_course', 'price_buffet', 'dinner_price', 'kids_price')

def text(v):
    return str(v).strip() if v is not None and str(v).strip() else None

def price(v):
    raw = text(v) or ''
    raw = re.sub(r'^฿\s*', '', raw).replace(',', '')
    if not re.fullmatch(r'\d+(?:\.\d+)?', raw):
        return None
    n = float(raw)
    return n if math.isfinite(n) and n > 0 else None

def coordinate(v, limit):
    try:
        n = float(v)
        return n if math.isfinite(n) and abs(n) <= limit else None
    except (TypeError, ValueError):
        return None

def url(v):
    if not text(v):
        return None
    result = urljoin(BASE, text(v))
    parsed = urlparse(result)
    return result if parsed.scheme in ('http', 'https') and parsed.netloc else None

def build(rows, today):
    if not isinstance(rows, list) or not all(isinstance(r, dict) for r in rows):
        raise ValueError('Unexpected Christmas sheet response')
    venues = []
    for r in rows:
        prices = {f + '_thb': price(r.get(f)) for f in FIELDS}
        if not text(r.get('name')) or not (text(r.get('dinner_price')) or any(prices[f + '_thb'] for f in FIELDS[:4])):
            continue
        draught = (text(r.get('guinness_draught')) or '').lower()
        venues.append({'name': text(r.get('name')), 'area': text(r.get('area')),
            'nearest_station': text(r.get('nearest_station')), **prices,
            'original_prices': {f: text(r.get(f)) for f in FIELDS},
            'price_options': text(r.get('price_options')), 'meal_summary': text(r.get('meal_summary')),
            'guinness_draught': {'yes': True, 'no': False}.get(draught),
            'menu_image_url': url(r.get('menu_image')), 'venue_url': url(r.get('link')),
            'latitude': coordinate(r.get('lat'), 90), 'longitude': coordinate(r.get('lon'), 180)})
    if not venues:
        raise ValueError('No eligible Christmas venues; preserving previous dataset')
    venues.sort(key=lambda r: r['name'].casefold())
    return {'publisher': 'Pints of Bangkok', 'event_date': EVENT_DATE, 'currency': 'THB',
        'timezone': 'Asia/Bangkok', 'date_generated': today, 'guide_url': BASE + 'christmas/',
        'source': SOURCE, 'venue_count': len(venues),
        'methodology': 'Seasonal 2026 guide. Prices per person as listed; null means unspecified or not safely parsed. Original prices and menu conditions govern. Not live booking availability. Generation date is not a menu verification date.',
        'venues': venues}

def main():
    today = datetime.now(ZoneInfo('Asia/Bangkok')).date().isoformat()
    if today > EVENT_DATE:
        print('Christmas 2026 has passed; retaining seasonal archive.')
        return
    with urlopen(Request(SOURCE, headers={'User-Agent': 'Pints-of-Bangkok-data/1.0'}), timeout=30) as response:
        data = build(json.load(response), today)
    output = ROOT / 'christmas.json'
    temp = output.with_suffix('.json.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2, allow_nan=False) + '\n', encoding='utf-8')
    temp.replace(output)
    print(f'Published {data["venue_count"]} Christmas venues')

if __name__ == '__main__':
    main()
