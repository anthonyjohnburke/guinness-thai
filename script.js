// Desktop-only adaptive promotions; mobile retains its existing toggle.
let desktopPromotionFilterActive = false;
let desktopPromotionsExpanded = false;
let desktopPromotionFrame = 0;
function scheduleDesktopPromotions() {
  if (desktopPromotionFrame) return;
  desktopPromotionFrame = requestAnimationFrame(() => {
    desktopPromotionFrame = 0;
    updateDesktopPromotions();
  });
}
function updateDesktopPromotions() {
  const container = document.getElementById("featured-promotions");
  const chart = document.getElementById("price-chart");
  if (!container || !chart) return;
  const cards = [...container.querySelectorAll(".featured-pub-layout")];
  let button = document.getElementById("desktop-promotions-toggle");
  if (!button) {
    button = document.createElement("button");
    button.id = "desktop-promotions-toggle";
    button.type = "button";
    button.hidden = true;
    button.setAttribute("aria-controls", "featured-promotions");
    container.after(button);
    button.addEventListener("click", () => {
      desktopPromotionsExpanded = !desktopPromotionsExpanded;
      scheduleDesktopPromotions();
    });
  }
  const active = matchMedia("(min-width: 901px)").matches && desktopPromotionFilterActive;
  cards.forEach(card => card.classList.remove("desktop-promotion-hidden"));
  button.hidden = true;
  if (!active || cards.length < 2) return;
  const note = chart.closest(".intro-col-wide")?.querySelector(".verification-note");
  const bottom = (note || chart).getBoundingClientRect().bottom;
  // Reserve room for the disclosure button when more cards remain.
  let visible = 1;
  for (let i = 1; i < cards.length; i++) {
    const reserve = i < cards.length - 1 ? 48 : 0;
    if (cards[i].getBoundingClientRect().bottom + reserve > bottom) break;
    visible = i + 1;
  }
  if (visible === cards.length) return;
  if (!desktopPromotionsExpanded) {
    cards.slice(visible).forEach(card => card.classList.add("desktop-promotion-hidden"));
  }
  button.hidden = false;
  button.textContent = desktopPromotionsExpanded ? "Show fewer promotions" : `Show more promotions (${cards.length - visible})`;
  button.setAttribute("aria-expanded", String(desktopPromotionsExpanded));
}
document.addEventListener("DOMContentLoaded", () => {
  const desktop = matchMedia("(min-width: 901px)");
  desktop.addEventListener("change", scheduleDesktopPromotions);
  window.addEventListener("resize", scheduleDesktopPromotions, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    const observer = new ResizeObserver(scheduleDesktopPromotions);
    ["price-chart", "happy-hour", "chart-controls"].forEach(id => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });
  }
  document.fonts?.ready.then(scheduleDesktopPromotions);
  scheduleDesktopPromotions();
});



const MAPBOX_TOKEN = 'pk.eyJ1IjoicGl4ZWxib3hlciIsImEiOiJjang5em4wdTAweWFwM3hwNzVjM2I3NXp0In0.E-H_WpzjNZcTm7_LtXaRhA';

let map = null;
let mapboxLoadingPromise = null;
let mapInitPromise = null;
let hoveredId = null;
let userMarker = null;
let activePopup = null;

/* ==========================================================
   Configuration
========================================================== */

const SHEET_URL = "https://opensheet.elk.sh/1FENGaj61vr2_6BWbqnYL7k6lkANGIdcBpRciPQU3SOI/Sheet1";
const PROMOTIONS_URL = "https://opensheet.elk.sh/1FENGaj61vr2_6BWbqnYL7k6lkANGIdcBpRciPQU3SOI/Promotions";
const SITE_MESSAGES_URL = "https://opensheet.elk.sh/1FENGaj61vr2_6BWbqnYL7k6lkANGIdcBpRciPQU3SOI/SiteMessages";
const FORM_ENDPOINT = "https://script.google.com/macros/s/AKfycbwYNGNwFHCLN934thYjzdlFnoJS6zFIvF31EVluSNu2fTpUGVxBsHfCSvXloPCqrv7s/exec";
const SUBMIT_COOLDOWN_MS = 30000;

const INITIAL_VIEW = {
  center: [100.5018, 13.7563],
  zoom: 11.2
};

/* ==========================================================
   Fallback Content
========================================================== */

const featuredPromotions = [
  {
    badge: "FEATURED",
    title: "Split The G Challenge",
    venue: "The Old English",
    venueUrl: "https://www.instagram.com/theoldenglishbangkok/",
    image: "SplitG.jpg",
    alt: "Split The G Challenge at The Old English",
    description: "Come down every Friday and take on the legendary Split The G Challenge.",
    link: "https://www.instagram.com/theoldenglishbangkok/",
    buttonText: "View Promotion",
    order: 1,
    active: true
  },

  {
    badge: "NEW",
    title: "Hunters Garden",
    venue: "Hunters Garden",
    venueUrl: "https://www.instagram.com/huntersgardenrestaurant/",
    image: "hunters_promote.jpg",
    alt: "Hunters Garden Guinness Promotion",
    description: "Guinness is now pouring. Drop by and take advantage of their latest Guinness promotion.",
    link: "https://www.instagram.com/huntersgardenrestaurant/",
    buttonText: "View Promotion",
    order: 2,
    active: true
  }
];

/* ==========================================================
   Static Content
========================================================== */

  const wisdoms = [
  "If you’ve crossed Sukhumvit for it, it better be a creamy one.",
  "That was an absolute creamer… if you know, you know.",
  "If the glass has bubbles on the side, questions must be asked.",
  "The first sip tells you everything.",
  "Some nights start with “just one creamy pint”… and somehow end on Soi Cowboy.",
  "Good things come to those who wait… especially in Bangkok traffic."
];

/* ==========================================================
   Utility Functions
========================================================== */

function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, function (m) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[m];
  });
}

function sanitizeURL(url) {
  if (!url) return "";
  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
    return "";
  } catch {
    return "";
  }
}

function renderFeaturedPromotions() {
  const container = document.getElementById("featured-promotions");

  if (!container) return;

  container.classList.toggle("has-multiple-promotions", featuredPromotions.length > 1);
  const toggle = document.getElementById("toggle-promotions-btn");
  if (toggle) toggle.hidden = featuredPromotions.length <= 1;

  container.innerHTML = featuredPromotions.map((promo, index) => `
    <div class="featured-pub-layout">

      <button
        class="featured-pub-image-btn"
        type="button"
        data-promo="${index}"
      >
        <img
  src="${promo.image}"
  alt="${promo.alt}"
  class="featured-pub-img"
  loading="lazy"
  decoding="async"
>
      </button>

  <div class="featured-pub-copy">

  <div class="promo-header">

    <div class="promo-badge">
      ${promo.badge}
    </div>

    <h3 class="promo-title">
      ${promo.title}
    </h3>

  </div>

  <p class="intro-small">
  ${promo.description}
  <a
    href="${promo.venueUrl}"
    target="_blank"
    rel="noopener noreferrer"
    class="promo-inline-link"
  >
    › ${promo.venue}
  </a>
</p>

</div>

    </div>
  `).join("");
  scheduleDesktopPromotions();
}

async function loadFeaturedPromotions() {

  try {
    const response = await fetch(PROMOTIONS_URL);

    if (!response.ok) {
      throw new Error("Failed to load promotions");
    }

    const rows = await response.json();

    const sheetPromotions = rows
      .filter(row =>
        String(row.Active || "").trim().toLowerCase() === "true"
      )
      .map(row => ({
        badge: String(row.Badge || "").trim(),
        title: String(row.Title || "").trim(),
        venue: String(row.Venue || "").trim(),
        venueUrl: String(row["Venue URL"] || "").trim(),
        image: String(row.Image || "").trim(),
        alt: `${row.Title || "Guinness promotion"} at ${row.Venue || "a Bangkok pub"}`,
        description: String(row.Description || "").trim(),
        link: String(row.Link || row["Venue URL"] || "").trim(),
        buttonText: "View Promotion",
        order: Number(row.Order) || 999,
        active: true
      }))
      .filter(promo => promo.title && promo.image)
      .sort((a, b) => a.order - b.order);

    if (sheetPromotions.length === 0) {
      throw new Error("No active promotions found");
    }

    featuredPromotions.splice(
      0,
      featuredPromotions.length,
      ...sheetPromotions
    );

    renderFeaturedPromotions();

  } catch (error) {
    console.warn("Using fallback promotions:", error);
  }
}

function runWhenIdle(callback, timeout = 2000) {
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(callback, { timeout });
  } else {
    window.setTimeout(callback, 1200);
  }
}

function loadMapboxLibrary() {
  if (window.mapboxgl) {
    return Promise.resolve(window.mapboxgl);
  }

  if (mapboxLoadingPromise) {
    return mapboxLoadingPromise;
  }

mapboxLoadingPromise = new Promise((resolve, reject) => {

  if (!document.querySelector('link[href*="mapbox-gl.css"]')) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://api.mapbox.com/mapbox-gl-js/v3.21.0/mapbox-gl.css";
    document.head.appendChild(link);
  }

  const script = document.createElement("script");

    script.src = "https://api.mapbox.com/mapbox-gl-js/v3.21.0/mapbox-gl.js";
    script.async = true;

    script.onload = () => {
      mapboxgl.accessToken = MAPBOX_TOKEN;
      resolve(mapboxgl);
    };

    script.onerror = () => {
      mapboxLoadingPromise = null;
      reject(new Error("Mapbox failed to load"));
    };

    document.head.appendChild(script);
  });

  return mapboxLoadingPromise;
}

