
/* =========================================================
   PINTS OF BANGKOK
   CHRISTMAS DAY DINNERS 2026
   ========================================================= */

const CHRISTMAS_URL =
  '../christmas.json';

let dinners = [];
let currentSort = 'price';
let currentCourse = 'all';
let visitorLocation = null;
let lastMenuTrigger = null;


/* =========================================================
   HELPERS
   ========================================================= */

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>'"]/g,
    (c) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      "'": '&#39;',
      '"': '&quot;'
    })[c]
  );


const safeUrl = (value) => {
  if (!value) return '';

  try {
    const url = new URL(value, location.origin);

    return ['http:', 'https:'].includes(url.protocol)
      ? url.href
      : '';
  } catch {
    return '';
  }
};


// Only use previews that are included in this release. Keep full menus unchanged.
const menuPreviewFiles = new Set(["blackswan-2026.jpg", "deck-2026.jpg", "kai-2026.jpg", "londoner-2026.jpg", "oldenglish-2026.jpg", "oreillys-2026.jpg", "osheas-2026.jpg", "pjobrien-2026.jpg", "redlion-2026.jpg", "royaloak-2026.jpg", "scuffy-2026.jpg", "shakespeare-2026.jpg", "shen-2026.jpg", "sportsman-2026.jpg", "themesh.jpg", "tiger-2026.jpg"]);
function menuPreviewUrl(image) {
  if (!image) return '';
  const url = new URL(image);
  const name = url.pathname.split('/').pop();
  if (url.origin !== location.origin || !url.pathname.startsWith('/images/christmas/') || !menuPreviewFiles.has(name)) return image;
  return new URL('/images/christmas/previews/' + name + '.webp?v=3', location.origin).href;
}



const price = (value) => {
  const number = Number(
    String(value || '').replace(/[^0-9.]/g, '')
  );

  return Number.isFinite(number) && number > 0
    ? number
    : Infinity;
};


/* Display prices with commas */

const formatPrice = (value) => {
  const number = price(value);

  return Number.isFinite(number)
    ? number.toLocaleString('en-US', {
        maximumFractionDigits: 2
      })
    : '—';
};


/* Format prices inside text fields */

const formatPriceText = (value) =>
  String(value ?? '').replace(
    /฿\s*([\d,]+(?:\.\d+)?)/g,
    (match, amount) => {
      const number = Number(amount.replace(/,/g, ''));

      return Number.isFinite(number)
        ? `฿${number.toLocaleString('en-US')}`
        : match;
    }
  );


/* =========================================================
   LOCATION / DISTANCE
   ========================================================= */

const radians = (degrees) =>
  degrees * Math.PI / 180;


function distanceKm(lat1, lon1, lat2, lon2) {
  const earthRadius = 6371;

  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(lat1)) *
    Math.cos(radians(lat2)) *
    Math.sin(dLon / 2) ** 2;

  return earthRadius * 2 *
    Math.atan2(
      Math.sqrt(a),
      Math.sqrt(1 - a)
    );
}


function pubDistance(row) {
  if (!visitorLocation) return Infinity;

  const lat = Number(row.lat);
  const lon = Number(row.lon);

  if (
    !String(row.lat ?? '').trim() ||
    !String(row.lon ?? '').trim() ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return Infinity;
  }

  return distanceKm(
    visitorLocation.lat,
    visitorLocation.lon,
    lat,
    lon
  );
}


/* =========================================================
   SORTING
   ========================================================= */

const courseFields = [
  ['price_1_course', '1 course'], ['price_2_course', '2 courses'],
  ['price_3_course', '3 courses'], ['price_buffet', 'Buffet']
];
// Only accept a single explicit numeric price, not ranges or free text.
function coursePrice(value) {
  const raw = String(value ?? '').trim().replace(/^฿\s*/, '').replace(/,/g, '');
  return /^\d+(?:\.\d+)?$/.test(raw) ? price(raw) : Infinity;
}
function courseOptions(row) {
  return courseFields.filter(([key]) => Number.isFinite(coursePrice(row[key])));
}
function dinnerPrice(value) {
  const raw = String(value ?? '').trim();
  const match = raw.match(/^฿?\s*([\d,]+(?:\.\d+)?)(?:\+{1,2})?$/);
  return match ? coursePrice(match[1]) : Infinity;
}
function archivedPriceLabel(value) {
  const raw = String(value ?? '').trim();
  const match = raw.match(/^฿?\s*([\d,]+(?:\.\d+)?)(\+{1,2})?$/);
  return match ? '฿' + formatPrice(match[1]) + (match[2] || '') : raw || '—';
}
function comparisonPrice(row) {
  if (currentCourse !== 'all') return coursePrice(row[currentCourse]);
  const options = courseOptions(row);
  return options.length ? Math.min(...options.map(([key]) => coursePrice(row[key]))) : dinnerPrice(row.dinner_price);
}
function renderPrices(row) {
  const options = courseOptions(row);
  if (!options.length) return `<div class="card-price">${esc(archivedPriceLabel(row.dinner_price))}<small>per person</small></div>`;
  return `<div class="course-prices">${options.map(([key,label]) => `<div class="course-price${currentCourse === key ? ' selected-course' : ''}"><span>${label}</span><strong>฿${esc(formatPrice(row[key]))}</strong></div>`).join('')}</div><div class="course-unit">Per person</div>`;
}

