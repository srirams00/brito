(() => {
  "use strict";
  const { esc, icon } = HB;
  const dayKey = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-");
  const shiftDay = (iso, offset) => { const d = new Date(iso + "T12:00"); d.setDate(d.getDate() + offset); return dayKey(d); };

  function dayPeriods(data, date) {
    const from = date + "T00:00";
    const until = shiftDay(date, 1) + "T00:00";
    return [...data.bookings, ...data.blocks.map(block => ({ ...block, status: "Blocked" }))]
      .filter(row => row.start < until && row.end > from)
      .sort((a, b) => a.start.localeCompare(b.start))
      .map(row => ({
        ...row,
        time: (row.start <= from ? "00:00" : row.start.slice(11, 16)) + "–" + (row.end >= until ? "24:00" : row.end.slice(11, 16))
      }));
  }

  HB.mountCalendar = async (element, hallId, options = {}) => {
    const data = await HBApi.getAvailability(hallId, Boolean(options.asAdmin));
    if (!element.isConnected) return;
    let selected = /^\d{4}-\d{2}-\d{2}$/.test(options.selected || "") ? options.selected : HB.today();
    let month = new Date(selected + "T12:00");
    month.setDate(1);

    function draw() {
      const year = month.getFullYear(), index = month.getMonth();
      const days = new Date(year, index + 1, 0).getDate();
      const offset = (month.getDay() + 6) % 7;
      // Green: Available, Red: Booked, Gray: Unavailable or blocked
      const names = { Available: "Available", Confirmed: "Booked", Blocked: "Unavailable / Blocked" };
      const colours = statuses => statuses.map(s => `<i class="cal-dot cal-${s.toLowerCase()}" aria-hidden="true"></i>`).join("");
      let cells = '<span class="cal-pad"></span>'.repeat(offset);

      for (let i = 1; i <= days; i++) {
        const key = dayKey(new Date(year, index, i));
        const records = dayPeriods(data, key);
        const statuses = [...new Set(records.map(r => ["confirmed", "completed"].includes(String(r.status).toLowerCase()) ? "Confirmed" : "Blocked"))];
        if (!statuses.length) statuses.push("Available");
        const past = key < HB.today();
        cells += `<button type="button" data-day="${key}" class="cal-day ${selected === key ? "selected" : ""} ${past ? "past" : ""}" ${past ? "disabled" : ""} aria-pressed="${selected === key}" aria-label="${HB.date(key)}, ${statuses.map(s => names[s]).join(", ")}"><span>${i}</span><span class="cal-dots">${colours(statuses)}</span></button>`;
      }

      const list = dayPeriods(data, selected);
      element.innerHTML = `<div class="hb-calendar">
        <div class="cal-head">
          <h3>${month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h3>
          <div>
            <button class="icon-button" type="button" data-month="-1" aria-label="Previous month">${icon("chevron-left", 16)}</button>
            <button class="icon-button" type="button" data-month="1" aria-label="Next month">${icon("chevron-right", 16)}</button>
          </div>
        </div>
        <div class="cal-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(day => `<b class="cal-weekday">${day}</b>`).join("")}${cells}</div>
        <div class="cal-legend">
          <span>${colours(["Available"])} Green: Available</span>
          <span>${colours(["Confirmed"])} Red: Booked</span>
          <span>${colours(["Blocked"])} Gray: Unavailable / Blocked</span>
        </div>
        ${data.last_updated ? `<p class="muted" style="font-size:.75rem;margin-bottom:8px;">Last updated: ${esc(HB.dateTime(data.last_updated))} (${esc(data.timezone || "Asia/Kolkata")})</p>` : ""}
        <div class="cal-agenda" aria-live="polite">
          <b>${HB.date(selected)}</b>
          ${list.length
            ? `<ul>${list.map(r => {
                const norm = ["confirmed", "completed"].includes(String(r.status).toLowerCase()) ? "Confirmed" : "Blocked";
                return `<li>${colours([norm])}<strong>${esc(r.time)}</strong> ${names[norm]}${r.reason ? " · " + esc(r.reason) : ""}</li>`;
              }).join("")}</ul>`
            : "<p>Available throughout the day (pending final confirmation with the hall owner).</p>"}
        </div>
      </div>`;

      element.querySelectorAll("[data-month]").forEach(b => b.onclick = () => {
        month = new Date(year, index + Number(b.dataset.month), 1, 12);
        draw();
      });
      element.querySelectorAll("[data-day]").forEach(b => b.onclick = () => {
        selected = b.dataset.day;
        draw();
        element.querySelector('[data-day="' + selected + '"]').focus({ preventScroll: true });
        options.onSelect?.(selected);
      });
    }
    draw();
  };

  HB.routes.availability = async params => {
    const halls = await HBApi.getHalls();
    const hall = halls.find(h => String(h.id) === params.get("id")) || halls[0];
    if (!hall) {
      HB.app.innerHTML = '<div class="container public-page"><h1>Check availability</h1><p class="empty-state">No active marriage halls are available yet.</p></div>';
      return;
    }
    const rawDate = params.get("date");
    const date = rawDate && rawDate >= HB.today() && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : shiftDay(HB.today(), 1);
    const occupied = await HBApi.getAvailability(hall.id);

    HB.app.innerHTML = `<div class="container public-page">
      <nav class="breadcrumb"><a href="#/home">Home</a> / Check Availability</nav>
      <div class="page-heading">
        <h1>Check Hall Availability</h1>
        <p>Select a marriage hall and inspect its calendar. Availability is updated manually by the HallBook administrator based on reports from hall owners.</p>
      </div>
      <div class="availability-layout">
        <section class="panel calendar-panel">
          <label class="field cal-select">Marriage hall
            <select id="public-cal-hall">
              ${halls.map(h => `<option value="${esc(h.id)}" ${h === hall ? "selected" : ""}>${esc(h.name)} · ${esc(h.city)}</option>`).join("")}
            </select>
          </label>
          <div id="public-calendar"></div>
          <p class="muted" style="margin-top:14px;font-size:.83rem;border-top:1px solid var(--line);padding-top:12px;">
            <strong>Note:</strong> Availability shown here is based on the latest information provided by the administrator and should be confirmed directly with the hall owner (${esc(hall.ownerName)}, +91 ${esc(hall.ownerPhone)} · sample contact).
          </p>
        </section>
        <aside class="schedule-aside">
          <a href="#/hall-details?id=${encodeURIComponent(hall.id)}"><img src="${esc(hall.images[0])}" alt="${esc(hall.name)}"></a>
          <div class="schedule-body">
            <span class="venue-location">${icon("pin", 14)} ${esc(hall.city)}</span>
            <h2>${esc(hall.name)}</h2>
            <p class="muted">Check a specific date &amp; time slot</p>
            <form id="period-check">
              <div class="form-grid">
                <label class="field">Start date<input type="date" name="startDate" min="${HB.today()}" value="${date}" required></label>
                <label class="field">Start time<input type="time" name="startTime" value="09:00" required></label>
                <label class="field">End date<input type="date" name="endDate" min="${date}" value="${date}" required></label>
                <label class="field">End time<input type="time" name="endTime" value="17:00" required></label>
              </div>
              <p class="form-error" role="alert"></p>
              <button class="btn btn-primary" type="submit">Check Date Availability ${icon("arrow-right", 16)}</button>
              <div class="period-result" aria-live="polite"></div>
            </form>
          </div>
        </aside>
      </div>
    </div>`;

    const form = HB.app.querySelector("#period-check");
    const result = form.querySelector(".period-result");
    const error = form.querySelector(".form-error");
    const clear = () => { result.innerHTML = ""; error.textContent = ""; };

    function alignDates() {
      form.elements.endDate.min = form.elements.startDate.value || HB.today();
      if (form.elements.endDate.value < form.elements.startDate.value) {
        form.elements.endDate.value = form.elements.startDate.value;
      }
      clear();
    }

    form.elements.startDate.onchange = alignDates;
    form.oninput = clear;
    document.querySelector("#public-cal-hall").onchange = event => {
      const next = new URLSearchParams(params);
      next.set("id", event.target.value);
      HB.go("availability?" + next);
    };

    form.onsubmit = event => {
      event.preventDefault();
      clear();
      const f = form.elements;
      const start = f.startDate.value + "T" + f.startTime.value;
      const end = f.endDate.value + "T" + f.endTime.value;
      try {
        HBValidation.period(start, end);
        const conflicts = [...occupied.bookings.filter(b => ["confirmed", "completed"].includes(String(b.status).toLowerCase())), ...occupied.blocks];
        if (conflicts.some(b => HBValidation.overlaps(start, end, b.start, b.end))) {
          throw new Error("Part of this period is marked booked or unavailable. Choose different dates or times.");
        }
        const query = new URLSearchParams({ id: hall.id, start, end });
        if (params.has("eventType")) query.set("eventType", params.get("eventType"));
        result.innerHTML = `<p>${icon("check-circle", 17)} This period appears open on the calendar. Confirm final availability with the hall owner.</p>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <a class="btn btn-primary" href="#/enquiry?${esc(query)}">Send Enquiry ${icon("arrow-right", 16)}</a>
            <a class="btn btn-outline" href="#/hall-details?id=${encodeURIComponent(hall.id)}">Hall Details</a>
          </div>`;
      } catch (err) {
        error.textContent = err.message;
      }
    };

    await HB.mountCalendar(document.querySelector("#public-calendar"), hall.id, {
      selected: date,
      onSelect: value => {
        form.elements.startDate.value = form.elements.endDate.value = value;
        alignDates();
      }
    });
  };
})();