async function loadSiteMessage() {

  try {
    const response = await fetch(SITE_MESSAGES_URL);

    if (!response.ok) {
      throw new Error("Failed to load site message");
    }

    const rows = await response.json();

    const row = rows.find(r =>
      String(r.Active || "").trim().toLowerCase() === "true"
    );

    if (!row) return;

    const titleEl = document.getElementById("site-message-title");
    const textEl = document.getElementById("site-message-text");
    const linkEl = document.getElementById("site-message-link");

    if (titleEl) {
      titleEl.textContent = row.Title || "";
    }

    if (textEl) {
      textEl.textContent = row.Text || "";
    }

   const linkText = String(row["Link Text"] || "").trim();
const linkUrl = sanitizeURL(
  String(row["Link URL"] || "").trim()
);

if (linkEl) {
  linkEl.textContent = "";
  linkEl.removeAttribute("href");
  linkEl.style.display = "none";

  if (linkText && linkUrl) {
    linkEl.textContent = linkText;
    linkEl.href = linkUrl;
    linkEl.style.display = "inline-flex";
  }
}

  } catch (err) {
    console.warn("Using fallback site message", err);
  }

}

function setRandomWisdom() {
  const el = document.getElementById("wisdom-text");
  if (!el) return;

  el.classList.add("fade-out");

  setTimeout(() => {
    const random = wisdoms[Math.floor(Math.random() * wisdoms.length)];
    el.textContent = random;
    el.classList.remove("fade-out");
  }, 400);
}

function trackEvent(name, params = {}) {
  try {
    if (typeof gtag === "function") {
      gtag('event', name, params);
    }
  } catch (err) {
    console.warn("Analytics tracking skipped:", err);
  }
}

