const SHEET_URL = "https://opensheet.elk.sh/1FENGaj61vr2_6BWbqnYL7k6lkANGIdcBpRciPQU3SOI/Sheet1";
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

function initHappyHourRadarData(pubs) {
const resultsEl = document.getElementById("hh-radar-results");
const titleEl = document.getElementById("hh-radar-title");
const subtitleEl = document.querySelector("#hh-radar-open small");
const sortTabs = document.getElementById("hh-radar-sort-tabs");
const summaryEl = document.getElementById("hh-radar-summary");
let radarSort = window.hhRadarSort || (window.userLocation ? "nearest" : "cheapest");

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
    hour: "numeric",
    minute: "2-digit",
    hour12: true
  })
  .toLowerCase()
  .replace(":00", "");
}

  const happyHours = pubs
   .filter(pub =>
  Number(pub.happy_hour_price) > 0 &&
  parseHappyHourTimes(pub.special)
)
    .map(pub => {
      const times = parseHappyHourTimes(pub.special);
      if (!times) return null;

      const saving = Number(pub.price) > 0 ? Number(pub.price) - Number(pub.happy_hour_price) : 0;

const savingPct =
  Number(pub.price) > 0 ? Math.round((saving / Number(pub.price)) * 100) : 0;

      let status = "Later";
let statusText = "";
let statusShortText = "";

     if (now >= times.start && now < times.end) {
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
    <div class="radar-stat"><strong>${startingSoonCount}</strong><span><span class="radar-stat-long">Starting in less than 1 hour</span><span class="radar-stat-short">Starting &lt;1 hr</span></span></div>
    <div class="radar-stat radar-stat-ending"><strong>${endingSoonCount}</strong><span><span class="radar-stat-long">Ending in less than 1 hour</span><span class="radar-stat-short">Ending &lt;1 hr</span></span></div>
  `;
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
  document.getElementById("radar-deal-count").textContent = `${sortedHappyHours.length} happy hour ${sortedHappyHours.length === 1 ? "deal" : "deals"}`;
  document.getElementById("radar-sort-description").textContent = ({nearest:"Distance: nearest first", cheapest:"Price: low to high", ending:"Time left: shortest first", longest:"Time left: longest first"})[radarSort];

  resultsEl.innerHTML = sortedHappyHours.length ? sortedHappyHours.map(pub => {
    const live = pub.status !== "Starting Soon";
    const tone = pub.status === "Ending Soon" ? "ending" : live ? "live" : "starting";
    const progress = live && pub.happyDurationMs > 0 ? Math.max(0, Math.min(100, 100 * pub.remainingMs / pub.happyDurationMs)) : null;
    const map = sanitizeURL(pub.google_maps_link);
    return `<article class="radar-card radar-card-${tone}">
      <div class="radar-card-top"><div class="radar-card-identity"><h2>${escapeHTML(pub.name)}</h2><div class="radar-card-meta">${escapeHTML(pub.area || "")}${Number.isFinite(pub.distance) ? `${pub.area ? " · " : ""}${pub.distance.toFixed(1)} km` : ""}</div></div><div class="radar-card-price">฿${escapeHTML(pub.price)}</div></div>
      <div class="radar-card-saving">${Number(pub.originalPrice) > 0 ? `<span>Regular ฿${escapeHTML(pub.originalPrice)}</span>${pub.saving > 0 ? `<span>Save ฿${pub.saving} (${pub.savingPct}%)</span>` : ""}` : "<span>Happy hour price</span>"}</div>
      <div class="radar-card-bottom"><div><div class="radar-card-status">${live && tone === "live" ? "Live now" : escapeHTML(pub.status)}</div><div class="radar-card-time">${escapeHTML(pub.statusText)}</div></div>${map ? `<a href="${escapeHTML(map)}" target="_blank" rel="noopener noreferrer">View map</a>` : ""}</div>
      ${progress !== null ? `<div class="radar-card-track" role="progressbar" aria-label="Happy hour time remaining" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(progress)}"><div style="width:${progress}%"></div></div>` : `<div class="radar-card-track radar-card-track-inactive" aria-hidden="true"></div>`}
    </article>`;
  }).join("") : `<p class="hh-radar-empty">No matching live or upcoming deals right now. Check back later or explore the main tracker.</p>`;
}

renderHappyHours();

if (sortTabs) {
  sortTabs.querySelectorAll("button").forEach(button => {

    button.disabled = button.dataset.sort === "nearest" && !window.userLocation;
    button.setAttribute("aria-pressed", String(button.dataset.sort === radarSort));
    button.classList.toggle(
      "active",
      button.dataset.sort === radarSort
    );

    button.onclick = () => {
      radarSort = button.dataset.sort;
      window.hhRadarSort = radarSort;

      sortTabs.querySelectorAll("button")
        .forEach(btn => {btn.classList.remove("active"); btn.setAttribute("aria-pressed", "false");});

      button.classList.add("active");
      button.setAttribute("aria-pressed", "true");

      renderHappyHours();
    };
  });
}
}



let radarPubs = null;
const refreshRadar = () => { if (radarPubs) initHappyHourRadarData(radarPubs); };
fetch(SHEET_URL).then(r => {if (!r.ok) throw Error('Data unavailable'); return r.json();}).then(pubs => {if (!Array.isArray(pubs)) throw Error('Invalid data'); radarPubs = pubs; refreshRadar();}).catch(() => {document.getElementById('hh-radar-results').textContent = 'Unable to load happy hours. Please refresh to try again.';});
setInterval(refreshRadar, 30000);
document.getElementById('radar-location').onclick = () => {
 const status = document.getElementById('radar-location-status');
 if (!navigator.geolocation) {status.textContent = 'Location unavailable.'; return;}
 status.textContent = 'Finding your location…';
 navigator.geolocation.getCurrentPosition(p => {window.userLocation = {lat:p.coords.latitude,lon:p.coords.longitude}; status.textContent = 'Location enabled.'; window.hhRadarSort = 'nearest'; refreshRadar();}, () => {status.textContent = 'Location unavailable. You can still sort by price.';}, {timeout:10000});
};