function sortedRows() {
  return dinners.filter(row => currentCourse === 'all' || Number.isFinite(coursePrice(row[currentCourse]))).sort((a, b) => {
    if (
      currentSort === 'nearest' &&
      visitorLocation
    ) {
      const distanceA = pubDistance(a);
      const distanceB = pubDistance(b);

      return (
        (distanceA - distanceB) ||
        comparisonPrice(a) -
          comparisonPrice(b) ||
        String(a.name || '').localeCompare(
          String(b.name || '')
        )
      );
    }

    if (currentSort === 'name') {
      return String(a.name || '').localeCompare(
        String(b.name || '')
      );
    }

    return (
      comparisonPrice(a) -
        comparisonPrice(b) ||
      String(a.name || '').localeCompare(
        String(b.name || '')
      )
    );
  });
}


function updateSortButtons() {
  document.querySelectorAll('.sort-btn')
    .forEach((button) => {
      const active =
        button.dataset.sort === currentSort;

      button.classList.toggle(
        'active',
        active
      );

      button.setAttribute(
        'aria-pressed',
        active ? 'true' : 'false'
      );
    });
}


/* =========================================================
   RENDER CARDS
   ========================================================= */

function render() {
  const grid =
    document.getElementById('christmas-grid');

  if (!grid || document.body.classList.contains('christmas-is-loading')) return;

  const rows = sortedRows();

  const count =
    document.getElementById('dinner-count');

  if (count) {
    count.innerHTML = `
      <span class="count-circle" aria-label="${rows.length} venues in the archive">
        ${rows.length}
      </span>
      <span>
        ${rows.length === 1 ? 'venue' : 'venues'}
        in the archive
      </span>
    `;
  }

  if (!rows.length) {
    grid.innerHTML = `
      <div class="christmas-empty">
        ${currentCourse === 'all' ? 'No Christmas dinners are in the archive.' : 'No recorded prices for this menu type. Try All menus.'}
      </div>
    `;
    return;
  }

  grid.innerHTML = rows
    .map((r, i) => {
      const image = safeUrl(r.menu_image);
      const site = safeUrl(r.link);

      const cardNumber =
        String(i + 1).padStart(2, '0');

      const distance = pubDistance(r);

      const distanceLabel =
        visitorLocation &&
        Number.isFinite(distance)
          ? `${distance.toFixed(1)} km away`
          : '';

      const extras = [
        r.kids_price
          ? `Kids ${esc(archivedPriceLabel(r.kids_price))}`
          : '',

        r.price_options
          ? '<span class="card-extra-options">' + esc(
              formatPriceText(r.price_options)
            ) + '</span>'
          : ''
      ]
        .filter(Boolean)
        .join('<span class="card-extra-separator"> · </span>');


      /* Pub name links to website / social media */

      const pubName = site
        ? `
          <a
            class="card-pub-link"
            href="${esc(site)}"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Visit ${esc(r.name)} website or social page (opens in a new tab)"
            style="
              color: inherit;
              text-decoration: underline;
              text-decoration-color: #9bd75a;
              text-decoration-thickness: 2px;
              text-underline-offset: 5px;
            "
          >
            ${esc(r.name)}
          </a>
        `
        : esc(r.name);


      const preview = image
        ? `
          <div class="card-menu-preview">
            <img
              src="${esc(menuPreviewUrl(image))}"
              alt="Christmas menu preview for ${esc(r.name)}"
              loading="${i === 0 ? 'eager' : 'lazy'}"
              fetchpriority="${i === 0 ? 'high' : 'auto'}"
              onerror="this.onerror=null;this.src=this.dataset.fullMenu;"
              data-full-menu="${esc(image)}"
            >
          </div>

          <div class="card-preview-label">
            Click to view full menu
          </div>
        `
        : '';


      return `
        <div
          class="dinner-card"
          data-index="${i}"
          role="button"
          tabindex="0"
          aria-label="View Christmas menu for ${esc(r.name)}"
        >

          <div class="card-top">

            <div class="card-number">
              ${cardNumber}
            </div>

            <div class="card-location">
  <span class="card-area">
    ${esc(r.area)}
  </span>

  ${
    r.nearest_station
      ? `
        <span class="card-location-separator">·</span>
        <span class="card-location-station">
          ${esc(r.nearest_station)}
        </span>
      `
      : ''
  }
</div>

            <div class="card-title-row">
            <h2 class="card-name">
              ${pubName}
            </h2>

            ${String(r.guinness_draught || '').trim().toLowerCase() === 'yes'
  ? `
    <div class="card-guinness" title="Guinness on draught">
      <span class="guinness-tick" aria-hidden="true">✓</span>
      <span class="guinness-label">Guinness on draught</span>
    </div>
  `
  : `
    <div class="card-guinness card-guinness-unavailable" title="${String(r.guinness_draught || '').trim().toLowerCase() === 'no' ? 'No Guinness on draught' : 'Guinness availability unconfirmed'}">
      <span class="guinness-tick" aria-hidden="true">${String(r.guinness_draught || '').trim().toLowerCase() === 'no' ? '×' : '?'}</span>
      <span class="guinness-label">${String(r.guinness_draught || '').trim().toLowerCase() === 'no' ? 'No Guinness on draught' : 'Guinness availability unconfirmed'}</span>
    </div>
  `
}

            </div>
           ${
  distanceLabel
    ? `
      <div class="card-station">
        ${esc(distanceLabel)}
      </div>
    `
    : ''
}

          </div>


          ${preview}


          <div class="card-body">

            ${renderPrices(r)}

            <p class="card-summary">
              ${esc(
                r.meal_summary ||
                'Christmas menu details available from the venue.'
              )}
            </p>

            ${
              extras
                ? `
                  <div class="card-meta">
                    ${extras}
                  </div>
                `
                : ''
            }

          </div>

        </div>
      `;
    })
    .join('');


  /* Card click opens the Christmas menu */

  grid
    .querySelectorAll('.dinner-card')
    .forEach((card, i) => {
      card.addEventListener(
        'click',
        (event) => {
          const indicator = event.target.closest('.card-guinness');
          if (indicator && window.matchMedia('(max-width: 620px)').matches) {
            indicator.classList.toggle('show-guinness-label');
            return;
          }
          if (
            event.target.closest(
              '.card-pub-link'
            )
          ) {
            return;
          }

          openMenu(rows[i], card);
        }
      );


      /* Keyboard access for the menu */

      card.addEventListener(
        'keydown',
        (event) => {
          if (
            event.target !== card
          ) {
            return;
          }

          if (
            event.key === 'Enter' ||
            event.key === ' '
          ) {
            event.preventDefault();
            openMenu(rows[i], card);
          }
        }
      );
    });
}