function animateCount(id, endValue, prefix = "", duration = 1200) {
  const el = document.getElementById(id);
  if (!el) return;

  const startTime = performance.now();

  function update(now) {
    const progress = Math.min((now - startTime) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = Math.round(endValue * eased);

    el.textContent = `${prefix}${current}`;

    if (progress < 1) {
      requestAnimationFrame(update);
    } else {
      el.textContent = `${prefix}${endValue}`;
    }
  }

  requestAnimationFrame(update);
}

function scrollToMap() {
  const mapSection = document.getElementById("map-section");
  if (!mapSection) return;

  mapSection.scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function isFresh(dateStr) {
  if (!dateStr) return false;

  const updated = new Date(dateStr);
  const now = new Date();

  const diffDays = (now - updated) / (1000 * 60 * 60 * 24);

  return diffDays <= 20;
}

function updateLastUpdatedDate(pubs) {
  const updatedEl = document.getElementById("last-updated");
  if (!updatedEl) return;

  const dates = pubs
    .map(pub => pub.last_updated)
    .filter(Boolean)
    .map(date => new Date(date))
    .filter(date => !isNaN(date));

  if (dates.length === 0) {
    updatedEl.textContent = "Prices last updated: Recently";
    return;
  }

  const latest = new Date(Math.max(...dates));

  updatedEl.textContent =
    "Prices last updated: " +
    latest.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
}

function formatDate(dateStr) {
  if (!dateStr) return "Unknown";

  const date = new Date(dateStr);

  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function highlightChartPub(pubName) {
   document.querySelectorAll('.bar-row').forEach(row => {
   row.classList.remove('is-highlighted');
      });

   const target = Array.from(document.querySelectorAll('.bar-row'))
   .find(row => row.dataset.pubName === pubName);

   if (target) {
   target.classList.add('is-highlighted');
   }
}

function keepPopupInView(popup) {
  if (!popup) return;

  setTimeout(() => {
    const popupEl = popup.getElement();
    const mapEl = map.getContainer();

    if (!popupEl || !mapEl) return;

    const popupRect = popupEl.getBoundingClientRect();
    const mapRect = mapEl.getBoundingClientRect();

    const padding = window.innerWidth <= 768 ? 24 : 40;

    let offsetX = 0;
    let offsetY = 0;

    if (popupRect.left < mapRect.left + padding) {
      offsetX = popupRect.left - mapRect.left - padding;
    }

    if (popupRect.right > mapRect.right - padding) {
      offsetX = popupRect.right - mapRect.right + padding;
    }

    if (popupRect.top < mapRect.top + padding) {
      offsetY = popupRect.top - mapRect.top - padding;
    }

    if (popupRect.bottom > mapRect.bottom - padding) {
      offsetY = popupRect.bottom - mapRect.bottom + padding;
    }

    if (offsetX || offsetY) {
      map.panBy([offsetX, offsetY], {
        duration: 450,
        easing: t => t
      });
    }
  }, 80);
}

function buildPopupHTML(pub, safeLink) {
  return `
  <div class="popup-card modern">

    <div class="popup-header">
      ${pub.type ? `<div class="popup-meta">${escapeHTML(pub.type)}</div>` : ""}
      <div class="popup-title-text">${escapeHTML(pub.name || "")}</div>
    </div>

    <div class="popup-body">

      ${pub.price ? `
        <div class="popup-row price-row">
          <span class="popup-label">GUINNESS</span>
          <span class="price-divider"></span>
          <span class="popup-value">฿${escapeHTML(pub.price)}</span>
        </div>
      ` : `
        <div class="popup-row">
          <span class="popup-label">Guinness</span>
          <span class="popup-value">Under investigation</span>
        </div>
      `}

     ${pub.happy_hour_price && String(pub.happy_hour_price).toLowerCase() !== "n/a" ? `
  <div class="popup-row price-row happy-row">
    <span class="popup-label popup-label-happy">HAPPY HOUR</span>
    <span class="price-divider price-divider-happy"></span>
    <span class="popup-value popup-value-happy">
      ฿${escapeHTML(pub.happy_hour_price)}
    </span>
  </div>
` : ""}

      ${pub.special ? `
        <div class="popup-row popup-special">
          <div class="popup-special-label">★</div>
          <div class="popup-special-text">${escapeHTML(pub.special)}</div>
        </div>
      ` : ""}

     ${pub.nearest_station ? `
<div class="popup-row popup-nearest">

  <div class="popup-nearest-label">
    NEAREST<br>STATION
  </div>

  <div class="popup-nearest-text">
    ${escapeHTML(pub.nearest_station)}
    ${pub.station_distance ? `<br><span class="popup-nearest-distance">${
      Number(pub.station_distance) >= 1000
        ? (Number(pub.station_distance) / 1000).toFixed(1) + " km"
        : Number(pub.station_distance) + " m"
    }</span>` : ""}
  </div>

</div>
` : ""}

    </div>

    <div class="popup-actions">
      ${safeLink
        ? `<a href="${safeLink}" target="_blank" rel="noopener noreferrer" data-pub-link="${escapeHTML(pub.name || 'unknown')}">View Pub →</a>`
        : ""}

     ${pub.google_maps_link
  ? `<a href="${sanitizeURL(pub.google_maps_link)}" target="_blank" rel="noopener noreferrer">Google Maps</a>`
  : (pub.lat && pub.lon)
    ? `<a href="https://www.google.com/maps?q=${pub.lat},${pub.lon}" target="_blank" rel="noopener noreferrer">Google Maps</a>`
    : ""}
    </div>

  </div>
`;
}

function buildAreaFilters(pubs, allPricedPubs, zoomToArea) {
  const areaStrip = document.getElementById("area-filter-strip");

  if (!areaStrip) return;

  const areaCounts = {};

  pubs.forEach(pub => {
    if (!pub.area) return;

    const area = pub.area.trim();
    if (!area) return;

    areaCounts[area] = (areaCounts[area] || 0) + 1;
  });

  const areaLimit = window.innerWidth <= 768 ? 11 : 8;

  const topAreas = Object.entries(areaCounts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, areaLimit);

  topAreas.forEach(([area, count]) => {
    const btn = document.createElement("button");
    btn.className = "area-pill";
    btn.dataset.area = area;
    btn.textContent = `${area} ${count}`;
    areaStrip.appendChild(btn);
  });

  areaStrip.addEventListener("click", (e) => {
    const btn = e.target.closest(".area-pill");
    if (!btn) return;

    const area = btn.dataset.area;

    areaStrip.querySelectorAll(".area-pill").forEach(p =>
      p.classList.remove("active")
    );

    btn.classList.add("active");

    const filtered = area === "all"
      ? allPricedPubs
      : allPricedPubs.filter(
          p => p.area && p.area.trim() === area
        );

zoomToArea(filtered);

    // Mobile only: bring the map into view after selecting an area
    if (window.innerWidth <= 768) {
      scrollToMap();
    }
  });
}

function buildPubSearch(pubs, zoomToPub) {

  const pubSearch = document.getElementById("pub-search");
  const pubSearchResults = document.getElementById("pub-search-results");

  if (!pubSearch || !pubSearchResults) return;

  pubSearch.addEventListener("input", () => {

    const term = pubSearch.value.trim().toLowerCase();

    pubSearchResults.innerHTML = "";

    if (term.length < 2) {
      pubSearchResults.hidden = true;
      return;
    }

    const matches = pubs
      .filter(pub => {

        const name = (pub.name || "").toLowerCase();
        const area = (pub.area || "").toLowerCase();
        const station = (pub.nearest_station || "").toLowerCase();

        return (
          name.includes(term) ||
          area.includes(term) ||
          station.includes(term)
        );

      })
      .slice(0, 8);

    if (matches.length === 0) {
      pubSearchResults.hidden = true;
      return;
    }

    matches.forEach(pub => {

      const button = document.createElement("button");
      button.type = "button";
      button.className = "pub-search-result";

      button.innerHTML = `
        <span>${escapeHTML(pub.name)}</span>
        <span class="pub-search-result-area">
          ${escapeHTML(pub.area || "")}
        </span>
      `;

      button.addEventListener("click", () => {

        pubSearch.value = pub.name;
        pubSearchResults.hidden = true;

        highlightChartPub(pub.name);
        zoomToPub(pub.name, pubs);

      });

      pubSearchResults.appendChild(button);

    });

    pubSearchResults.hidden = false;

  });

}

function ensureMapInitialized(pubs) {
  if (mapInitPromise) {
    return mapInitPromise;
  }

  if (map) {
    return Promise.resolve(map);
  }

  mapInitPromise = loadMapboxLibrary().then(() => {
    const loading = document.getElementById("map-loading");
    if (loading) loading.remove();

    const mobileLoadButton = document.getElementById("mobile-load-map");
    if (mobileLoadButton) mobileLoadButton.remove();

const bounds = new mapboxgl.LngLatBounds();
let validCount = 0;

const geojson = {
  type: "FeatureCollection",
  features: pubs
    .filter(p => p.lat && p.lon)
    .map((p, i) => {
      const lat = parseFloat(p.lat);
      const lon = parseFloat(p.lon);

      if (isNaN(lat) || isNaN(lon)) return null;

      validCount++;
      bounds.extend([lon, lat]);

      return {
        type: "Feature",
        id: `${p.name}-${i}`,
        geometry: {
          type: "Point",
          coordinates: [lon, lat]
        },
        properties: p
      };
    })
    .filter(Boolean)
};

    const initialBounds = window.innerWidth > 768 && validCount > 1;

    map = new mapboxgl.Map({
      container: "map",
      style: "mapbox://styles/pixelboxer/cmo3us6sr000t01qz331vbdbh",
      center: INITIAL_VIEW.center,
      zoom: INITIAL_VIEW.zoom,
      ...(initialBounds ? { bounds, fitBoundsOptions: { padding: 80, maxZoom: 15 } } : {}),
      projection: "mercator"
    });

     // Desktop: prevent accidental map zoom while scrolling the page
if (window.innerWidth > 768) {
  map.scrollZoom.disable();

  const mapEl = document.getElementById("map");

  if (mapEl) {
    mapEl.addEventListener("click", () => {
      map.scrollZoom.enable();
    }, { once: true });
  }
}

// Mobile: keep map locked until user chooses to explore it
if (window.innerWidth <= 768) {
  map.dragPan.disable();
  map.touchZoomRotate.disableRotation();

  const unlockBtn = document.getElementById("map-unlock-btn");
  const hint = document.querySelector(".map-mobile-hint");

  if (unlockBtn) {
    unlockBtn.addEventListener("click", () => {
      map.dragPan.enable();
      map.touchZoomRotate.enable();

      unlockBtn.style.display = "none";

      if (hint) {
        hint.style.opacity = 0;

        setTimeout(() => {
          hint.style.display = "none";
        }, 400);
      }
    });
  }
}

 map.addControl(
  new mapboxgl.NavigationControl({ showCompass: false }),
  "top-right"
);

class ResetControl {
  onAdd(mapInstance) {
    this.map = mapInstance;
    this.container = document.createElement("div");
    this.container.className = "mapboxgl-ctrl mapboxgl-ctrl-group";

    const button = document.createElement("button");
    button.className = "mapboxgl-ctrl-icon";
    button.type = "button";
    button.title = "Reset view";

    button.innerHTML = `
      <svg viewBox="0 0 24 24"
           width="18"
           height="18"
           fill="none"
           stroke="currentColor"
           stroke-width="2"
           stroke-linecap="round"
           stroke-linejoin="round">
        <path d="M3 10.5L12 3l9 7.5"></path>
        <path d="M5 10v10h14V10"></path>
      </svg>
    `;

    button.onclick = () => {
      if (activePopup) {
        activePopup.remove();
        activePopup = null;
      }

      map.easeTo({
        center: INITIAL_VIEW.center,
        zoom: INITIAL_VIEW.zoom,
        duration: 800
      });
    };

    this.container.appendChild(button);
    return this.container;
  }

  onRemove() {
    this.container.parentNode.removeChild(this.container);
    this.map = undefined;
  }
}

map.addControl(new ResetControl(), "top-right");

        const addPubLayer = () => {
      if (map.getSource('pubs')) return;

      map.addSource('pubs', {
        type: 'geojson',
        data: geojson
      });

      map.addLayer({
  id: 'pubs-layer',
  type: 'symbol',
  source: 'pubs',
  layout: {
    'icon-image': 'pint-icon',
    'icon-size': 0.8,
    'icon-anchor': 'bottom',
    'icon-offset': [0, 6],
    'icon-allow-overlap': true
  },
  paint: {
    'icon-opacity': [
      'case',
      ['boolean', ['feature-state', 'hover'], false],
      1,
      0.7
    ]
  }
});

      map.on('mousemove', 'pubs-layer', (e) => {
  map.getCanvas().style.cursor = 'pointer';

  if (e.features.length > 0) {
    if (hoveredId === e.features[0].id) return;
    if (hoveredId !== null) {
      map.setFeatureState(
        { source: 'pubs', id: hoveredId },
        { hover: false }
      );
    }

    hoveredId = e.features[0].id;

    map.setFeatureState(
      { source: 'pubs', id: hoveredId },
      { hover: true }
    );
  }
});

map.on('mouseleave', 'pubs-layer', () => {
  map.getCanvas().style.cursor = '';

  if (hoveredId !== null) {
    map.setFeatureState(
      { source: 'pubs', id: hoveredId },
      { hover: false }
    );
  }

  hoveredId = null;
});

map.on('click', 'pubs-layer', (e) => {
  const feature = e.features && e.features[0];
  if (!feature) return;

  const p = feature.properties;
  const safeLink = sanitizeURL(p.link);
  const html = buildPopupHTML(p, safeLink);

  const coordinates = feature.geometry.coordinates.slice();

  // CLOSE if same pub clicked again
  if (
    activePopup &&
    activePopup.pubName === p.name
  ) {
    activePopup.remove();
    activePopup = null;
    return;
  }

  // Close existing popup
  if (activePopup) {
    activePopup.remove();
    activePopup = null;
  }

  const popup = new mapboxgl.Popup({
  offset: window.innerWidth <= 768
    ? {
        bottom: [0, -12]
      }
    : 18,
    closeButton: true,
    closeOnClick: true,
    maxWidth: "320px"
  });

  popup.pubName = p.name;

  if (window.innerWidth <= 768) {

    map.easeTo({
      center: coordinates,
      zoom: Math.max(map.getZoom(), 14),
      duration: 350,
      padding: {
  top: 90,
  bottom: 160,
  left: 28,
  right: 28
}
    });

    setTimeout(() => {
      popup
  .setLngLat(coordinates)
  .setHTML(html)
  .addTo(map);

activePopup = popup;

keepPopupInView(activePopup);
    }, 220);

  } else {

    popup
  .setLngLat(coordinates)
  .setHTML(html)
  .addTo(map);

activePopup = popup;

keepPopupInView(activePopup);
  }

  popup.on("close", () => {
    activePopup = null;
  });

  trackEvent("popup_open", {
    pub_name: p.name || "unknown"
  });
});

      if (!initialBounds && validCount > 1) {
        map.fitBounds(bounds, { padding: 80, maxZoom: 15 });
      }
    };

    const loadIcon = () => {
      if (map.hasImage('pint-icon')) {
        addPubLayer();
        return;
      }

      map.loadImage('/pint-glass1.png', (err, img) => {
        if (err || !img) {
          console.error("Icon failed", err);
          return;
        }

        if (!map.hasImage('pint-icon')) {
          map.addImage('pint-icon', img);
        }

        addPubLayer();
      });
    };

if (map.loaded()) {
  loadIcon();
} else {
  map.once('load', loadIcon);
}

return map;
  }).catch(err => {
    mapInitPromise = null;
    throw err;
  });

  return mapInitPromise;
}

// Promotions are below the chart. Load their content after initial rendering.
runWhenIdle(() => {
  renderFeaturedPromotions();
  loadFeaturedPromotions();
  loadSiteMessage();
});

fetch(SHEET_URL)
  .then(res => {
    if (!res.ok) throw new Error("Failed to load pub data");
    return res.json();
  })

.then(pubs => {
  window.allPubs = pubs;

  const allPricedPubs = pubs
  .filter(p => p.price && !isNaN(parseFloat(p.price)))
  .map(p => ({
    name: p.name,
    area: p.area,
    nearest_station: p.nearest_station,
    lat: p.lat,
    lon: p.lon,
    google_maps_link: p.google_maps_link,
    price: parseFloat(p.price),
    last_updated: p.last_updated
  }));

async function zoomToPub(pubName, allPubs) {
   const targetPub = allPubs.find(p => p.name === pubName && p.lat && p.lon);
      if (!targetPub) return;

      const lat = parseFloat(targetPub.lat);
      const lon = parseFloat(targetPub.lon);
      if (isNaN(lat) || isNaN(lon)) return;

      const safeLink = sanitizeURL(targetPub.link);
      const html = buildPopupHTML(targetPub, safeLink);

     scrollToMap();

try {
  await ensureMapInitialized(allPubs);
} catch (err) {
  console.error("Map failed to load:", err);
  return;
}

setTimeout(() => {
        map.easeTo({
          center: [lon, lat],
          zoom: 15,
          duration: 900
        });

       setTimeout(() => {
  if (activePopup) {
    activePopup.remove();
  }

  activePopup = new mapboxgl.Popup({ offset: 10 });

  activePopup
  .setLngLat([lon, lat])
  .setHTML(html)
  .addTo(map);

keepPopupInView(activePopup);

}, 700);
      }, 150);
    }
async function zoomToArea(filteredPubs) {
  try {
    await ensureMapInitialized(pubs);
  } catch (err) {
    console.error("Map failed to load:", err);
    return;
  }

  const areaBounds = new mapboxgl.LngLatBounds();
  let count = 0;

  filteredPubs.forEach(p => {
    if (!p.lat || !p.lon) return;

    const lat = parseFloat(p.lat);
    const lon = parseFloat(p.lon);

    if (isNaN(lat) || isNaN(lon)) return;

    areaBounds.extend([lon, lat]);
    count++;
  });

  if (count > 0) {
    map.fitBounds(areaBounds, {
      padding: 90,
      maxZoom: 15,
      duration: 800
    });
  }
}

buildAreaFilters(pubs, allPricedPubs, zoomToArea);
buildPubSearch(pubs, zoomToPub);

const nearbyBtn = document.getElementById("find-nearby-btn");
const radiusSelect = document.getElementById("radius-select");

if (nearbyBtn) {
  nearbyBtn.addEventListener("click", () => {
    const btn = nearbyBtn;
    btn.textContent = "Finding best pint…";
    btn.disabled = true;

    const radiusValue = radiusSelect ? radiusSelect.value : "3";

    findNearestCheapest(pubs, zoomToPub, radiusValue);

    setTimeout(() => {
      btn.textContent = "Find nearby pubs";
      btn.disabled = false;
    }, 3000);
  });
}

  const chart = document.getElementById("price-chart");
  const happyList = document.getElementById("happy-list");

  happyList.innerHTML = "";

  updateLastUpdatedDate(pubs);

  const pricedPubs = pubs
  .filter(p => p.price && !isNaN(parseFloat(p.price)))
  .map(p => ({
    name: p.name,
    area: p.area,
    lat: p.lat,
    lon: p.lon,
    google_maps_link: p.google_maps_link,
    price: parseFloat(p.price),
    last_updated: p.last_updated
  }))
  .sort((a, b) => a.price - b.price);

    if (!pricedPubs.length) {
      document.getElementById("chart-loading-controls")?.remove();
      chart.removeAttribute("aria-busy");
      chart.innerHTML = '<div class="chart-error">No pint prices available right now.</div>';
      document.getElementById("toggle-chart-btn").hidden = true;
    }
    if (pricedPubs.length > 0) {
      const max = Math.max(...pricedPubs.map(p => p.price));
      const min = Math.min(...pricedPubs.map(p => p.price));
      const gap = max - min;
      const avg = Math.round(
        pricedPubs.reduce((sum, p) => sum + p.price, 0) / pricedPubs.length
      );

      animateCount("stat-pubs", pricedPubs.length, "", 1000);
      animateCount("stat-cheapest", min, "฿", 1200);
      animateCount("stat-expensive", max, "฿", 1400);
      animateCount("stat-gap", gap, "฿", 1600);
      animateCount("stat-average", avg, "฿", 1800);

      const didYouKnowEl = document.getElementById("did-you-know-text");
      if (didYouKnowEl) {
        const underDeal = Math.max(avg - 40, min);
        const over400Count = pricedPubs.filter(p => p.price >= 400).length;

        const facts = [
          `The average pint in Bangkok is <strong>฿${avg}</strong>… so anything under ฿${underDeal} is a proper deal`,
          `The price gap between the cheapest and most expensive pint is <strong>฿${gap}</strong>.`,
          `The ideal Guinness head is roughly 12% of the pint height. We take these matters seriously.`,
          `You can still find a pint for <strong>฿${min}</strong> if you know where to look.`,
          over400Count > 0
            ? `<strong>${over400Count}</strong> pub${over400Count === 1 ? "" : "s"} now charge ฿400 or more for a pint 👀`
            : `No pub has crossed ฿400 yet… which feels like a small win.`
        ];

        let factIndex = 0;
        didYouKnowEl.innerHTML = facts[factIndex];

        setInterval(() => {
          didYouKnowEl.style.opacity = 0;
          setTimeout(() => {
            factIndex = (factIndex + 1) % facts.length;
            didYouKnowEl.innerHTML = facts[factIndex];
            didYouKnowEl.style.opacity = 1;
          }, 400);
        }, 5000);
      }

      const cheapestPub = pricedPubs[0];
      const mostExpensivePub = pricedPubs[pricedPubs.length - 1];

      const cheapestCard = document.getElementById("stat-cheapest")?.closest(".stat-card");
      const expensiveCard = document.getElementById("stat-expensive")?.closest(".stat-card");

      if (cheapestCard && cheapestPub) {
        cheapestCard.classList.add("is-clickable");

        cheapestCard.addEventListener("click", () => {
          highlightChartPub(cheapestPub.name);
          zoomToPub(cheapestPub.name, pubs);
          trackEvent("stat_cheapest_click", { pub_name: cheapestPub.name });
        });
      }

      if (expensiveCard && mostExpensivePub) {
        expensiveCard.classList.add("is-clickable");

        expensiveCard.addEventListener("click", () => {
          highlightChartPub(mostExpensivePub.name);
          zoomToPub(mostExpensivePub.name, pubs);
          trackEvent("stat_most_expensive_click", { pub_name: mostExpensivePub.name });
        });
      }

    const controls = document.getElementById("chart-controls");
    const search = document.getElementById("chart-search");
    const areas = document.getElementById("chart-areas");
    const count = document.getElementById("chart-count");
    const toggleChartBtn = document.getElementById("toggle-chart-btn");
    const mobileChart = window.matchMedia("(max-width: 768px)");
    let selectedArea = null, selectedPub = null, expanded = false, tooltipTimeout;
    const searchWrap = document.createElement("div");
    searchWrap.className = "chart-search-wrap";
    search.before(searchWrap);
    searchWrap.appendChild(search);
    const suggestions = document.createElement("div");
    suggestions.id = "chart-search-suggestions";
    suggestions.className = "chart-search-suggestions";
    suggestions.setAttribute("role", "listbox");
    suggestions.hidden = true;
    searchWrap.appendChild(suggestions);
    search.setAttribute("role", "combobox");
    search.setAttribute("aria-autocomplete", "list");
    search.setAttribute("aria-controls", suggestions.id);
    search.setAttribute("aria-expanded", "false");
    search.setAttribute("autocomplete", "off");
    let matches = [], activeIndex = -1;
    const inArea = p => selectedArea === null || String(p.area || "").trim() === selectedArea;
    const matchesQuery = (p,q) => [p.name,p.area,p.nearest_station].some(v => String(v || "").toLowerCase().includes(q));
    function closeSuggestions() {
      suggestions.hidden = true;
      search.setAttribute("aria-expanded", "false");
      search.removeAttribute("aria-activedescendant");
      activeIndex = -1;
    }
    function chooseSuggestion(pub) {
      selectedPub = pub;
      search.value = pub.name;
      expanded = false;
      closeSuggestions();
      renderChart();
    }
    function updateSuggestions() {
      closeSuggestions();
      suggestions.replaceChildren();
      const q = search.value.trim().toLowerCase();
      if (q.length < 2 || selectedPub) return;
      const rank = p => { const n = String(p.name || "").toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : 2; };
      matches = pricedPubs.filter(p => inArea(p) && matchesQuery(p,q)).sort((a,b) => rank(a)-rank(b) || a.name.localeCompare(b.name)).slice(0,5);
      matches.forEach((pub,i) => {
        const option = document.createElement("div");
        option.id = `chart-suggestion-${i}`;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        const name = document.createElement("span"); name.textContent = pub.name;
        const area = document.createElement("small"); area.textContent = pub.area || "";
        option.append(name,area);
        option.addEventListener("mousedown", e => e.preventDefault());
        option.addEventListener("click", () => chooseSuggestion(pub));
        suggestions.appendChild(option);
      });
      suggestions.hidden = !matches.length;
      search.setAttribute("aria-expanded", String(!!matches.length));
    }
    search.addEventListener("keydown", e => {
      if (e.key === "Escape" || e.key === "Tab") { closeSuggestions(); return; }
      if (suggestions.hidden && e.key === "ArrowDown") updateSuggestions();
      if (suggestions.hidden) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        activeIndex = (activeIndex < 0 ? (e.key === "ArrowDown" ? 0 : matches.length-1) : (activeIndex + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length);
        [...suggestions.children].forEach((el,i) => el.setAttribute("aria-selected", String(i === activeIndex)));
        search.setAttribute("aria-activedescendant", suggestions.children[activeIndex].id);
        suggestions.children[activeIndex].scrollIntoView({block:"nearest"});
      } else if (e.key === "Enter" && activeIndex >= 0) {
        e.preventDefault(); chooseSuggestion(matches[activeIndex]);
      }
    });
    search.addEventListener("focus", updateSuggestions);
    search.addEventListener("blur", () => { setTimeout(() => { if (!searchWrap.contains(document.activeElement)) closeSuggestions(); }, 180); });
    document.addEventListener("pointerdown", e => { if (!searchWrap.contains(e.target)) closeSuggestions(); });
    const chartAreaCounts = new Map();
    pricedPubs.forEach(p => {
      const area = String(p.area || "").trim();
      if (area) chartAreaCounts.set(area, (chartAreaCounts.get(area) || 0) + 1);
    });
    const areaNames = [...chartAreaCounts.keys()].sort((a,b) => chartAreaCounts.get(b) - chartAreaCounts.get(a) || a.localeCompare(b));
    [null, ...areaNames].forEach(area => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = area === null ? "All" : `${area} ${chartAreaCounts.get(area)}`;
      btn.addEventListener("click", () => { selectedArea = area; selectedPub = null; closeSuggestions(); if (area === null) search.value = ""; expanded = false; renderChart(); });
      areas.appendChild(btn);
    });
    function renderChart() {
      const q = search.value.trim().toLowerCase();
      const active = !!q || selectedArea !== null;
      desktopPromotionFilterActive = active;
      desktopPromotionsExpanded = false;
      scheduleDesktopPromotions();
      const visible = pricedPubs.filter(p => inArea(p) && (selectedPub ? p === selectedPub : matchesQuery(p,q)));
      visible.sort((a,b)=>a.price-b.price);
      count.textContent = `${visible.length} of ${pricedPubs.length} pubs`;
      [...areas.children].forEach((btn,i)=>btn.setAttribute("aria-pressed",String([null,...areaNames][i] === selectedArea)));
      const collapsed = mobileChart.matches && !active && !expanded;
      chart.classList.toggle("is-collapsed",collapsed);
      toggleChartBtn.hidden = !mobileChart.matches || active || visible.length <= 10;
      toggleChartBtn.textContent = collapsed ? "See full Guinness ranking" : "Show fewer prices";
      toggleChartBtn.setAttribute("aria-expanded",String(!collapsed));
      chart.innerHTML = `<div class="chart-key">Longer bar = better value — <span class="highlight">less baht, more Guinness</span></div>`;
      if (!visible.length) chart.insertAdjacentHTML("beforeend", '<p class="chart-empty">No matching pubs found.</p>');
      visible.forEach((pub, i) => {
        let width;
        if (max === min) {
          width = 100;
        } else {
          width = ((max - pub.price) / (max - min)) * 100;
        }

        const row = document.createElement("div");
        row.className = "bar-row";
        row.dataset.pubName = pub.name;

      row.innerHTML = `
  <div class="bar-label clickable" data-pub="${escapeHTML(pub.name)}">
  <span class="bar-rank">${i + 1}.</span>
  ${escapeHTML(pub.name)}
  ${pub.area ? `<span class="bar-area"> ${escapeHTML(pub.area)}</span>` : ""}
</div>

  <div class="bar-bottom">
    <div class="bar-wrap">
      <div class="bar"
           style="width:${width}%"
           title="Verified ${formatDate(pub.last_updated)}">
      </div>
    </div>
   <div class="bar-price"
     title="Verified ${formatDate(pub.last_updated)}">
  ฿${pub.price}
  <span class="fresh-dot${isFresh(pub.last_updated) ? '' : ' stale-dot'}" aria-hidden="true"></span>
</div>
  </div>
`;
        chart.appendChild(row);

const priceEl = row.querySelector(".bar-price");

priceEl.addEventListener("click", (e) => {
  const tooltip = document.getElementById("tooltip");

  clearTimeout(tooltipTimeout);

  const x = e.touches ? e.touches[0].clientX : e.clientX;
  const y = e.touches ? e.touches[0].clientY : e.clientY;

  tooltip.textContent = `Verified ${formatDate(pub.last_updated)}`;
  tooltip.style.opacity = "1";

  const maxX = window.innerWidth - 120;
  const maxY = window.innerHeight - 40;

  tooltip.style.left = Math.min(x + 10, maxX) + "px";
  tooltip.style.top = Math.min(Math.max(y - 40, 10), maxY) + "px";

  tooltipTimeout = setTimeout(() => {
    tooltip.style.opacity = "0";
  }, 1000);
});

      });

      chart.querySelectorAll('.bar-label.clickable').forEach(el => {
        el.addEventListener('click', () => {
          const name = el.dataset.pub;
          highlightChartPub(name);
          zoomToPub(name, pubs);
          trackEvent("chart_pub_click", { pub_name: name });
        });
      });

    }
    search.addEventListener("input",()=>{selectedPub=null;expanded=false;renderChart();updateSuggestions();});
    toggleChartBtn.addEventListener("click",()=>{expanded=!expanded;renderChart();});
    mobileChart.addEventListener("change",()=>renderChart());
    controls.hidden=false;
    renderChart();
    document.getElementById("chart-loading-controls")?.remove();
    chart.removeAttribute("aria-busy");

      document.querySelectorAll(".mobile-list-toggle").forEach(button => {
  button.addEventListener("click", () => {
    const targetId = button.dataset.target;
    const target = document.getElementById(targetId);

    if (!target) return;

    target.classList.toggle("is-open");

    if (targetId === "cheap-list") {
      button.textContent = target.classList.contains("is-open")
        ? "Hide cheap ranking"
        : "Show cheap ranking";
    }

    if (targetId === "happy-list") {
      const open = target.classList.contains("is-open");
      button.textContent = open ? "Hide Happy Hour Deals" : "Show Happy Hour Deals";
      button.setAttribute("aria-expanded", String(open));
    }

  });
});

      const featuredBtn = document.getElementById("toggle-featured-btn");
const featuredText = document.getElementById("featured-text");

if (window.innerWidth <= 768 && featuredBtn && featuredText) {

  featuredBtn.addEventListener("click", () => {

    featuredText.classList.toggle("collapsed");

    featuredBtn.textContent =
      featuredText.classList.contains("collapsed")
        ? "Read more"
        : "Show less";

  });

}

    const cheapList = document.getElementById("cheap-list");

    if (cheapList && pricedPubs.length > 0) {
      const mostExpensivePrice = pricedPubs[pricedPubs.length - 1].price;

const medals = ["🥇", "🥈", "🥉"];

let lastPrice = null;
let medalIndex = -1;

const cheapestFive = pricedPubs.slice(0, 5).map(pub => {
  if (pub.price !== lastPrice) {
    medalIndex++;
    lastPrice = pub.price;
  }

 return {
  name: pub.name,
  area: pub.area,
  lat: pub.lat,
  lon: pub.lon,
  google_maps_link: pub.google_maps_link,
  price: pub.price,
  saving: mostExpensivePrice - pub.price,
  savingPct: Math.round(((mostExpensivePrice - pub.price) / mostExpensivePrice) * 100),
  medal: medals[medalIndex] || `${medalIndex + 1}.`
};
});

      cheapList.innerHTML = "";

      cheapestFive.forEach((pub, i) => {
        const rank = pub.medal;

        const row = document.createElement("div");
        row.className = "happy-item";
        row.style.animationDelay = `${150 + i * 120}ms`;

        row.innerHTML = `
          <div class="happy-name">
  <span class="happy-rank">${rank}</span>

  <div class="pub-info">
    <div class="pub-name">${escapeHTML(pub.name)}</div>
    <div class="pub-meta">
     ${pub.area ? escapeHTML(pub.area) : ""}
${pub.area && (pub.google_maps_link || (pub.lat && pub.lon)) ? " • " : ""}
${pub.google_maps_link ? `
  <a href="${sanitizeURL(pub.google_maps_link)}"
     target="_blank"
     rel="noopener noreferrer">
    View map
  </a>
` : pub.lat && pub.lon ? `
  <a href="https://www.google.com/maps?q=${pub.lat},${pub.lon}"
     target="_blank"
     rel="noopener noreferrer">
    View map
  </a>
` : ""}
    </div>
  </div>
</div>
         <div class="happy-prices stacked compact">
  <div class="price-line">
  <span class="label">Price:</span>
    <span class="value gold">฿${pub.price}</span>
  </div>

  <div class="price-line saving">
 <span class="value green cheap-save-line">
  Save ฿${pub.saving} (${pub.savingPct}%) vs ฿${mostExpensivePrice}
</span>
</div>
</div>
        `;

        cheapList.appendChild(row);
      });
    }

initHappyHourRadarData(pubs);
   const happyPubs = pubs
  .filter(p =>
    p.happy_hour_price &&
    String(p.happy_hour_price).toLowerCase() !== "n/a" &&
    p.price &&
    !isNaN(parseFloat(p.price))
  )
  .map((p, i) => {
    const hh = parseFloat(p.happy_hour_price);
    const full = parseFloat(p.price);
    const savingPct = full > 0 ? Math.round(((full - hh) / full) * 100) : 0;

   return {
  name: p.name,
  area: p.area,
  lat: p.lat,
  lon: p.lon,
  google_maps_link: p.google_maps_link,
  happyPrice: hh,
  fullPrice: full,
  savingPct: savingPct
};
  })
      .filter(p => !isNaN(p.happyPrice) && !isNaN(p.fullPrice))
      .sort((a, b) => a.happyPrice - b.happyPrice)
      .slice(0, 5);

 const medals = ["🥇", "🥈", "🥉"];

let lastHappyPrice = null;
let happyMedalIndex = -1;

happyPubs.forEach((pub, i) => {
  if (pub.happyPrice !== lastHappyPrice) {
    happyMedalIndex++;
    lastHappyPrice = pub.happyPrice;
  }

  const rank = medals[happyMedalIndex] || `${happyMedalIndex + 1}.`;
  const savingAmount = pub.fullPrice - pub.happyPrice;

      const row = document.createElement("div");
      row.className = "happy-item";
      row.style.animationDelay = `${150 + i * 120}ms`;

      row.innerHTML = `
  <div class="happy-name">
    <span class="happy-rank">${rank}</span>

    <div class="pub-info">
      <div class="pub-name">${escapeHTML(pub.name)}</div>
      <div class="pub-meta">
        ${pub.area ? escapeHTML(pub.area) : ""}
${pub.area && (pub.google_maps_link || (pub.lat && pub.lon)) ? " • " : ""}
${pub.google_maps_link ? `
  <a href="${sanitizeURL(pub.google_maps_link)}"
     target="_blank"
     rel="noopener noreferrer">
    View map
  </a>
` : pub.lat && pub.lon ? `
  <a href="https://www.google.com/maps?q=${pub.lat},${pub.lon}"
     target="_blank"
     rel="noopener noreferrer">
    View map
  </a>
` : ""}
      </div>
    </div>
  </div>

  <div class="happy-prices stacked compact">
    <div class="price-line">
      <span class="label">Happy Hour:</span>
      <span class="value gold">฿${pub.happyPrice}</span>
    </div>

   <div class="price-line saving">
  <span class="value green">
    Save ฿${savingAmount} (${pub.savingPct}%)
  </span>
</div>
</div>
`;

happyList.appendChild(row);
    });

    }

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (window.innerWidth > 768) {
          runWhenIdle(() => {
            ensureMapInitialized(pubs).catch(err => {
              console.error("Map failed to load:", err);
            });
          }, 2500);
        } else {
          const loadButton = document.getElementById("mobile-load-map");
          if (loadButton) {
            loadButton.addEventListener("click", async () => {
              loadButton.disabled = true;
              loadButton.textContent = "Loading map…";
              try {
  await ensureMapInitialized(pubs);
  loadButton.remove();

  // Reveal area filters after the map loads.
  const areaFilters = document.getElementById("area-filter-strip");
  if (areaFilters) {
    areaFilters.classList.add("map-filters-visible");
  }

  // Bring the map into view.
  scrollToMap();

} catch (err) {
                console.error("Map failed to load:", err);
                loadButton.disabled = false;
                loadButton.textContent = "Try Loading Map Again";
              }
            }, { once: false });
          }
        }
      });
    });

  })
  .catch(err => {
    console.error(err);
    const chart = document.getElementById("price-chart");
    document.getElementById("chart-loading-controls")?.remove();
    const toggle = document.getElementById("toggle-chart-btn");
    if (toggle) toggle.hidden = true;
    if (chart) {
      chart.removeAttribute("aria-busy");
      chart.innerHTML = `<div class="chart-error">Could not load pub data right now.</div>`;
    }
  });

