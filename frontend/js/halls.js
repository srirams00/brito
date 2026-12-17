/* Browse Halls directory and individual Marriage Hall Details article view. */
(() => {
  "use strict";
  const { app, routes, icon, esc, money, link } = HB;

  function hallCategory(hall) {
    if (hall.featured) return "Featured venue";
    return hall.ac ? "AC marriage hall" : "Traditional venue";
  }

  HB.hallType = hallCategory;

  HB.hallCard = (hall, detailed = false, selectedDate = "") => {
    const detailUrl = "#/hall-details?id=" + encodeURIComponent(hall.id);
    const calUrl = "#/availability?id=" + encodeURIComponent(hall.id) + (selectedDate ? "&date=" + encodeURIComponent(selectedDate) : "");
    const parkingText = hall.parking > 0 ? `${hall.parking} parking spaces` : "Street parking";
    const availabilityBadge = selectedDate
      ? `<span class="hall-availability-pill">${icon("check-circle", 13)} Available on ${esc(HB.date(selectedDate))}</span>`
      : `<span class="hall-availability-pill is-note">${icon("calendar", 13)} View calendar availability</span>`;

    return `<article class="venue-card">
      <a class="venue-image" href="${esc(detailUrl)}" aria-label="View details of ${esc(hall.name)}">
        <img src="${esc(hall.images[0] || "assets/images/venue-1.jpg")}" alt="${esc(hall.name)} marriage hall" loading="lazy">
        <div class="hall-badge-row">
          <span class="hall-badge">${icon("building", 12)} ${esc(hallCategory(hall))}</span>
          ${hall.featured ? `<span class="hall-badge hall-badge-featured">${icon("sparkles", 12)} Featured</span>` : ""}
        </div>
      </a>
      <div class="venue-body">
        <div class="venue-location">${icon("pin", 14)} ${esc(hall.city)} · ${esc(hall.businessName || hall.ownerName)}</div>
        <h3><a href="${esc(detailUrl)}">${esc(hall.name)}</a></h3>
        <div class="venue-facts">
          <span>${icon("users", 15)} ${esc(hall.capacity)} seating</span>
          <span>${icon("dining", 15)} ${esc(hall.dining)} dining</span>
          <span>${icon(hall.ac ? "snow" : "sun", 14)} ${hall.ac ? "AC" : "Non-AC"}</span>
        </div>
        <div class="hall-specs-row">
          <span>${icon("car", 14)} ${esc(parkingText)}</span>
          ${detailed ? `<span>${icon("bed", 14)} ${esc(hall.rooms)} rooms</span>` : ""}
        </div>
        ${availabilityBadge}
        <div class="venue-bottom">
          <span><b>${money(hall.price)}</b> <small>/ day est.</small></span>
          <a class="btn btn-outline" style="min-height:36px;padding:6px 12px;font-size:.82rem;" href="${esc(detailUrl)}">View Details ${icon("arrow-up-right", 14)}</a>
        </div>
        ${detailed ? `<a class="calendar-link" href="${esc(calUrl)}">${icon("calendar", 14)} Check availability</a>` : ""}
      </div>
    </article>`;
  };

  routes.halls = async params => {
    const allActive = await HBApi.getHalls();
    const cities = [...new Set(allActive.map(h => h.city))].sort();
    const initial = {
      search: params.get("search") || "",
      city: params.get("city") || params.get("location") || "",
      capacity: params.get("guests") || params.get("capacity") || "",
      maxPrice: params.get("maxPrice") || "",
      ac: params.get("ac") || "",
      parking: params.get("parking") === "true",
      date: params.get("date") || "",
      eventType: params.get("eventType") || "",
      sort: params.get("sort") || "featured"
    };

    app.innerHTML = `<div class="container public-page">
      <nav class="breadcrumb"><a href="#/home">Home</a> / Browse Halls</nav>
      <div class="halls-header">
        <div>
          <h1>Browse Marriage Halls</h1>
          <p>Discover curated marriage halls across Trichy, Chennai, Madurai, Coimbatore, Thanjavur, and Salem. Compare spaces, check dates, and connect with owners directly.</p>
        </div>
        <a class="btn btn-outline" href="#/availability">${icon("calendar", 16)} Open Calendar Checker</a>
      </div>

      <form class="halls-toolbar" id="halls-filter-form" aria-label="Filter marriage halls">
        <div class="halls-filter-grid">
          <label class="field">Search hall or address
            <input type="search" name="search" placeholder="Hall name, area or business..." value="${esc(initial.search)}">
          </label>
          <label class="field">Location / City
            <select name="city">
              <option value="">All locations</option>
              ${cities.map(c => `<option value="${esc(c)}"${initial.city.toLowerCase() === c.toLowerCase() ? " selected" : ""}>${esc(c)}</option>`).join("")}
            </select>
          </label>
          <label class="field">Seating capacity
            <select name="capacity">
              <option value="">Any capacity</option>
              ${[200, 350, 500, 650, 800].map(n => `<option value="${n}"${String(initial.capacity) === String(n) ? " selected" : ""}>${n}+ guests</option>`).join("")}
            </select>
          </label>
          <label class="field">Maximum daily rent
            <select name="maxPrice">
              <option value="">Any budget</option>
              ${[50000, 75000, 100000, 125000].map(p => `<option value="${p}"${String(initial.maxPrice) === String(p) ? " selected" : ""}>Up to ${money(p)}</option>`).join("")}
            </select>
          </label>
          <label class="field">Air conditioning
            <select name="ac">
              <option value="">AC &amp; Non-AC</option>
              <option value="true"${initial.ac === "true" ? " selected" : ""}>AC Only</option>
              <option value="false"${initial.ac === "false" ? " selected" : ""}>Non-AC Only</option>
            </select>
          </label>
          <label class="field">Event category
            <select name="eventType">
              <option value="">All event types</option>
              ${HBValidation.eventTypes.map(ev => `<option value="${esc(ev)}"${initial.eventType.toLowerCase() === ev.toLowerCase() ? " selected" : ""}>${esc(ev)}</option>`).join("")}
            </select>
          </label>
          <label class="field">Preferred event date
            <input type="date" name="date" min="${HB.today()}" value="${esc(initial.date)}">
          </label>
          <div class="field">
            <span style="visibility:hidden">Actions</span>
            <button type="button" class="btn btn-outline" id="clear-hall-filters">${icon("x", 15)} Clear all filters</button>
          </div>
        </div>
        <div class="halls-filter-footer">
          <div class="halls-check-row">
            <label class="halls-checkbox">
              <input type="checkbox" name="parking"${initial.parking ? " checked" : ""}>
              Parking available only
            </label>
          </div>
          <label class="halls-sort-wrap">Sort by
            <select name="sort" aria-label="Sort marriage halls">
              <option value="featured"${initial.sort === "featured" ? " selected" : ""}>Featured &amp; Name</option>
              <option value="price-asc"${initial.sort === "price-asc" ? " selected" : ""}>Price: Low to High</option>
              <option value="price-desc"${initial.sort === "price-desc" ? " selected" : ""}>Price: High to Low</option>
              <option value="capacity-desc"${initial.sort === "capacity-desc" ? " selected" : ""}>Capacity: High to Low</option>
              <option value="capacity-asc"${initial.sort === "capacity-asc" ? " selected" : ""}>Capacity: Low to High</option>
            </select>
          </label>
        </div>
      </form>

      <div class="halls-meta-bar">
        <p class="halls-count" id="halls-result-count" aria-live="polite"></p>
      </div>
      <div class="halls-grid" id="halls-grid"></div>
    </div>`;

    const form = document.getElementById("halls-filter-form");
    const grid = document.getElementById("halls-grid");
    const countEl = document.getElementById("halls-result-count");
    const clearBtn = document.getElementById("clear-hall-filters");

    async function applyFilters() {
      const f = form.elements;
      const filters = {
        search: f.search.value.trim(),
        city: f.city.value,
        capacity: f.capacity.value ? Number(f.capacity.value) : "",
        maxPrice: f.maxPrice.value ? Number(f.maxPrice.value) : "",
        ac: f.ac.value === "true" ? true : f.ac.value === "false" ? false : undefined,
        parking: f.parking.checked,
        date: f.date.value,
        eventType: f.eventType.value,
        sort: f.sort.value
      };

      const matches = await HBApi.getHalls(filters);
      if (!grid.isConnected) return;

      countEl.innerHTML = `Showing <strong>${matches.length}</strong> of <strong>${allActive.length}</strong> active marriage hall${allActive.length === 1 ? "" : "s"}`;

      if (!matches.length) {
        grid.innerHTML = `<div class="empty-state span-all" style="grid-column:1/-1">
          ${icon("search", 30)}
          <h3>No marriage halls match your filters</h3>
          <p>Try widening your city, budget, seating capacity, or choosing a different event date.</p>
          <button type="button" class="btn btn-primary" id="empty-clear-filters">Clear all filters</button>
        </div>`;
        document.getElementById("empty-clear-filters")?.addEventListener("click", resetFilters);
        return;
      }

      grid.innerHTML = matches.map(h => HB.hallCard(h, true, filters.date)).join("");
    }

    function resetFilters() {
      form.reset();
      form.elements.search.value = "";
      form.elements.city.value = "";
      form.elements.capacity.value = "";
      form.elements.maxPrice.value = "";
      form.elements.ac.value = "";
      form.elements.eventType.value = "";
      form.elements.date.value = "";
      form.elements.parking.checked = false;
      form.elements.sort.value = "featured";
      applyFilters();
    }

    form.addEventListener("input", applyFilters);
    form.addEventListener("change", applyFilters);
    form.addEventListener("submit", e => e.preventDefault());
    clearBtn.addEventListener("click", resetFilters);

    await applyFilters();
  };

  routes["hall-details"] = async params => {
    const id = params.get("id");
    if (!id) {
      HB.go("halls");
      return;
    }
    const [hall, related] = await Promise.all([
      HBApi.getHall(id),
      HBApi.getRelatedHalls(id)
    ]);

    const images = hall.images?.length ? hall.images : ["assets/images/venue-1.jpg"];
    const whatsappDigits = String(hall.ownerWhatsapp || hall.ownerPhone || "").replace(/\D/g, "");
    const phoneDigits = String(hall.ownerPhone || "").replace(/\D/g, "");
    const telHref = phoneDigits ? `tel:+91${phoneDigits}` : "#";
    const waHref = whatsappDigits
      ? `https://wa.me/91${whatsappDigits}?text=${encodeURIComponent("Hello, I found " + hall.name + " on HallBook and would like to enquire about availability.")}`
      : "#";

    app.innerHTML = `<div class="container public-page">
      <nav class="breadcrumb">
        <a href="#/home">Home</a> / <a href="#/halls">Browse Halls</a> / ${esc(hall.name)}
      </nav>

      <section class="hall-detail-hero">
        <div class="hall-gallery-card">
          <div class="hall-cover-wrap">
            <img id="hall-main-photo" src="${esc(images[0])}" alt="${esc(hall.name)}">
            <div class="hall-badge-row">
              <span class="hall-badge">${icon("pin", 12)} ${esc(hall.city)}</span>
              ${hall.featured ? `<span class="hall-badge hall-badge-featured">${icon("sparkles", 12)} Featured Venue</span>` : ""}
            </div>
          </div>
          ${images.length > 1 ? `<div class="hall-thumbs" role="list" aria-label="Hall photo gallery">
            ${images.map((src, idx) => `<button type="button" class="hall-thumb-btn${idx === 0 ? " is-active" : ""}" data-thumb="${esc(src)}" aria-label="View photo ${idx + 1}">
              <img src="${esc(src)}" alt="${esc(hall.name)} photo ${idx + 1}">
            </button>`).join("")}
          </div>` : ""}
        </div>

        <aside class="hall-sidebar-card">
          <div class="venue-location">${icon("pin", 15)} ${esc(hall.address)}</div>
          <h1 style="font-size:clamp(1.9rem,3vw,2.6rem);margin:8px 0 14px;">${esc(hall.name)}</h1>
          <div class="hall-price-tag">
            <strong>${money(hall.price)}</strong>
            <span>/ day (estimated rental)</span>
          </div>
          <p class="muted" style="font-size:.86rem;">No online payment is collected on HallBook. Review venue details, check dates, and contact the hall owner or submit an enquiry.</p>

          <div class="hall-owner-box">
            <h3>Hall Owner Contact</h3>
            <p>${icon("user", 15)} <strong>${esc(hall.ownerName)}</strong></p>
            <p>${icon("building", 15)} ${esc(hall.businessName)}</p>
            <p>${icon("phone", 15)} +91 ${esc(hall.ownerPhone)}</p>
            ${hall.ownerWhatsapp ? `<p>${icon("info", 15)} WhatsApp: +91 ${esc(hall.ownerWhatsapp)}</p>` : ""}
            ${hall.ownerEmail ? `<p>${icon("mail", 15)} <a href="mailto:${esc(hall.ownerEmail)}">${esc(hall.ownerEmail)}</a></p>` : ""}
            <span class="hall-sample-badge">Sample Demonstration Contact · Fictional Data</span>
          </div>

          <div class="hall-cta-stack">
            <a class="btn btn-primary" href="#/enquiry?id=${encodeURIComponent(hall.id)}">${icon("mail", 16)} Send Enquiry</a>
            <a class="btn btn-outline" href="#hall-calendar-section" id="jump-to-calendar">${icon("calendar", 16)} Check Availability</a>
            <a class="btn btn-outline" href="${esc(telHref)}" data-sample-contact="call" data-number="+91 ${esc(phoneDigits)}">${icon("phone", 16)} Call Hall Owner</a>
            <a class="btn btn-whatsapp" href="${esc(waHref)}" target="_blank" rel="noopener noreferrer" data-sample-contact="whatsapp" data-number="+91 ${esc(whatsappDigits)}">${icon("arrow-up-right", 16)} Contact via WhatsApp</a>
          </div>
        </aside>
      </section>

      <div class="hall-article-grid">
        <div>
          <article class="hall-article-section">
            <h2>About ${esc(hall.name)}</h2>
            <p>${esc(hall.description)}</p>
            <div class="hall-specs-grid">
              <div class="hall-spec-item"><span>${icon("users", 15)} Seating Capacity</span><strong>${esc(hall.capacity)} guests</strong></div>
              <div class="hall-spec-item"><span>${icon("dining", 15)} Dining Capacity</span><strong>${esc(hall.dining)} guests</strong></div>
              <div class="hall-spec-item"><span>${icon(hall.ac ? "snow" : "sun", 15)} Climate Control</span><strong>${hall.ac ? "Air Conditioned (AC)" : "Non-AC"}</strong></div>
              <div class="hall-spec-item"><span>${icon("car", 15)} Parking Capacity</span><strong>${hall.parking > 0 ? esc(hall.parking) + " vehicles" : "Street / Limited"}</strong></div>
              <div class="hall-spec-item"><span>${icon("bed", 15)} Guest Rooms</span><strong>${esc(hall.rooms)} rooms</strong></div>
              <div class="hall-spec-item"><span>${icon("pin", 15)} City</span><strong>${esc(hall.city)}</strong></div>
            </div>
          </article>

          <section class="hall-article-section">
            <h2>Facilities &amp; Amenities</h2>
            <div class="hall-chip-list">
              ${(hall.facilities || []).map(item => `<span class="hall-chip">${icon("check-circle", 14)} ${esc(item)}</span>`).join("") || '<p class="muted">No specific amenities listed.</p>'}
            </div>
            <h2 style="margin-top:26px;">Suitable Event Categories</h2>
            <div class="hall-chip-list">
              ${(hall.suitableEvents || ["Marriage", "Reception"]).map(ev => `<a class="hall-chip" href="#/halls?eventType=${encodeURIComponent(ev)}">${icon("sparkles", 14)} ${esc(ev)}</a>`).join("")}
            </div>
          </section>
        </div>

        <aside class="hall-article-section" id="hall-calendar-section">
          <h2>Availability Calendar</h2>
          <p class="muted" style="font-size:.86rem;margin-bottom:14px;">Select a date to view booked or blocked periods before sending an enquiry.</p>
          <div id="detail-calendar"></div>
          <p class="hall-availability-note">
            <strong>Please note:</strong> Availability shown here is based on the latest updates provided to the HallBook administrator and must be confirmed directly with the hall owner (${esc(hall.ownerName)}).
          </p>
          <div style="margin-top:14px;display:flex;gap:10px;flex-wrap:wrap;">
            <a class="btn btn-outline" href="#/availability?id=${encodeURIComponent(hall.id)}" style="flex:1">Full Date Checker</a>
            <a class="btn btn-primary" href="#/enquiry?id=${encodeURIComponent(hall.id)}" style="flex:1">Send Enquiry</a>
          </div>
        </aside>
      </div>

      ${related.length ? `<section class="hall-related-section">
        <div class="section-heading">
          <div><h2>Related Marriage Halls</h2><p>Other venues you may like to compare.</p></div>
          <a class="text-link" href="#/halls">Browse all halls ${icon("arrow-right", 16)}</a>
        </div>
        <div class="venue-grid">${related.map(h => HB.hallCard(h, false)).join("")}</div>
      </section>` : ""}
    </div>`;

    const mainPhoto = document.getElementById("hall-main-photo");
    app.querySelectorAll("[data-thumb]").forEach(btn => {
      btn.addEventListener("click", () => {
        mainPhoto.src = btn.dataset.thumb;
        app.querySelectorAll("[data-thumb]").forEach(b => b.classList.remove("is-active"));
        btn.classList.add("is-active");
      });
    });

    document.getElementById("jump-to-calendar")?.addEventListener("click", event => {
      event.preventDefault();
      document.getElementById("hall-calendar-section")?.scrollIntoView({ behavior: "smooth" });
    });

    app.querySelectorAll("[data-sample-contact]").forEach(anchor => {
      anchor.addEventListener("click", async event => {
        const num = anchor.dataset.number || "";
        // Prevent accidental calls/messages to fictional 90000xxxxx demonstration numbers.
        if (num.includes("90000")) {
          event.preventDefault();
          const mode = anchor.dataset.sampleContact === "whatsapp" ? "WhatsApp" : "phone call";
          HB.modal("Sample Demonstration Contact", `
            <p><strong>${esc(hall.ownerName)}</strong> (${esc(hall.businessName)}) uses a fictional sample number (<code>${esc(num)}</code>) for this academic demonstration.</p>
            <p style="margin-top:10px;color:var(--muted);">Real ${esc(mode)} routing is prevented by default for sample numbers so no real person is contacted accidentally. In production with verified owner numbers, this button opens <code>${esc(anchor.getAttribute("href"))}</code>.</p>
            <div class="dialog-actions">
              <button type="button" class="btn btn-outline" data-close-sample>Close</button>
              <a class="btn btn-primary" href="#/enquiry?id=${encodeURIComponent(hall.id)}" data-close-sample>Send Enquiry Instead</a>
            </div>
          `);
          document.querySelectorAll("[data-close-sample]").forEach(b => b.addEventListener("click", () => HB.closeModal()));
        }
      });
    });

    await HB.mountCalendar(document.getElementById("detail-calendar"), hall.id);
  };
})();