/* =========================================================
   NEAREST SORT
   ========================================================= */

function sortNearest() {
  if (visitorLocation) {
    currentSort = 'nearest';

    updateSortButtons();
    render();

    return;
  }

  if (!navigator.geolocation) {
    alert(
      'Location is not supported by this browser. You can still sort by Cheapest or A–Z.'
    );
    return;
  }

  const nearestButton =
    document.querySelector(
      '[data-sort="nearest"]'
    );

  if (nearestButton) {
    nearestButton.disabled = true;
    nearestButton.textContent = 'Locating…';
  }

  navigator.geolocation.getCurrentPosition(
    (position) => {
      visitorLocation = {
        lat: position.coords.latitude,
        lon: position.coords.longitude
      };

      currentSort = 'nearest';

      resetNearestButton();
      updateSortButtons();
      render();
    },

    (error) => {
      resetNearestButton();

      const message = error.code === 1
        ? 'Location permission was not granted. Please allow location access in your browser to sort by Nearest.'
        : 'Your location could not be determined. Please try again or use Cheapest or A–Z.';

      alert(message);
    },

    {
      enableHighAccuracy: false,
      timeout: 12000,
      maximumAge: 300000
    }
  );
}


function resetNearestButton() {
  const button =
    document.querySelector(
      '[data-sort="nearest"]'
    );

  if (button) {
    button.disabled = false;
    button.textContent = 'Nearest';
  }
}


/* =========================================================
   MENU POPUP
   ========================================================= */