document.addEventListener("click", (e) => {
  const link = e.target.closest("[data-pub-link]");
  if (!link) return;

  trackEvent("pub_link_click", {
    pub_name: link.getAttribute("data-pub-link") || "unknown"
  });
});

function canSubmitAgain() {
  const lastSubmit = localStorage.getItem("last_pub_submit");
  if (!lastSubmit) return true;
  return (Date.now() - Number(lastSubmit)) > SUBMIT_COOLDOWN_MS;
}

function markSubmitTime() {
  localStorage.setItem("last_pub_submit", String(Date.now()));
}

function submitAnswer() {
  const input = document.getElementById("response");
  const hp = document.getElementById("website");
  const btn = document.getElementById("submit-btn");

  if (hp.value !== "") return;

  const val = input.value.trim();

  if (!val) {
    alert("Please enter a suggestion!");
    trackEvent("pub_submit_invalid", { reason: "empty" });
    return;
  }

  if (val.length < 3) {
    alert("Please enter a slightly longer suggestion.");
    trackEvent("pub_submit_invalid", { reason: "too_short" });
    return;
  }

  if (!canSubmitAgain()) {
    alert("Please wait a little before submitting again.");
    trackEvent("pub_submit_invalid", { reason: "cooldown" });
    return;
  }

  btn.disabled = true;

  fetch(FORM_ENDPOINT, {
    method: "POST",
    mode: "no-cors",
    headers: {
      "Content-Type": "text/plain;charset=utf-8"
    },
    body: JSON.stringify({ suggestion: val })
  })
  .then(() => {
    alert("Go raibh maith agat!");
    input.value = "";
    markSubmitTime();
    trackEvent("pub_submit", { form_name: "suggest_pub" });
  })
  .catch(() => {
    alert("Something went wrong. Please try again.");
    trackEvent("pub_submit_error", { form_name: "suggest_pub" });
  })
  .finally(() => {
    setTimeout(() => {
      btn.disabled = false;
    }, 1500);
  });
}

