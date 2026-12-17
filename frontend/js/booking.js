/* Customer enquiry submission module (no automatic reservation or online payment). */
(function () {
  "use strict";

  const { esc, link, money, icon } = HB;
  const { field, bindForm, errorArea } = HB.accountForms;

  function initialDateTime(value) {
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value || "") && !Number.isNaN(Date.parse(value))
      ? value.split("T") : ["", ""];
  }

  function readPeriod(form) {
    const { startDate, endDate, startTime, endTime } = form.elements;
    return {
      start: startDate.value && startTime.value ? `${startDate.value}T${startTime.value}` : "",
      end: endDate.value && endTime.value ? `${endDate.value}T${endTime.value}` : ""
    };
  }

  function conflictWarning(start, end, availability) {
    if (!start || !end) return "";
    if (new Date(start) <= new Date()) return "Choose an event start date and time in the future.";
    if (end <= start) return "Choose an end date and time after the start.";
    const occupied = [
      ...availability.blocks,
      ...availability.bookings.filter((b) => ["confirmed", "completed"].includes(String(b.status).toLowerCase()))
    ];
    const overlap = occupied.find((period) => start < period.end && end > period.start);
    return overlap
      ? `Note: The calendar shows this hall is booked or unavailable from ${HB.dateTime(overlap.start)} to ${HB.dateTime(overlap.end)}.`
      : "";
  }

  async function enquiryView(params) {
    const account = HBApi.getSession();
    const isCustomer = account?.role === "customer" || account?.role === "user";
    if (!isCustomer) {
      HB.go("login?next=" + encodeURIComponent("enquiry?" + params.toString()));
      return;
    }

    const activeHalls = await HBApi.getHalls();
    if (!activeHalls.length) {
      HB.app.innerHTML = `<section class="hb-unavailable panel"><h1>No active halls available</h1>
        <p>Marriage halls will appear here once published by the administrator.</p><a class="btn btn-primary" href="${link("halls")}">Browse halls</a></section>`;
      return;
    }

    const requestedId = params.get("id");
    let selectedHall = activeHalls.find((h) => String(h.id) === String(requestedId)) || activeHalls[0];
    let availability = await HBApi.getAvailability(selectedHall.id);

    const [startDate, startTime] = initialDateTime(params.get("start"));
    const [endDate, endTime] = initialDateTime(params.get("end"));
    const dateAttributes = `min="${HB.today()}"`;
    const eventChoices = [["", "Select an event type"], ...HBValidation.eventTypes.map((event) => [event, event])];
    const hallChoices = activeHalls.map((h) => [h.id, `${h.name} (${h.city} · ${h.capacity} seats)`]);

    HB.app.innerHTML = `<div class="hb-book-wrap">
      <a class="hb-backlink" href="${link("hall-details?id=" + encodeURIComponent(selectedHall.id))}">← &nbsp; Back to hall details</a>
      <header class="hb-book-head">
        <h1>Send Marriage Hall Enquiry</h1>
        <p>Submit your event details to enquire about availability. Submitting an enquiry does not automatically reserve a hall, and no online payment is collected.</p>
      </header>
      <div class="hb-book-layout">
        <form class="panel hb-book-form hb-account-form" id="hb-enquiry-form">
          <fieldset><legend>Customer Information</legend><div class="hb-form-grid">
            ${field("name", "Customer name", { value: account.name, autocomplete: "name", wide: true, attributes: 'minlength="2" maxlength="100"' })}
            ${field("email", "Email address", { type: "email", value: account.email, autocomplete: "email" })}
            ${field("phone", "Mobile number", { type: "tel", value: account.phone, autocomplete: "tel-national", attributes: 'pattern="(?:\\+91[ ]?)?[0-9]{10}" maxlength="14" title="Enter a 10-digit mobile number."' })}
          </div></fieldset>
          <fieldset><legend>Event &amp; Venue Details</legend><div class="hb-form-grid">
            ${field("hallId", "Selected marriage hall", { choices: hallChoices, value: selectedHall.id, wide: true })}
            ${field("eventType", "Event type", { choices: eventChoices, value: params.get("eventType") || "" })}
            ${field("guests", "Expected number of guests", { type: "number", attributes: `min="1" max="${Number(selectedHall.capacity)}" step="1"` })}
            ${field("startDate", "Preferred event start date", { type: "date", value: startDate, attributes: dateAttributes })}
            ${field("startTime", "Preferred start time", { type: "time", value: startTime || "08:00" })}
            ${field("endDate", "Preferred event end date", { type: "date", value: endDate, attributes: dateAttributes })}
            ${field("endTime", "Preferred end time", { type: "time", value: endTime || "18:00" })}
            ${field("requirements", "Additional requirements (optional)", { type: "textarea", required: false, wide: true, attributes: 'maxlength="1500"' })}
            ${field("message", "Message to administrator / hall owner", { type: "textarea", required: true, wide: true, attributes: 'minlength="5" maxlength="2000"' })}
          </div></fieldset>
          ${errorArea}
          <div class="hb-book-final">
            <p>Final availability and booking confirmation must be arranged directly with the hall owner.</p>
            <button class="btn btn-primary" type="submit">Submit Enquiry</button>
          </div>
        </form>
        <aside class="hb-summary-card panel" id="enquiry-hall-summary"></aside>
      </div>
    </div>`;

    const form = HB.app.querySelector("#hb-enquiry-form");
    const summaryEl = document.getElementById("enquiry-hall-summary");
    const errorBox = form.querySelector("[data-form-error]");

    function renderSummary() {
      const { start, end } = readPeriod(form);
      const estimate = HBValidation.estimate(selectedHall.price, start, end);
      summaryEl.innerHTML = `
        <img src="${esc(selectedHall.images[0] || "assets/images/venue-1.jpg")}" alt="${esc(selectedHall.name)}">
        <div class="hb-summary-content">
          <p class="hb-summary-city">${esc(selectedHall.city)}</p>
          <h2>${esc(selectedHall.name)}</h2>
          <p>Owner: ${esc(selectedHall.ownerName)} (${esc(selectedHall.businessName)})</p>
          <dl class="hb-details-list">
            <div><dt>Seating capacity</dt><dd>${esc(selectedHall.capacity)} guests</dd></div>
            <div><dt>Dining capacity</dt><dd>${esc(selectedHall.dining)} guests</dd></div>
            <div><dt>Estimated daily rental</dt><dd>${money(selectedHall.price)}</dd></div>
            <div><dt>Owner phone (sample)</dt><dd>+91 ${esc(selectedHall.ownerPhone)}</dd></div>
          </dl>
          <div class="hb-estimate"><span>Estimated rental</span><strong id="hb-estimate" aria-live="polite">${estimate ? money(estimate) : "—"}</strong></div>
          <p class="hb-estimate-note">Indicative estimate only. No online payment is collected.</p>
          <a class="hb-text-action" href="${link("availability?id=" + encodeURIComponent(selectedHall.id))}">Check availability calendar</a>
        </div>`;
    }

    function updatePeriodHint() {
      if (form.elements.startDate.value) {
        form.elements.endDate.min = form.elements.startDate.value;
      }
      renderSummary();
      const { start, end } = readPeriod(form);
      errorBox.textContent = conflictWarning(start, end, availability);
    }

    form.elements.hallId.addEventListener("change", async () => {
      const nextHall = activeHalls.find((h) => String(h.id) === String(form.elements.hallId.value));
      if (!nextHall) return;
      selectedHall = nextHall;
      form.elements.guests.max = String(selectedHall.capacity);
      availability = await HBApi.getAvailability(selectedHall.id);
      updatePeriodHint();
    });

    ["startDate", "endDate", "startTime", "endTime"].forEach((name) => {
      form.elements[name].addEventListener("change", () => {
        if (name === "startDate" && !form.elements.endDate.value) {
          form.elements.endDate.value = form.elements.startDate.value;
        }
        updatePeriodHint();
      });
    });

    bindForm(form, async (data) => {
      const { start, end } = readPeriod(form);
      HBValidation.period(start, end);
      const enquiry = await HBApi.createEnquiry({
        hallId: selectedHall.id,
        name: data.name.trim(),
        email: data.email.trim(),
        phone: data.phone.trim(),
        eventType: data.eventType,
        guests: Number(data.guests),
        start,
        end,
        requirements: data.requirements.trim(),
        message: data.message.trim()
      });

      HB.toast(`Enquiry ${enquiry.reference} submitted.`, "success");
      HB.app.innerHTML = `<div class="container public-page">
        <section class="panel" style="max-width:740px;margin:auto;text-align:center;padding:36px;">
          <div style="color:var(--success);margin-bottom:12px;">${icon("check-circle", 44)}</div>
          <h1>Enquiry Submitted Successfully</h1>
          <p style="margin:12px 0;font-size:1.05rem;">Reference Number: <strong>${esc(enquiry.reference)}</strong></p>
          <p class="muted" style="max-width:56ch;margin:0 auto 18px;">
            Your enquiry for <strong>${esc(selectedHall.name)}</strong> (${esc(HB.dateTime(enquiry.start))} to ${esc(HB.dateTime(enquiry.end))}) has been submitted with status <strong>Pending</strong>.
            Submitting an enquiry does not automatically reserve the hall—final availability and booking confirmation must be arranged directly with the hall owner (${esc(selectedHall.ownerName)}, +91 ${esc(selectedHall.ownerPhone)} · sample contact).
          </p>
          <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin-top:22px;">
            <a class="btn btn-primary" href="${link("user/enquiry-details?id=" + encodeURIComponent(enquiry.id))}">View Enquiry Details</a>
            <a class="btn btn-outline" href="${link("user/my-enquiries")}">Go to My Enquiries</a>
            <a class="btn btn-outline" href="${link("halls")}">Browse More Halls</a>
          </div>
        </section>
      </div>`;
    }, "Submitting enquiry…");

    updatePeriodHint();
  }

  HB.routes.enquiry = enquiryView;
  HB.routes.booking = enquiryView;
})();