function openMenu(r, trigger = null) {
  const box =
    document.getElementById(
      'menu-lightbox'
    );

  const wrap =
    document.getElementById(
      'menu-image-wrap'
    );

  if (!box || !wrap) return;

  lastMenuTrigger = trigger;

  const image = safeUrl(r.menu_image);

  wrap.classList.remove(
    'is-zoomed'
  );

  wrap.innerHTML = image
    ? `
      <div class="menu-image-stage">
        <img
          class="menu-image"
          src="${esc(image)}"
          alt="Christmas menu at ${esc(r.name)}"
          tabindex="0"
          role="button"
          aria-label="Zoom Christmas menu"
          aria-pressed="false"
        >
      </div>

      <div class="menu-zoom-hint">
        Click / tap menu to zoom
      </div>
    `
    : `
      <div class="menu-image-missing">
        Original menu visual coming soon.
      </div>
    `;


  const menuTitle =
    document.getElementById(
      'menu-title'
    );

  if (menuTitle) {
    menuTitle.textContent =
      r.name || '';
  }

  const menuMeta =
    document.getElementById(
      'menu-meta'
    );

  if (menuMeta) {
    menuMeta.textContent = '';
  }

  const menuBooking =
    document.getElementById(
      'menu-booking'
    );

  if (menuBooking) {
    menuBooking.textContent = '';
  }

  const site = safeUrl(r.link);

  const menuActions =
    document.getElementById(
      'menu-actions'
    );

  if (menuActions) {
    menuActions.innerHTML = site
      ? `
        <a
          class="primary"
          href="${esc(site)}"
          target="_blank"
          rel="noopener noreferrer"
        >
          Venue website
        </a>
      `
      : '';
  }


  /* =======================================================
     MENU IMAGE ZOOM
     ======================================================= */

  const menuImage =
    wrap.querySelector(
      '.menu-image'
    );

  const zoomHint =
    wrap.querySelector(
      '.menu-zoom-hint'
    );

  const stage =
    wrap.querySelector(
      '.menu-image-stage'
    );


  const toggleZoom = () => {
    if (
      !menuImage ||
      !stage
    ) {
      return;
    }

    const zoomed =
      wrap.classList.toggle(
        'is-zoomed'
      );

    menuImage.setAttribute(
      'aria-pressed',
      zoomed ? 'true' : 'false'
    );

    menuImage.setAttribute(
      'aria-label',
      zoomed
        ? 'Return Christmas menu to normal size'
        : 'Zoom Christmas menu'
    );

    if (zoomHint) {
      zoomHint.textContent =
        zoomed
          ? 'Click / tap menu to zoom out'
          : 'Click / tap menu to zoom';
    }

    if (zoomed) {
      requestAnimationFrame(() => {
        stage.scrollTop = 0;
        stage.scrollLeft = 0;
      });
    } else {
      stage.scrollTop = 0;
      stage.scrollLeft = 0;
    }
  };


  if (menuImage) {
    menuImage.addEventListener(
      'click',
      toggleZoom
    );

    menuImage.addEventListener(
      'keydown',
      (event) => {
        if (
          event.key === 'Enter' ||
          event.key === ' '
        ) {
          event.preventDefault();
          toggleZoom();
        }
      }
    );
  }


  box.classList.add('open');

  box.setAttribute(
    'aria-hidden',
    'false'
  );

  document.body.style.overflow =
    'hidden';

  document
    .getElementById('menu-close')
    ?.focus();
}


/* =========================================================
   CLOSE MENU
   ========================================================= */

function closeMenu() {
  const box =
    document.getElementById(
      'menu-lightbox'
    );

  const wrap =
    document.getElementById(
      'menu-image-wrap'
    );

  if (!box || !wrap) return;

  const wasOpen =
    box.classList.contains('open');

  box.classList.remove('open');

  box.setAttribute(
    'aria-hidden',
    'true'
  );

  wrap.classList.remove(
    'is-zoomed'
  );

  document.body.style.overflow = '';

  if (
    wasOpen &&
    lastMenuTrigger &&
    document.contains(lastMenuTrigger)
  ) {
    lastMenuTrigger.focus();
  }

  lastMenuTrigger = null;
}


/* =========================================================
   LOAD DATA
   ========================================================= */