window.addEventListener("scroll", () => {
  const topBar = document.getElementById("top-bar");
  if (!topBar) return;

  const scrolled = window.scrollY > 30;

  topBar.classList.toggle("is-scrolled", scrolled);
  document.body.classList.toggle("header-scrolled", scrolled);
});

function typeWriter(el, text, speed = 35) {
  let i = 0;
  el.textContent = "";

  function type() {
    if (i < text.length) {
      el.textContent += text.charAt(i);
      i++;
      setTimeout(type, speed);
    } else {
      // 👇 start cursor AFTER typing finishes
      el.classList.add("cursor-active");
    }
  }

  type();
}
 window.addEventListener("load", () => {
  const el = document.getElementById("question");
  if (!el) return;

  const text = el.getAttribute("data-text");

  if (window.innerWidth <= 768) {
    el.textContent = text;
    return;
  }

  runWhenIdle(() => {
    typeWriter(el, text, 28);
  });
});

  function findNearestCheapest(pubs, zoomToPub, radiusValue = "3") {
  if (!navigator.geolocation) {
    alert("Geolocation not supported");
    return;
  }

navigator.geolocation.getCurrentPosition(async position => {
   const userLat = position.coords.latitude;
    const userLon = position.coords.longitude;
   window.userLocation = {
  lat: userLat,
  lon: userLon
};

try {
  await ensureMapInitialized(pubs);
} catch (err) {
  console.error("Map failed to load:", err);
  return;
}

if (userMarker) {
  userMarker.remove();
}

userMarker = new mapboxgl.Marker({ color: "#ffffff" })
  .setLngLat([userLon, userLat])
  .addTo(map);

processNearest(userLat, userLon, pubs, zoomToPub, radiusValue);
  }, () => {
    alert("Location access was denied. Please allow location access in your browser settings, or search the map manually.");
  });
}

  function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371; // km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;

  const a =
    Math.sin(dLat/2) * Math.sin(dLat/2) +
    Math.cos(lat1 * Math.PI/180) *
    Math.cos(lat2 * Math.PI/180) *
    Math.sin(dLon/2) * Math.sin(dLon/2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

 function processNearest(userLat, userLon, pubs, zoomToPub, radiusValue) {

  const allWithDistance = pubs
    .filter(p => p.lat && p.lon && p.price)
    .map(p => ({
      ...p,
      distance: getDistance(userLat, userLon, parseFloat(p.lat), parseFloat(p.lon))
    }));

let candidates;

if (radiusValue === "all") {
  candidates = allWithDistance;
} else {
  const radiusKm = Number(radiusValue);
  const nearby = allWithDistance.filter(p => p.distance <= radiusKm);

  candidates = nearby.length > 0 ? nearby : allWithDistance;
}
  const isInBangkok = allWithDistance.some(p => p.distance < 20);

  candidates.sort((a, b) => a.price - b.price);
  const best = candidates[0];

  const didYouKnowEl = document.getElementById("did-you-know-text");

  if (didYouKnowEl) {
    if (!isInBangkok) {
      didYouKnowEl.innerHTML = `
        Looks like you're outside Bangkok — showing the best-value option available.<br>
        Best option: <strong>${best.name}</strong> — ฿${best.price} (${best.distance.toFixed(1)}km away)
      `;
    } else {
      const label = radiusValue === "all"
  ? "Best pint in Bangkok"
  : `Best pint within ${radiusValue}km`;

didYouKnowEl.innerHTML = `
  ${label}: <strong>${best.name}</strong> — ฿${best.price} (${best.distance.toFixed(1)}km away)
`;
    }
  }

  zoomToPub(best.name, pubs);
highlightChartPub(best.name);
   const row = Array.from(document.querySelectorAll('.bar-row'))
  .find(r => r.dataset.pubName === best.name);
if (row) {
  row.scrollIntoView({ behavior: "smooth", block: "center" });
}
 }

runWhenIdle(() => {
  setRandomWisdom();
  setInterval(setRandomWisdom, 6000);
});

document.addEventListener("click", (e) => {
  if (!e.target.closest(".bar-price")) {
    const tooltip = document.getElementById("tooltip");
    if (tooltip) tooltip.style.opacity = "0";
  }
});

    const contactLink = document.getElementById("contact-link");
    if (contactLink) {
      const parts = ["pintsofbangkok", "gmail", "com"];
      const email = parts[0] + "@" + parts[1] + "." + parts[2];

      contactLink.href = `mailto:${email}?subject=Guinness Bangkok Update`;
    }

document.addEventListener("DOMContentLoaded", () => {
  const submitBtn = document.getElementById("submit-btn");
  if (submitBtn) {
    submitBtn.addEventListener("click", submitAnswer);
  }
});

const posterBtn = document.getElementById("globe-poster-btn");
const posterLightbox = document.getElementById("poster-lightbox");
const posterClose = document.getElementById("poster-close");

document.addEventListener("click", (e) => {

  const btn = e.target.closest(".featured-pub-image-btn");
  if (!btn) return;

  const index = Number(btn.dataset.promo);
  const promo = featuredPromotions[index];

  if (!promo) return;

  const modalImg = posterLightbox.querySelector("img");
  const modalLink = posterLightbox.querySelector("a");

  if (modalImg) {
    modalImg.src = promo.image;
    modalImg.alt = promo.alt;
  }

  if (modalLink) {
    modalLink.href = promo.link;
  }

  posterLightbox.classList.add("is-open");
});

if (posterClose && posterLightbox) {
  posterClose.addEventListener("click", () => {
    posterLightbox.classList.remove("is-open");
  });
}

if (posterLightbox) {
  posterLightbox.addEventListener("click", (e) => {
    if (e.target === posterLightbox) {
      posterLightbox.classList.remove("is-open");
    }
  });
}

  document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && posterLightbox) {
    posterLightbox.classList.remove("is-open");
  }
});

