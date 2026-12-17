(() => {
  "use strict";
  const { app, routes, icon, esc } = HB;

  function heroSearch(halls) {
    const cities = [...new Set(halls.map(h => h.city))].sort();
    return `<form class="venue-search" id="home-search" aria-label="Find a marriage hall">
      <label class="search-cell"><span class="search-icon">${icon("pin", 22)}</span><span class="search-inner"><b>Location</b><select name="city" aria-label="Location"><option value="">All locations</option>${cities.map(c => `<option>${esc(c)}</option>`).join("")}</select></span>${icon("chevron-down", 15)}</label>
      <label class="search-cell"><span class="search-icon">${icon("calendar", 22)}</span><span class="search-inner"><b>Event date</b><span class="date-choice"><span aria-hidden="true">Select a date</span><input type="date" name="date" aria-label="Event date" min="${HB.today()}"></span></span></label>
      <label class="search-cell"><span class="search-icon">${icon("users", 22)}</span><span class="search-inner"><b>Guests</b><select name="guests" aria-label="Guest capacity"><option value="">Any capacity</option>${[100, 250, 400, 550, 750, 900].map(n => `<option value="${n}">${n}+ guests</option>`).join("")}</select></span>${icon("chevron-down", 15)}</label>
      <button class="btn btn-primary search-submit" type="submit">${icon("search", 18)} Search Halls</button></form>`;
  }

  routes.home = async () => {
    const [halls, featuredList, locationsData] = await Promise.all([
      HBApi.getHalls(),
      HBApi.getFeaturedHalls(),
      HBApi.getLocations()
    ]);
    const featured = (featuredList.length ? featuredList : halls).slice(0, 3);

    const popularCities = ["Trichy", "Chennai", "Madurai", "Coimbatore", "Thanjavur", "Salem"];
    const locMap = new Map(locationsData.map(l => [l.city.toLowerCase(), l.count]));
    const cityCounts = popularCities.map(city => ({
      city,
      count: locMap.get(city.toLowerCase()) || 0
    }));

    const events = [
      ["ring", "Marriage"], ["flower", "Reception"], ["heart", "Engagement"],
      ["cake", "Birthday"], ["sparkles", "Baby shower"], ["briefcase", "Corporate meeting"]
    ];

    app.innerHTML = `<section class="home-hero" aria-labelledby="hero-title">
      <img class="hero-photo" src="assets/images/hero.jpg" alt="Flower-lined palace garden set for a wedding at dusk" fetchpriority="high">
      <div class="hero-shade"></div>
      <div class="container hero-inner">
        <div class="hero-copy"><div class="kicker hero-kicker"><span></span> Curated marriage hall directory</div>
        <h1 id="hero-title">A beautiful place<br>for your <em>big day.</em></h1>
        <p>Discover curated marriage halls, compare facilities and availability calendars, and connect directly with hall owners or submit an enquiry.</p>
        <a href="#/halls" class="btn btn-gold hero-cta">Browse Marriage Halls ${icon("arrow-right", 17)}</a></div>
        <div id="hero-gallery" class="hero-gallery"></div>
      </div></section>

      <div class="container search-wrap">${heroSearch(halls)}</div>

      <section class="container featured-section">
        <div class="section-heading">
          <div><div class="kicker section-kicker"><span></span> Handpicked listings</div><h2>Featured Marriage Halls</h2><p>Explore highlighted marriage halls curated and verified by the HallBook team.</p></div>
          <a class="text-link" href="#/halls">View all ${halls.length} halls ${icon("arrow-right", 16)}</a>
        </div>
        <div class="venue-grid">${featured.map(h => HB.hallCard(h, true)).join("") || '<p class="empty-state">Active marriage halls will appear here once published by the administrator.</p>'}</div>
      </section>

      <section class="container locations-section">
        <div class="section-heading">
          <div><div class="kicker section-kicker"><span></span> Browse by city</div><h2>Popular Locations</h2><p>Explore marriage halls across major wedding destinations in Tamil Nadu.</p></div>
        </div>
        <div class="locations-grid">
          ${cityCounts.map(({ city, count }) => `<a class="location-card" href="#/halls?city=${encodeURIComponent(city)}">
            <strong>${esc(city)}</strong>
            <span>${icon("pin", 13)} ${count} active hall${count === 1 ? "" : "s"}</span>
          </a>`).join("")}
        </div>
      </section>

      <section class="event-section"><div class="container"><div class="section-heading"><div><h2>Event Categories</h2><p>Find a marriage hall suited to your celebration.</p></div></div><div class="event-categories">${events.map(([symbol, label]) => `<a href="#/halls?eventType=${encodeURIComponent(label)}">${icon(symbol, 26)}<span>${label}</span>${icon("chevron-right", 14)}</a>`).join("")}</div></div></section>

      <section class="container process-section">
        <div class="section-heading"><div><h2>How HallBook Works</h2><p>Simple venue discovery and direct owner connection without payment middlemen.</p></div></div>
        <div class="process-grid">
          <div>${icon("search", 25)}<h3>1. Discover &amp; compare</h3><p>Browse detailed venue profiles with photos, seating and dining capacity, AC options, parking, and estimated rental rates.</p></div>
          <div>${icon("calendar", 25)}<h3>2. Check availability</h3><p>Inspect each hall’s availability calendar showing available, booked, and blocked dates updated by the HallBook administrator.</p></div>
          <div>${icon("phone", 25)}<h3>3. Enquire or contact owner</h3><p>Call or message the hall owner directly using the published contact details, or submit a formal enquiry and track updates in your dashboard.</p></div>
        </div>
      </section>

      <section class="container benefits-section">
        <div class="section-heading"><div><h2>Platform Benefits</h2><p>Designed for families planning weddings and hall owners looking for genuine enquiries.</p></div></div>
        <div class="benefits-grid">
          <div class="benefit-card">${icon("shield", 24)}<h3>Curated &amp; verified</h3><p>Every hall listing is reviewed and published centrally by HallBook’s administrator for consistent, accurate information.</p></div>
          <div class="benefit-card">${icon("calendar", 24)}<h3>Clear date indicators</h3><p>Color-coded calendars help families shortlist open dates before reaching out to hall owners.</p></div>
          <div class="benefit-card">${icon("phone", 24)}<h3>Direct owner access</h3><p>Connect by phone, WhatsApp, or email with the hall owner—no hidden broker fees or online checkout lock-in.</p></div>
          <div class="benefit-card">${icon("check-circle", 24)}<h3>Tracked enquiries</h3><p>Submit your event requirements once and follow status updates from Pending and Contacted to Confirmed.</p></div>
        </div>
      </section>

      <section class="container owner-cta">
        <div><h2>Want to list your marriage hall on HallBook?</h2><p>Send your venue details, photos, facilities, and contact numbers to our administrator to get published on the directory.</p></div>
        <a class="btn btn-gold" href="#/contact?type=list-hall">List Your Hall ${icon("arrow-right", 16)}</a>
      </section>`;

    const form = document.querySelector("#home-search");
    const dateField = form.elements.date;
    dateField.addEventListener("input", () => dateField.parentElement.classList.toggle("has-value", !!dateField.value));
    form.onsubmit = event => {
      event.preventDefault();
      const query = new URLSearchParams();
      for (const [key, value] of new FormData(form)) if (value) query.set(key, value);
      HB.go("halls" + (query.size ? "?" + query : ""));
    };

    let slide = 0;
    const gallery = document.querySelector("#hero-gallery");
    function showSlide() {
      const hall = featured[slide];
      if (!hall) return;
      const photo = app.querySelector(".hero-photo");
      photo.src = String(hall.id) === "1" ? "assets/images/hero.jpg" : hall.images[0];
      photo.alt = hall.name + ", " + hall.city;
      gallery.innerHTML = `<a href="#/hall-details?id=${encodeURIComponent(hall.id)}" class="hero-location">${icon("pin", 14)} ${esc(hall.name)}, ${esc(hall.city)}</a><div class="hero-controls"><button aria-label="Previous featured venue" data-prev>${icon("chevron-left", 16)}</button><span>${String(slide + 1).padStart(2, "0")} <i>/</i> ${String(featured.length).padStart(2, "0")}</span><button aria-label="Next featured venue" data-next>${icon("chevron-right", 16)}</button></div>`;
      gallery.querySelector("[data-prev]").onclick = () => { slide = (slide + featured.length - 1) % featured.length; showSlide(); };
      gallery.querySelector("[data-next]").onclick = () => { slide = (slide + 1) % featured.length; showSlide(); };
    }
    showSlide();
  };

  routes.about = async () => {
    app.innerHTML = `<div class="container public-page about-page"><nav class="breadcrumb"><a href="#/home">Home</a> / About Us</nav>
      <section class="about-intro">
        <div>
          <p class="kicker">About HallBook</p>
          <h1>A curated marriage hall directory for every celebration.</h1>
          <p>Founded by Sriram, HallBook brings marriage halls across Trichy, Chennai, Madurai, Coimbatore, Thanjavur, and Salem into one editorial-style listing platform. Hall owners share their venue details with HallBook, and our central administrator publishes verified listings, updates calendars, and coordinates enquiries.</p>
          <div style="display:flex;gap:12px;flex-wrap:wrap;">
            <a class="btn btn-primary" href="#/halls">Browse Marriage Halls ${icon("arrow-right", 16)}</a>
            <a class="btn btn-outline" href="#/contact?type=list-hall">List Your Hall</a>
          </div>
        </div>
        <img src="assets/images/venue-2.jpg" alt="A curated marriage hall prepared for a wedding celebration">
      </section>
      <div class="process-grid about-benefits">
        <div>${icon("users")}<h3>For families &amp; customers</h3><p>Explore every hall freely without signing up. Compare seating, dining, AC, parking, and availability, then contact owners directly or submit an enquiry.</p></div>
        <div>${icon("building")}<h3>For marriage hall owners</h3><p>No dashboard complexity—submit your venue details through our List Your Hall form and let HallBook showcase your hall to families.</p></div>
        <div>${icon("shield")}<h3>Centralized curation</h3><p>All listings, availability notes, and enquiry statuses are maintained by a single HallBook administrator with zero online payment charges.</p></div>
      </div>
    </div>`;
  };

  routes.contact = async params => {
    const initialMode = params.get("type") === "list-hall" ? "list-hall" : "general";

    function renderForm(mode) {
      const isHall = mode === "list-hall";
      const target = document.getElementById("contact-form-container");
      target.innerHTML = isHall
        ? `<form class="panel form-grid" id="contact-form">
            <div class="span-all">
              <h2 style="font-size:1.75rem;">List Your Marriage Hall</h2>
              <p class="muted" style="margin-top:4px;">Hall owners: share your venue details below. Our administrator (Sriram) will review and publish your hall on HallBook.</p>
            </div>
            <label class="field">Owner name<input name="ownerName" required minlength="2" maxlength="100" placeholder="e.g., Sundaram Natarajan"></label>
            <label class="field">Business / Management name<input name="businessName" required minlength="2" maxlength="120" placeholder="e.g., Cauvery Heritage Venues"></label>
            <label class="field">Marriage hall name<input name="hallName" required minlength="2" maxlength="120" placeholder="e.g., Sri Lakshmi Mahal"></label>
            <label class="field">Location / City<input name="location" required minlength="2" maxlength="100" placeholder="e.g., Trichy"></label>
            <label class="field">Phone number<input type="tel" name="phone" required inputmode="tel" pattern="(?:\\+91[ ]?)?[0-9]{10}" title="Enter 10 digits, optionally preceded by +91."></label>
            <label class="field">Email address<input type="email" name="email" required></label>
            <label class="field span-all">Hall details &amp; message<textarea name="message" required minlength="5" maxlength="3000" rows="5" placeholder="Mention seating capacity, dining capacity, AC/Non-AC, parking, and estimated daily rental..."></textarea></label>
            <p class="form-error span-all" role="alert"></p>
            <div class="span-all"><button class="btn btn-primary" type="submit">Submit Hall Listing Request ${icon("arrow-right", 16)}</button></div>
            <p class="span-all muted" id="contact-result" role="status">Your listing request will be saved for manual verification by the HallBook administrator.</p>
          </form>`
        : `<form class="panel form-grid" id="contact-form">
            <div class="span-all">
              <h2 style="font-size:1.75rem;">General Contact Form</h2>
              <p class="muted" style="margin-top:4px;">Have a question about HallBook or finding a venue? Send a message to our team.</p>
            </div>
            <label class="field">Full name<input name="name" required minlength="2" maxlength="100" autocomplete="name"></label>
            <label class="field">Email address<input type="email" name="email" required autocomplete="email"></label>
            <label class="field">Mobile number<input type="tel" name="phone" required inputmode="tel" pattern="(?:\\+91[ ]?)?[0-9]{10}" title="Enter 10 digits, optionally preceded by +91." autocomplete="tel"></label>
            <label class="field">Subject<input name="subject" required minlength="3" maxlength="120"></label>
            <label class="field span-all">Message<textarea name="message" required minlength="5" maxlength="3000" rows="5"></textarea></label>
            <p class="form-error span-all" role="alert"></p>
            <div class="span-all"><button class="btn btn-primary" type="submit">Send Message ${icon("arrow-right", 16)}</button></div>
            <p class="span-all muted" id="contact-result" role="status">Messages are saved in the database for administrator review.</p>
          </form>`;

      const form = document.getElementById("contact-form");
      const errorBox = form.querySelector(".form-error");
      form.onsubmit = async event => {
        event.preventDefault();
        errorBox.textContent = "";
        const btn = form.querySelector('[type="submit"]');
        btn.disabled = true;
        try {
          const payload = Object.fromEntries(new FormData(form));
          payload.type = isHall ? "list-hall" : "general";
          await HBApi.submitContactMessage(payload);
          form.reset();
          document.getElementById("contact-result").textContent = isHall
            ? "Your hall listing request has been saved. Our administrator will manually verify the details before publishing."
            : "Your message has been saved and is now visible to the HallBook administrator.";
          HB.toast(isHall ? "Hall listing request submitted." : "Message sent successfully.");
        } catch (err) {
          errorBox.textContent = err.message;
        } finally {
          btn.disabled = false;
        }
      };
    }

    app.innerHTML = `<div class="container public-page">
      <nav class="breadcrumb"><a href="#/home">Home</a> / Contact</nav>
      <div class="page-heading">
        <h1>Contact &amp; List Your Hall</h1>
        <p>Marriage hall owners can submit venue details to be listed on HallBook, and customers can send general enquiries.</p>
      </div>
      <div class="contact-tabs" role="tablist" aria-label="Contact options">
        <button type="button" role="tab" id="tab-list-hall" class="${initialMode === "list-hall" ? "is-active" : ""}" aria-selected="${initialMode === "list-hall"}">List Your Hall (For Owners)</button>
        <button type="button" role="tab" id="tab-general" class="${initialMode === "general" ? "is-active" : ""}" aria-selected="${initialMode === "general"}">General Enquiry (For Customers)</button>
      </div>
      <div class="contact-layout">
        <aside class="contact-aside">
          <h2>HallBook Desk</h2>
          <p>${icon("user", 18)} Sriram · Central Administrator</p>
          <p>${icon("mail", 18)} hello@hallbook.test</p>
          <p>${icon("phone", 18)} +91 90000 00001</p>
          <p>${icon("pin", 18)} 12 Cathedral Road, Chennai</p>
          <small>Sample demonstration contact details. Messages are saved in the backend SQLite database for administrator review.</small>
        </aside>
        <div id="contact-form-container"></div>
      </div>
    </div>`;

    const tabHall = document.getElementById("tab-list-hall");
    const tabGen = document.getElementById("tab-general");
    tabHall.onclick = () => {
      tabHall.classList.add("is-active"); tabHall.setAttribute("aria-selected", "true");
      tabGen.classList.remove("is-active"); tabGen.setAttribute("aria-selected", "false");
      renderForm("list-hall");
    };
    tabGen.onclick = () => {
      tabGen.classList.add("is-active"); tabGen.setAttribute("aria-selected", "true");
      tabHall.classList.remove("is-active"); tabHall.setAttribute("aria-selected", "false");
      renderForm("general");
    };

    renderForm(initialMode);
  };
})();