async function load() {
  try {
    const early = window.christmasEarlyRequest;
    delete window.christmasEarlyRequest;
    const result = early ? await early : null;
    const response = result?.response || await fetch(CHRISTMAS_URL);

    if (!response.ok) {
      throw new Error(
        'Unable to load Christmas dinners'
      );
    }

    const data = await response.json();
    if (data.event_date !== '2026-12-25' || !Array.isArray(data.venues)) {
      throw new Error('Unexpected Christmas 2026 archive');
    }
    // Adapt the saved public dataset to the existing card and sorting fields.
    // Keep original price strings, including surcharges and menu conditions.
    dinners = data.venues.map(venue => ({
      name: venue.name,
      area: venue.area,
      nearest_station: venue.nearest_station,
      ...venue.original_prices,
      price_options: venue.price_options,
      meal_summary: venue.meal_summary,
      guinness_draught: venue.guinness_draught === true ? 'yes' :
        venue.guinness_draught === false ? 'no' : '',
      menu_image: venue.menu_image_url,
      link: venue.venue_url,
      lat: venue.latitude,
      lon: venue.longitude
    })).filter(row => row.name);

    document.body.classList.remove('christmas-is-loading');
    document.getElementById('christmas-grid')?.setAttribute('aria-busy', 'false');
    render();
  } catch (error) {
    document.body.classList.remove('christmas-is-loading');
    document.getElementById('christmas-grid')?.setAttribute('aria-busy', 'false');
    console.warn(error);

    const count =
      document.getElementById(
        'dinner-count'
      );

    if (count) {
      count.textContent =
        'Christmas dinner guide';
    }

    const grid =
      document.getElementById(
        'christmas-grid'
      );

    if (grid) {
      grid.innerHTML = `
        <div class="christmas-empty">
          Christmas dinners could not be loaded
          right now. Please try again shortly.
        </div>
      `;
    }
  }
}


/* =========================================================
   SORT BUTTONS
   ========================================================= */

document
  .querySelectorAll('.sort-btn')
  .forEach((button) => {
    button.addEventListener(
      'click',
      () => {
        const selectedSort =
          button.dataset.sort;

        if (
          selectedSort === 'nearest'
        ) {
          sortNearest();
          return;
        }

        currentSort = selectedSort;

        updateSortButtons();
        render();
      }
    );
  });

updateSortButtons();

document.querySelectorAll('.course-btn').forEach(button => {
  button.addEventListener('click', () => {
    currentCourse = button.dataset.course;
    document.querySelectorAll('.course-btn').forEach(item => {
      const active = item === button;
      item.classList.toggle('active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    render();
  });
});

/* =========================================================
   MOBILE — SWIPE DOWN TO CLOSE MENU
   ========================================================= */

(() => {
  const lightbox = document.getElementById('menu-lightbox');
  const modal = lightbox?.querySelector('.menu-modal');
  const imageWrap = document.getElementById('menu-image-wrap');

  if (!lightbox || !modal || !imageWrap) return;

  let startY = 0;
  let startX = 0;
  let tracking = false;

  modal.addEventListener('touchstart', (event) => {
    tracking = false;

    if (
      window.innerWidth > 620 ||
      !lightbox.classList.contains('open') ||
      imageWrap.classList.contains('is-zoomed') ||
      event.touches.length !== 1 ||
      modal.scrollTop > 0
    ) {
      return;
    }

    startY = event.touches[0].clientY;
    startX = event.touches[0].clientX;
    tracking = true;
  }, { passive: true });

  modal.addEventListener('touchend', (event) => {
    if (!tracking || !event.changedTouches.length) return;

    tracking = false;

    if (
      imageWrap.classList.contains('is-zoomed') ||
      modal.scrollTop > 0
    ) {
      return;
    }

    const distanceY =
      event.changedTouches[0].clientY - startY;

    const distanceX = Math.abs(
      event.changedTouches[0].clientX - startX
    );

    if (distanceY > 90 && distanceY > distanceX * 1.5) {
      closeMenu();
    }
  }, { passive: true });

  modal.addEventListener('touchcancel', () => {
    tracking = false;
  }, { passive: true });
})();


/* =========================================================
   MENU EVENTS
   ========================================================= */

document
  .getElementById('menu-close')
  ?.addEventListener(
    'click',
    closeMenu
  );


document
  .getElementById('menu-lightbox')
  ?.addEventListener(
    'click',
    (event) => {
      if (
        event.target.id ===
        'menu-lightbox'
      ) {
        closeMenu();
      }
    }
  );


document.addEventListener(
  'keydown',
  (event) => {
    if (event.key === 'Escape') {
      closeMenu();
    }
  }
);


/* =========================================================
   TOP BAR
   ========================================================= */

window.addEventListener(
  'scroll',
  () => {
    document
      .getElementById('top-bar')
      ?.classList.toggle(
        'is-scrolled',
        window.scrollY > 30
      );
  },
  {
    passive: true
  }
);


/* =========================================================
   START
   ========================================================= */

load();