function initHappyHourRadarShell() {
  const banner = document.getElementById("hh-radar-banner");
  const panel = document.getElementById("hh-radar-panel");
  const openBtn = document.getElementById("hh-radar-open");
  const closeBtn = document.getElementById("hh-radar-close");
  const backdrop = document.getElementById("hh-radar-backdrop");

  if (!banner || !panel) return;

  const navBtn = document.getElementById("nav-radar");
  function openRadar() {
  panel.setAttribute("aria-hidden", "false");
  navBtn?.setAttribute("aria-expanded", "true");
  panel.classList.add("is-open");
  document.body.style.overflow = "hidden";

  if (
    !window.userLocation &&
    navigator.geolocation
  ) {
    navigator.geolocation.getCurrentPosition(
      position => {
        window.userLocation = {
          lat: position.coords.latitude,
          lon: position.coords.longitude
        };

        if (window.allPubs) {
          initHappyHourRadarData(window.allPubs);
        }
      },
      () => {
        // user declined location
      }
    );
  }
}

  function closeRadar() {
    panel.setAttribute("aria-hidden", "true");
    navBtn?.setAttribute("aria-expanded", "false");
    panel.classList.remove("is-open");
    document.body.style.overflow = "";
  }

  openBtn?.addEventListener("click", openRadar);
  navBtn?.addEventListener("click", openRadar);
  if (new URLSearchParams(location.search).get("radar") === "1") openRadar();
  closeBtn?.addEventListener("click", closeRadar);
  backdrop?.addEventListener("click", closeRadar);
}

