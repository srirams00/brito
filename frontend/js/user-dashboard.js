/* Customer workspace (dashboard, enquiries, profile & password change). */
(function () {
  "use strict";

  const { esc, link, dateTime } = HB;
  const { field, contactFields, bindForm, errorArea } = HB.accountForms;
  const detailsRoute = (enquiry) => "user/enquiry-details?id=" + encodeURIComponent(enquiry.id);

  function cancelAction(enquiry) {
    const st = String(enquiry.status || "").toLowerCase();
    return ["pending", "contacted"].includes(st)
      ? `<button class="hb-cancel-action" type="button" data-cancel-enquiry="${esc(enquiry.id)}">Cancel enquiry</button>` : "";
  }

  function enquiryCard(enquiry) {
    const { status } = HB.ownerUI;
    return `<article class="hb-record">
      <div class="hb-record-main">
        <div class="hb-record-heading">
          <span class="hb-ref">${esc(enquiry.reference)}</span>
          ${status(enquiry.status)}
        </div>
        <h3>${esc(enquiry.hallName)}</h3>
        <p>${esc(enquiry.eventType)} · ${esc(enquiry.guests)} guests</p>
      </div>
      <div class="hb-record-dates">
        <span>${esc(dateTime(enquiry.start))}</span>
        <small>to ${esc(dateTime(enquiry.end))}</small>
      </div>
      <div class="hb-record-amount">
        <small>Administrator response</small>
        <span style="font-size:.84rem;color:var(--ink);">${esc(enquiry.adminResponse || "Awaiting administrator update")}</span>
      </div>
      <div class="hb-record-actions">
        <a href="${link(detailsRoute(enquiry))}">View Details</a>
        ${cancelAction(enquiry)}
      </div>
    </article>`;
  }

  function bindCancellations(refresh) {
    HB.app.querySelectorAll("[data-cancel-enquiry]").forEach((button) => {
      button.addEventListener("click", async () => {
        if (!await HB.confirm("Cancel this enquiry?", "This enquiry will be marked as cancelled.", "Cancel enquiry")) return;
        try {
          button.disabled = true;
          await HBApi.cancelEnquiry(button.dataset.cancelEnquiry);
          HB.toast("Enquiry cancelled.", "success");
          await refresh();
        } catch (error) {
          HB.toast(error.message, "error");
          button.disabled = false;
        }
      });
    });
  }

  async function dashboard() {
    const data = await HBApi.getUserDashboard();
    const s = data.stats || {};
    const recent = data.recent_enquiries || [];
    const upcoming = data.upcoming_events || [];
    const { stat, empty, table } = HB.ownerUI;

    const stats = [
      ["Total enquiries", s.total_enquiries || 0],
      ["Pending", s.pending_enquiries || 0],
      ["Contacted", s.contacted_enquiries || 0],
      ["Confirmed", s.confirmed_enquiries || 0],
      ["Rejected", s.rejected_enquiries || 0],
      ["Cancelled", s.cancelled_enquiries || 0]
    ];

    const upcomingCards = upcoming.map((bk) => `<div class="hb-upcoming">
      <div>
        <small>${esc(bk.reference)} · ${esc(bk.event_type)} · ${esc(bk.guest_count)} guests</small>
        <h3>${esc(bk.hall_name)}</h3>
        <span>${esc(dateTime(bk.start_datetime))} to ${esc(dateTime(bk.end_datetime))}</span>
      </div>
    </div>`).join("");

    const rows = recent.map((enq) => `<tr>
      <td><strong>${esc(enq.hallName)}</strong><small>${esc(enq.reference)}</small></td>
      <td>${esc(enq.eventType)}</td>
      <td>${esc(dateTime(enq.start))}</td>
      <td>${esc(enq.guests)}</td>
      <td>${HB.ownerUI.status(enq.status)}</td>
      <td><a href="${link(detailsRoute(enq))}">View Details</a></td>
    </tr>`).join("");

    HB.app.innerHTML = HB.dashboardShell("Customer Dashboard", `
      <div class="dash-welcome">
        <div>
          <h2>Welcome, ${esc(HBApi.getSession().name.split(" ")[0])}</h2>
          <p>Submit marriage hall enquiries and track confirmation updates from HallBook.</p>
        </div>
        <a class="btn btn-primary" href="${link("halls")}">Browse Marriage Halls</a>
      </div>
      <div class="dash-stats hb-user-stats">${stats.map(([label, value]) => stat(label, value)).join("")}</div>
      <section class="dash-panel">
        <header><h2>Confirmed Upcoming Events</h2></header>
        ${upcomingCards || empty("Confirmed bookings for your upcoming events will appear here.")}
      </section>
      <section class="dash-panel">
        <header><h2>Recent Enquiries</h2><a href="${link("user/my-enquiries")}">View all</a></header>
        ${rows ? table(["Marriage Hall", "Event", "Preferred Date", "Guests", "Status", "Details"], rows) : empty("No enquiries submitted yet.", "halls", "Browse halls")}
      </section>`);
  }

  async function myEnquiries() {
    const enquiries = await HBApi.getUserEnquiries();
    HB.app.innerHTML = HB.dashboardShell("My Enquiries", `
      <section class="dash-panel">
        <header>
          <h2>Submitted Enquiries <span class="hb-count">(${enquiries.length})</span></h2>
          <a href="${link("halls")}">Browse halls</a>
        </header>
        ${enquiries.length
          ? `<div class="hb-records">${enquiries.map(enquiryCard).join("")}</div>`
          : HB.ownerUI.empty("You haven’t submitted any hall enquiries yet.", "halls", "Browse halls")}
      </section>`);
    bindCancellations(myEnquiries);
  }

  async function enquiryDetails(params) {
    const id = params.get("id");
    if (!id) {
      HB.go("user/my-enquiries");
      return;
    }
    let enquiry;
    try {
      enquiry = await HBApi.getUserEnquiry(id);
    } catch {
      HB.app.innerHTML = HB.dashboardShell("Enquiry Details", HB.ownerUI.empty("This enquiry was not found in your account.", "user/my-enquiries", "My Enquiries"));
      return;
    }

    const st = String(enquiry.status || "").toLowerCase();
    const list = [
      ["Reference number", enquiry.reference],
      ["Marriage hall", enquiry.hallName],
      ["Event type", enquiry.eventType],
      ["Expected guests", enquiry.guests],
      ["Preferred start", dateTime(enquiry.start)],
      ["Preferred end", dateTime(enquiry.end)],
      ["Customer name", enquiry.name],
      ["Email address", enquiry.email],
      ["Mobile number", enquiry.phone],
      ["Additional requirements", enquiry.requirements || "None"],
      ["Customer message", enquiry.message || "None"],
      ["Administrator response", enquiry.adminResponse || enquiry.rejection_reason || "No response note added yet."]
    ];

    const statusCopy = {
      pending: "Your enquiry has been received by the HallBook administrator. It does not automatically reserve the hall.",
      contacted: "The administrator has followed up on your enquiry. Please coordinate with the hall owner for final confirmation.",
      confirmed: "The HallBook administrator has recorded confirmation received from the hall owner for this date.",
      rejected: "This enquiry could not be accommodated. Check the administrator response below.",
      cancelled: "This enquiry has been cancelled."
    };

    HB.app.innerHTML = HB.dashboardShell("Enquiry Details", `
      <a class="hb-backlink" href="${link("user/my-enquiries")}">← &nbsp; My Enquiries</a>
      <section class="dash-panel hb-book-detail">
        <div class="hb-record-heading">
          <span class="hb-ref">${esc(enquiry.reference)}</span>
          ${HB.ownerUI.status(enquiry.status)}
        </div>
        <h2>${esc(enquiry.hallName)}</h2>
        <p class="hb-status-message">${esc(statusCopy[st] || "")}</p>
        ${enquiry.owner_name ? `<p style="font-size:.88rem;color:var(--muted);margin-bottom:14px;">Hall owner contact (sample): <strong>${esc(enquiry.owner_name)}</strong> (${esc(enquiry.business_name || "")}) · +91 ${esc(enquiry.owner_phone)}</p>` : ""}
        ${HB.ownerUI.detailList(list)}
        <div class="hb-details-actions">
          ${cancelAction(enquiry)}
          <a class="btn btn-outline" href="${link("user/my-enquiries")}">All Enquiries</a>
        </div>
      </section>`);
    bindCancellations(() => enquiryDetails(params));
  }

  async function profileView() {
    const account = await HBApi.getMe();
    const isAdmin = account.role === "admin";
    HB.app.innerHTML = HB.dashboardShell(isAdmin ? "Administrator Profile" : "My Profile", `
      <section class="dash-panel hb-profile-panel">
        <header><h2>${isAdmin ? "Central Administrator Account" : "Customer Contact Details"}</h2></header>
        <form id="hb-profile-form" class="hb-account-form">
          <div class="hb-form-grid">${contactFields(account, isAdmin)}</div>
          ${errorArea}
          <div class="hb-profile-actions"><button type="submit" class="btn btn-primary">Save Changes</button></div>
        </form>
      </section>
      <section class="dash-panel hb-profile-panel">
        <header><h2>Change Password</h2></header>
        <form id="hb-password-form" class="hb-account-form">
          <div class="hb-form-grid">
            ${field("current_password", "Current password", { type: "password", autocomplete: "current-password", wide: true })}
            ${field("new_password", "New password", { type: "password", autocomplete: "new-password", attributes: 'minlength="8"', hint: "At least 8 characters with letters and numbers." })}
            ${field("confirm_password", "Confirm new password", { type: "password", autocomplete: "new-password" })}
          </div>
          ${errorArea}
          <div class="hb-profile-actions"><button type="submit" class="btn btn-outline">Update Password</button></div>
        </form>
      </section>`);

    bindForm(HB.app.querySelector("#hb-profile-form"), async (values) => {
      await HBApi.updateProfile(values);
      HB.toast("Profile updated.", "success");
      await profileView();
    }, "Saving changes…");

    bindForm(HB.app.querySelector("#hb-password-form"), async (values, form) => {
      await HBApi.changePassword(values);
      form.reset();
      HB.toast("Password updated successfully.", "success");
    }, "Updating password…");
  }

  HB.profileView = profileView;
  HB.routes["user/dashboard"] = dashboard;
  HB.routes["user/my-enquiries"] = myEnquiries;
  HB.routes["user/my-bookings"] = myEnquiries;
  HB.routes["user/enquiry-details"] = enquiryDetails;
  HB.routes["user/booking-details"] = enquiryDetails;
  HB.routes["user/profile"] = profileView;
  HB.routes["admin/profile"] = profileView;
})();