document.addEventListener("DOMContentLoaded", initHappyHourRadarShell);


document.addEventListener("DOMContentLoaded", () => {
  // Show Christmas even if the pub data fails to load.
  setTimeout(() => {
    document.querySelector(".floating-banner-group")
      ?.classList.add("banners-ready");
  }, 4000);
});


document.addEventListener("DOMContentLoaded", () => {
  const banner = document.getElementById("hh-radar-banner");
  if (!banner) return;

 setTimeout(() => {
  banner.classList.add("attention");

  setTimeout(() => {
    banner.classList.remove("attention");
  }, 800);
}, 2500);
  });

function initHappyHourRadarData(pubs) {
const resultsEl = document.getElementById("hh-radar-results");
const titleEl = document.getElementById("hh-radar-title");
const subtitleEl = document.querySelector("#hh-radar-open small");
const sortTabs = document.getElementById("hh-radar-sort-tabs");
const summaryEl = document.getElementById("hh-radar-summary");
let radarSort = window.hhRadarSort || "nearest";

if (!resultsEl) return;

  const statusOrder = {
  "Ending Soon": 0,
  "Live": 1,
  "Starting Soon": 2
};

  const now = new Date(
  new Date().toLocaleString("en-US", {
    timeZone: "Asia/Bangkok"
  })
);

  function parseHappyHourTimes(text) {
    if (!text) return null;

    const match = String(text).match(
  /(\d{1,2}):(\d{2}).*?(\d{1,2}):(\d{2})/
);
    if (!match) return null;

    const start = new Date(now);
    start.setHours(Number(match[1]), Number(match[2]), 0, 0);

    const end = new Date(now);
    end.setHours(Number(match[3]), Number(match[4]), 0, 0);

    return { start, end };
  }

  function formatRemaining(ms) {
    const mins = Math.max(0, Math.round(ms / 60000));
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    if (h && m) return `${h}h ${m}m`;
    if (h) return `${h}h`;
    return `${m}m`;
  }



function formatClockShort(date) {
  return formatClock(date).replace(" ", "");
}

  function formatClock(date) {
  return date.toLocaleTimeString("en-US", {
    timeZone: "Asia/Bangkok",
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  })
  .toLowerCase()
  .replace(":00", "");
}

  const happyHours = pubs
   .filter(pub =>
  pub.happy_hour_price &&
  parseHappyHourTimes(pub.special)
)
    .map(pub => {
      const times = parseHappyHourTimes(pub.special);
      if (!times) return null;

      const saving =
  Number(pub.price) - Number(pub.happy_hour_price);

const savingPct =
  Math.round((saving / Number(pub.price)) * 100);

      let status = "Later";
let statusText = "";
let statusShortText = "";

     if (now >= times.start && now <= times.end) {
  const remaining = times.end - now;

  if (remaining <= 60 * 60 * 1000) {
  status = "Ending Soon";
  statusText =
    `Ends at ${formatClock(times.end)} ` +
    `(${formatRemaining(remaining)})`;

  statusShortText =
    `Ends ${formatClockShort(times.end)} ` +
    `(${formatRemaining(remaining)})`;
} else {
  status = "Live";
  statusText =
    `Ends at ${formatClock(times.end)} ` +
    `(${formatRemaining(remaining)})`;

  statusShortText =
    `Ends ${formatClockShort(times.end)} ` +
    `(${formatRemaining(remaining)})`;
}

} else if (
  now < times.start &&
  (times.start - now) <= 60 * 60 * 1000
) {
  status = "Starting Soon";
  statusText =
  `Starts at ${formatClock(times.start)} ` +
  `(${formatRemaining(times.start - now)})`;

statusShortText =
  `Starts ${formatClockShort(times.start)} ` +
  `(${formatRemaining(times.start - now)})`;

} else if (now < times.start) {
  status = "Later";
  statusText = `Starts later today`;

} else {
  status = "Ended";
  statusText = "Ended today";
}

      return {
  name: pub.name,
  area: pub.area,
  price: pub.happy_hour_price,
  originalPrice: pub.price,
  saving,
  savingPct,
  google_maps_link: pub.google_maps_link,
  status,
statusText,
statusShortText,
lat: pub.lat,
  lon: pub.lon,
  distance:
    pub.lat &&
    pub.lon &&
    window.userLocation
      ? getDistance(
          window.userLocation.lat,
          window.userLocation.lon,
          parseFloat(pub.lat),
          parseFloat(pub.lon)
        )
      : null,
        remainingMs: times.end - now,
happyDurationMs: times.end - times.start
};
    })
    .filter(Boolean)
.filter(pub =>
  pub.status === "Live" ||
  pub.status === "Ending Soon" ||
  pub.status === "Starting Soon"
);

  const liveCount =
  happyHours.filter(pub =>
    pub.status === "Live" ||
    pub.status === "Ending Soon"
  ).length;

  const startingSoonCount =
  happyHours.filter(pub => pub.status === "Starting Soon").length;

  const endingSoonCount =
  happyHours.filter(pub => pub.status === "Ending Soon").length;

if (summaryEl) {
  summaryEl.innerHTML = `
    <div class="radar-stat radar-stat-live"><strong>${liveCount}</strong><span>Live now</span></div>
    <div class="radar-stat"><strong>${startingSoonCount}</strong><span>Starting &lt;1h</span></div>
    <div class="radar-stat radar-stat-ending"><strong>${endingSoonCount}</strong><span>Ending &lt;1h</span></div>
  `;
}

  const banner = document.getElementById("hh-radar-banner");


if (banner) {
  if (liveCount === 0 && startingSoonCount === 0) {
    banner.classList.add("is-hidden");
  } else {
    banner.classList.remove("is-hidden");
  }
}

// Reveal both mobile banners only after the Radar's
// initial visibility has been determined.
document.querySelector(".floating-banner-group")
  ?.classList.add("banners-ready");


  if (titleEl && subtitleEl) {
  if (liveCount > 0) {
    titleEl.textContent =
      `${liveCount} Guinness Happy Hours Live Right Now`;

    subtitleEl.textContent =
      "Discover today's best Guinness deals";

  } else if (startingSoonCount > 0) {
    titleEl.textContent =
      `${startingSoonCount} Guinness Happy Hours Starting Soon`;

    subtitleEl.textContent =
      "Tap to see upcoming deals";
  }
}
function sortHappyHours(list) {

  // Longest Remaining
  if (radarSort === "longest") {
    return [...list]
      .filter(pub =>
        pub.status === "Live" ||
        pub.status === "Ending Soon"
      )
      .sort((a, b) => b.remainingMs - a.remainingMs);
  }

  // Ending Soon
  if (radarSort === "ending") {
    return [...list]
      .filter(pub =>
        pub.status === "Live" ||
        pub.status === "Ending Soon"
      )
      .sort((a, b) => a.remainingMs - b.remainingMs);
  }

  // Cheapest
  if (radarSort === "cheapest") {
    return [...list].sort(
      (a, b) => Number(a.price) - Number(b.price)
    );
  }

  // Nearest (default)
  return [...list].sort((a, b) => {
    if (a.distance == null && b.distance == null) {
      return Number(a.price) - Number(b.price);
    }

    if (a.distance == null) return 1;
    if (b.distance == null) return -1;

    return a.distance - b.distance;
  });
}

function renderHappyHours() {
  const sortedHappyHours = sortHappyHours(happyHours);

  resultsEl.innerHTML = sortedHappyHours.map((pub, index) => `

    <div
  class="hh-radar-row"
  data-pub="${escapeHTML(pub.name)}"
>
      <span>${index + 1}</span>
     <span>
  <div class="radar-pub-name">
    ${escapeHTML(pub.name)}
  </div>

  <div class="radar-pub-meta">
    ${escapeHTML(pub.area || "")}
    ${
      pub.google_maps_link
        ? ` • <a
              href="${sanitizeURL(pub.google_maps_link)}"
              target="_blank"
              class="radar-map-link"
            >View map</a>`
        : ""
    }
  </div>
</span>

<span>
  <div class="radar-price">
    ฿${escapeHTML(pub.price)}
  </div>

<div class="radar-saving radar-saving-desktop">
  Original: ฿${escapeHTML(pub.originalPrice)} • Save ฿${pub.saving}
</div>

<div class="radar-saving radar-saving-mobile">
  Save ฿${pub.saving} (${pub.savingPct}%)
</div>

</span>

  <span class="radar-status-cell">
  ${
    pub.status === "Ending Soon"
      ? `<div class="radar-status-ending">Ending Soon</div>`
      : pub.status === "Live"
      ? `<div class="radar-status-live">Live</div>`
      : `<div class="radar-status-starting">Starting Soon</div>`
  }

  <div class="radar-status-text">
    ${escapeHTML(pub.statusText)}
  </div>

<div class="radar-mobile-status-line">
  <strong>${escapeHTML(pub.status)}</strong>
  <span>•</span>
  <span>${escapeHTML(pub.statusShortText)}</span>

  ${
    Number.isFinite(pub.distance)
? `<span class="radar-mobile-distance">• ${pub.distance.toFixed(1)} km away</span>`      : ""
  }
</div>
</span>


      <span>
  ${
    pub.distance != null
  ? `${pub.distance.toFixed(1)} km`
  : "Distance unavailable"
  }
</span>
    </div>
  `).join("");
}

renderHappyHours();

if (sortTabs) {
  sortTabs.querySelectorAll("button").forEach(button => {

    button.classList.toggle(
      "active",
      button.dataset.sort === radarSort
    );

    button.addEventListener("click", () => {
      radarSort = button.dataset.sort;
      window.hhRadarSort = radarSort;

      sortTabs.querySelectorAll("button")
        .forEach(btn => btn.classList.remove("active"));

      button.classList.add("active");

      renderHappyHours();
    });
  });
}
}


/* ==========================================================
   CHRISTMAS BANNER + HAPPY HOUR RADAR VISIBILITY
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {
  const mapSection = document.getElementById("map-section");
  const radarBanner = document.getElementById("hh-radar-banner");
  const christmasBanner = document.getElementById("christmas-banner");

  if (!mapSection || !christmasBanner) return;

  let promotionFrame = null;
  function scheduleMapPromotions() {
    if (promotionFrame !== null) return;
    promotionFrame = requestAnimationFrame(() => {
      promotionFrame = null;
      updateMapPromotions();
    });
  }

  function updateMapPromotions() {

    // Desktop retains original map-based visibility.
    // Mobile: show both banners within the first 30% of scrollable page distance.
    // Scrolling back up restores them using the existing CSS fade transition.
    const isMobile = window.matchMedia("(max-width: 768px)").matches;
    let mapVisible;
    if (isMobile) {
      const scrollableHeight = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      mapVisible = scrollableHeight === 0 || window.scrollY <= scrollableHeight * 0.30;
    } else {
      const mapRect = mapSection.getBoundingClientRect();
      const header = document.getElementById("top-bar");
      const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
      mapVisible = mapRect.bottom > headerBottom && mapRect.top < window.innerHeight;
    }

    document.body.classList.toggle(
      "map-out-of-view",
      !mapVisible
    );

    // Move Christmas into the Radar's position when
    // no live or upcoming happy hours are displayed.
    const radarVisible =
      radarBanner &&
      !radarBanner.classList.contains("is-hidden");

    document.body.classList.toggle(
      "radar-not-visible",
      !radarVisible
    );
  }

  updateMapPromotions();

  window.addEventListener(
    "scroll",
    scheduleMapPromotions,
    { passive: true }
  );

  window.addEventListener(
    "resize",
    scheduleMapPromotions,
    { passive: true }
  );

  // Respond automatically when the Radar appears or disappears.
  if (radarBanner && typeof MutationObserver !== "undefined") {
    new MutationObserver(scheduleMapPromotions).observe(
      radarBanner,
      {
        attributes: true,
        attributeFilter: ["class"]
      }
    );
  }

  // Optional analytics for the Christmas guide.
  christmasBanner.addEventListener("click", () => {
    if (typeof trackEvent === "function") {
      trackEvent("christmas_banner_click", {
        location: "map"
      });
    }
  });
});


/* ==========================================================
   CHRISTMAS BANNER — MATCH HAPPY HOUR RADAR
   ========================================================== */

document.addEventListener("DOMContentLoaded", () => {
  const radar = document.getElementById("hh-radar-banner");
  const christmas = document.getElementById("christmas-banner");

  if (!christmas) return;


function positionChristmasBanner() {

  // Leave mobile and tablet positioning to CSS.
  if (window.innerWidth <= 900) {
    christmas.style.top = "";
    return;
  }

  const radarVisible =
    radar &&
    !radar.classList.contains("is-hidden") &&
    getComputedStyle(radar).display !== "none";

  if (!radarVisible) {
    // Christmas takes Radar's position when hidden.
    christmas.style.top =
      document.body.classList.contains("header-scrolled")
        ? "82px"
        : "132px";
    return;
  }

  // Calculate from Radar's fixed position and height,
  // avoiding movement during scrolling animations.
  const radarTop =
    document.body.classList.contains("header-scrolled")
      ? 82
      : 132;

  christmas.style.top =
    `${radarTop + radar.offsetHeight + 10}px`;
}


  positionChristmasBanner();

  window.addEventListener("scroll", positionChristmasBanner, {
    passive: true
  });

  window.addEventListener("resize", positionChristmasBanner, {
    passive: true
  });

  // Reposition whenever Radar appears or disappears.
  if (radar && typeof MutationObserver !== "undefined") {
    new MutationObserver(positionChristmasBanner).observe(radar, {
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  // Match Radar's subtle attention animation.
  setTimeout(() => {
    if (document.body.classList.contains("map-out-of-view")) {
      return;
    }

    christmas.classList.add("attention");

    setTimeout(() => {
      christmas.classList.remove("attention");
    }, 800);

  }, 3500);
});
/* STAGE 2: mobile-only expandable information panels. */
document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".mobile-collapse-toggle").forEach(button => {
    button.addEventListener("click", () => {
      const section = button.closest(".mobile-collapse");
      const expanded = section.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(expanded));
      if (expanded && window.matchMedia("(max-width: 768px)").matches) {
        requestAnimationFrame(() => {
          if (!section.classList.contains("is-open")) return;
          const header = document.getElementById("top-bar");
          const top = Math.max(0, header?.getBoundingClientRect().bottom || 0) + 12;
          const banners = document.querySelector(".floating-banner-group");
          const bannerRect = banners?.getBoundingClientRect();
          const bannerStyle = banners && getComputedStyle(banners);
          const bottom = bannerRect && bannerStyle.visibility !== "hidden" && Number(bannerStyle.opacity) > 0 && bannerRect.height > 0
            ? Math.min(window.innerHeight, bannerRect.top) - 12 : window.innerHeight - 12;
          const rect = section.getBoundingClientRect();
          const delta = rect.height > bottom - top || rect.top < top
            ? rect.top - top : Math.max(0, rect.bottom - bottom);
          if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        });
      }
    });
  });
});

/* Stage 3: expand additional featured promotions on mobile. */
document.addEventListener("DOMContentLoaded", () => {
  const button = document.getElementById("toggle-promotions-btn");
  const container = document.getElementById("featured-promotions");
  if (!button || !container) return;
  button.addEventListener("click", () => {
    const expanded = container.classList.toggle("show-all-promotions");
    button.textContent = expanded ? "Show fewer promotions" : "Show more promotions";
    button.setAttribute("aria-expanded", String(expanded));
  });
});