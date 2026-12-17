/* Central admin enquiry management, bookings, manual offline bookings, availability, and customers. */
(() => {
  'use strict';
  const H = window.HB;
  const api = window.HBApi;
  const ui = H.ownerUI;
  const e = H.esc;

  function action(label, id, name, important = false) {
    return `<button type="button" class="dash-inline-action${important ? ' dash-prominent' : ''}" data-enq-action="${name}" data-id="${e(id)}">${label}</button>`;
  }

  function statusNoteModal(enquiry, mode, refresh) {
    const isConfirm = mode === 'confirm';
    const isReject = mode === 'reject';
    const isNoteOnly = mode === 'response';
    const heading = isConfirm ? 'Record Owner Confirmation & Create Booking'
      : isReject ? 'Reject Enquiry'
      : isNoteOnly ? 'Update Administrator Response'
      : 'Mark Enquiry as Contacted';
    const btnLabel = isConfirm ? 'Confirm & Reserve Dates'
      : isReject ? 'Reject Enquiry'
      : isNoteOnly ? 'Save Response'
      : 'Mark Contacted';

    H.modal(heading, `
      <p><strong>${e(enquiry.reference)}</strong> · ${e(enquiry.name)} (${e(enquiry.hallName)})</p>
      <p class="muted" style="font-size:.85rem;margin-top:4px;">Preferred: ${e(H.dateTime(enquiry.start))} to ${e(H.dateTime(enquiry.end))}</p>
      <form id="enquiry-status-form" class="dash-modal-form" style="margin-top:14px;">
        ${isConfirm ? `
          <div class="dash-form-grid">
            <label class="field">Confirmed start<input type="datetime-local" name="start_datetime" value="${e(String(enquiry.start).slice(0, 16))}" required></label>
            <label class="field">Confirmed end<input type="datetime-local" name="end_datetime" value="${e(String(enquiry.end).slice(0, 16))}" required></label>
          </div>` : ''}
        <label class="field">Administrator response ${isReject || isNoteOnly ? '' : '(optional)'}
          <textarea name="admin_response" rows="3" maxlength="1000" ${isReject || isNoteOnly ? 'required' : ''} placeholder="Add confirmation notes, follow-up details, or rejection reason...">${e(enquiry.adminResponse || '')}</textarea>
        </label>
        <p class="dash-error" role="alert"></p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-outline" data-close-modal>Cancel</button>
          <button class="btn btn-primary" type="submit">${e(btnLabel)}</button>
        </div>
      </form>
    `);

    const form = document.getElementById('enquiry-status-form');
    form.querySelector('[data-close-modal]').onclick = () => H.closeModal();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      const errBox = form.querySelector('[role="alert"]');
      errBox.textContent = '';
      submit.disabled = true;
      try {
        const note = form.elements.admin_response.value.trim();
        if (isConfirm) {
          await api.confirmEnquiry(enquiry.id, {
            start_datetime: form.elements.start_datetime.value,
            end_datetime: form.elements.end_datetime.value,
            admin_response: note
          });
          H.toast(`Enquiry ${enquiry.reference} confirmed and booking created.`);
        } else if (isReject) {
          await api.rejectEnquiry(enquiry.id, note);
          H.toast(`Enquiry ${enquiry.reference} rejected.`);
        } else if (isNoteOnly) {
          await api.updateEnquiryResponse(enquiry.id, note);
          H.toast(`Response saved for ${enquiry.reference}.`);
        } else {
          await api.markEnquiryContacted(enquiry.id, note);
          H.toast(`Enquiry ${enquiry.reference} marked as contacted.`);
        }
        H.closeModal();
        await refresh();
      } catch (error) {
        errBox.textContent = error.message;
        submit.disabled = false;
      }
    });
  }

  H.routes['admin/enquiries'] = async params => {
    const [halls, initial] = await Promise.all([
      api.getHalls({ includeAll: true }),
      api.getAdminEnquiries()
    ]);
    let enquiries = initial;

    H.app.innerHTML = H.dashboardShell('Manage Enquiries', `
      <div class="dash-filters" id="enquiry-filters">
        <label class="field">Search<input type="search" name="search" placeholder="Reference, customer, hall or phone" value="${e(ui.getParam(params, 'ref') || '')}"></label>
        <label class="field">Marriage hall<select name="hall"><option value="">All halls</option>${ui.options(halls)}</select></label>
        <label class="field">Event date<input name="date" type="date"></label>
        <label class="field">Status<select name="status"><option value="">All statuses</option>${ui.valueOptions(ui.statuses)}</select></label>
      </div>
      <section class="dash-panel">
        <header><h2>Customer Enquiries</h2><span class="dash-result-count" id="enquiry-count" aria-live="polite"></span></header>
        <div id="enquiry-results"></div>
      </section>
    `);

    const results = document.getElementById('enquiry-results');
    const filters = document.getElementById('enquiry-filters');
    const field = name => filters.querySelector('[name="' + name + '"]');

    function draw() {
      const query = field('search').value.toLowerCase().trim();
      const chosenHall = field('hall').value;
      const chosenStatus = field('status').value.toLowerCase();
      const dateFilter = field('date').value;

      const matches = enquiries.filter(b =>
        (!chosenHall || String(b.hall_id) === chosenHall)
        && (!chosenStatus || String(b.status).toLowerCase() === chosenStatus)
        && (!dateFilter || (b.start.slice(0, 10) <= dateFilter && b.end.slice(0, 10) >= dateFilter))
        && [b.reference, b.name, b.phone, b.email, b.eventType, b.hallName].join(' ').toLowerCase().includes(query)
      );

      document.getElementById('enquiry-count').textContent = matches.length + (matches.length === 1 ? ' enquiry' : ' enquiries');
      const rows = matches.map(b => {
        const st = String(b.status).toLowerCase();
        const ownerLine = b.owner_name ? `${b.owner_name} (+91 ${b.owner_phone})` : '—';
        let controls = action('View', b.id, 'details') + action('Note', b.id, 'response');
        if (st === 'pending') {
          controls += action('Contacted', b.id, 'contacted')
            + action('Confirm', b.id, 'confirm', true)
            + action('Reject', b.id, 'reject')
            + action('Cancel', b.id, 'cancel');
        } else if (st === 'contacted') {
          controls += action('Confirm', b.id, 'confirm', true)
            + action('Reject', b.id, 'reject')
            + action('Cancel', b.id, 'cancel');
        } else if (st === 'confirmed') {
          controls += action('Cancel', b.id, 'cancel');
        }
        return `<tr>
          <td><strong>${e(b.reference)}</strong><small>${e(b.eventType)}</small></td>
          <td><strong>${e(b.name)}</strong><small>${e(b.phone)}</small><small>${e(b.email || '')}</small></td>
          <td><strong>${e(b.hallName)}</strong><small>Owner: ${e(ownerLine)}</small></td>
          <td>${e(H.dateTime(b.start))}<small>to ${e(H.dateTime(b.end))}</small></td>
          <td>${e(b.guests)}</td>
          <td>${ui.status(b.status)}<small>${e(b.adminResponse ? b.adminResponse.slice(0, 48) + (b.adminResponse.length > 48 ? '…' : '') : '')}</small></td>
          <td><div class="dash-table-actions">${controls}</div></td>
        </tr>`;
      }).join('');

      results.innerHTML = rows
        ? ui.table(['Reference', 'Customer', 'Hall & Owner Contact', 'Preferred Dates', 'Guests', 'Status', 'Actions'], rows)
        : ui.empty('No enquiries match these filters.');
    }

    const refresh = async () => {
      enquiries = await api.getAdminEnquiries();
      if (results.isConnected) draw();
    };

    filters.addEventListener('input', draw);
    filters.addEventListener('change', draw);

    results.addEventListener('click', async event => {
      const button = event.target.closest('[data-enq-action]');
      if (!button) return;
      const enquiry = enquiries.find(b => String(b.id) === button.dataset.id);
      if (!enquiry) return;
      const op = button.dataset.enqAction;

      if (op === 'details') return ui.bookingDetails(enquiry);
      if (['contacted', 'confirm', 'reject', 'response'].includes(op)) {
        return statusNoteModal(enquiry, op, refresh);
      }
      if (op === 'cancel') {
        if (!await H.confirm('Cancel this enquiry?', `${enquiry.reference} · Cancelling a confirmed enquiry also cancels its reserved booking.`, 'Cancel enquiry')) return;
        button.disabled = true;
        try {
          await api.cancelAdminEnquiry(enquiry.id, enquiry.adminResponse || 'Cancelled by administrator.');
          H.toast('Enquiry cancelled.');
          await refresh();
        } catch (err) { button.disabled = false; H.toast(err.message, 'error'); }
      }
    });

    draw();
  };

  function editBookingModal(booking, halls, refresh) {
    H.modal('Edit Booking · ' + booking.reference, `
      <form id="edit-booking-form" class="dash-modal-form">
        <div class="dash-form-grid">
          <label class="field">Hall<select name="hall_id" required>${ui.options(halls, booking.hall_id)}</select></label>
          <label class="field">Event type<select name="event_type" required>${ui.eventTypes.map(ev => `<option value="${e(ev)}"${ev === booking.event_type ? ' selected' : ''}>${e(ev)}</option>`).join('')}</select></label>
          <label class="field">Customer name<input name="customer_name" value="${e(booking.customer_name)}" required></label>
          <label class="field">Phone<input name="customer_phone" value="${e(booking.customer_phone)}" pattern="(?:\\+91[ ]?)?[0-9]{10}" required></label>
          <label class="field">Start<input type="datetime-local" name="start_datetime" value="${e(String(booking.start_datetime).slice(0, 16))}" required></label>
          <label class="field">End<input type="datetime-local" name="end_datetime" value="${e(String(booking.end_datetime).slice(0, 16))}" required></label>
          <label class="field">Guest count<input type="number" name="guest_count" min="1" value="${e(booking.guest_count)}" required></label>
          <label class="field">Rental amount (₹)<input type="number" name="rental_amount" min="0" step="0.01" value="${e(booking.rental_amount)}"></label>
          <label class="field dash-span">Notes<textarea name="notes" rows="2">${e(booking.notes || '')}</textarea></label>
        </div>
        <p class="dash-error" role="alert"></p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-outline" data-close-edit>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Booking</button>
        </div>
      </form>
    `);
    const form = document.getElementById('edit-booking-form');
    form.querySelector('[data-close-edit]').onclick = () => H.closeModal();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const errBox = form.querySelector('[role="alert"]');
      const submit = form.querySelector('[type="submit"]');
      errBox.textContent = '';
      submit.disabled = true;
      try {
        const fd = new FormData(form);
        await api.updateBooking(booking.id, {
          hall_id: Number(fd.get('hall_id')),
          event_type: fd.get('event_type'),
          customer_name: fd.get('customer_name'),
          customer_phone: fd.get('customer_phone'),
          start_datetime: fd.get('start_datetime'),
          end_datetime: fd.get('end_datetime'),
          guest_count: Number(fd.get('guest_count')),
          rental_amount: fd.get('rental_amount'),
          notes: fd.get('notes')
        });
        H.closeModal();
        H.toast('Booking updated.');
        await refresh();
      } catch (err) {
        errBox.textContent = err.message;
        submit.disabled = false;
      }
    });
  }

  H.routes['admin/confirmed-bookings'] = async params => {
    const [halls, initial] = await Promise.all([
      api.getHalls({ includeAll: true }),
      api.getBookings()
    ]);
    let bookings = initial;

    H.app.innerHTML = H.dashboardShell('Confirmed Bookings', `
      <div class="dash-intro">
        <p>Confirmed, completed, and cancelled bookings from owner-confirmed enquiries and manually recorded offline bookings. No online payments are processed.</p>
        ${ui.linkButton('admin/manual-booking', '+ Record Offline Booking', true)}
      </div>
      <div class="dash-filters" id="confirmed-filters">
        <label class="field">Search<input type="search" name="search" placeholder="Reference, customer or hall" value="${e(ui.getParam(params, 'ref') || '')}"></label>
        <label class="field">Marriage hall<select name="hall"><option value="">All halls</option>${ui.options(halls)}</select></label>
        <label class="field">Status<select name="status"><option value="">All statuses</option><option value="confirmed" selected>Confirmed</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option></select></label>
        <label class="field">Event date<input name="date" type="date"></label>
      </div>
      <section class="dash-panel">
        <header><h2>Booking Schedule</h2><span class="dash-result-count" id="confirmed-count" aria-live="polite"></span></header>
        <div id="confirmed-results"></div>
      </section>
    `);

    const results = document.getElementById('confirmed-results');
    const filters = document.getElementById('confirmed-filters');
    const field = name => filters.querySelector('[name="' + name + '"]');

    function draw() {
      const query = field('search').value.toLowerCase().trim();
      const chosenHall = field('hall').value;
      const chosenStatus = field('status').value;
      const dateFilter = field('date').value;
      const matches = bookings.filter(b =>
        (!chosenHall || String(b.hall_id) === chosenHall)
        && (!chosenStatus || b.status === chosenStatus)
        && (!dateFilter || (b.start.slice(0, 10) <= dateFilter && b.end.slice(0, 10) >= dateFilter))
        && [b.reference, b.name, b.phone, b.event_type, b.hall_name, b.source].join(' ').toLowerCase().includes(query)
      );
      document.getElementById('confirmed-count').textContent = matches.length + (matches.length === 1 ? ' booking' : ' bookings');
      const rows = matches.map(b => {
        let btns = '';
        if (b.status === 'confirmed') {
          btns = `<button type="button" class="dash-inline-action" data-bk-edit="${e(b.id)}">Edit</button>
            <button type="button" class="dash-inline-action dash-prominent" data-bk-complete="${e(b.id)}">Complete</button>
            <button type="button" class="dash-inline-action" data-bk-cancel="${e(b.id)}">Cancel</button>`;
        }
        return `<tr>
          <td><strong>${e(b.reference)}</strong><small>${e(b.source)}</small></td>
          <td><strong>${e(b.name)}</strong><small>${e(b.phone)}</small></td>
          <td>${e(b.hall_name)}</td>
          <td>${e(b.event_type)}</td>
          <td>${e(H.dateTime(b.start))}<small>to ${e(H.dateTime(b.end))}</small></td>
          <td>${e(b.guests)}</td>
          <td>${ui.status(b.status)}</td>
          <td><div class="dash-table-actions">${btns || '—'}</div></td>
        </tr>`;
      }).join('');

      results.innerHTML = rows
        ? ui.table(['Reference', 'Customer', 'Hall', 'Event', 'Event Period', 'Guests', 'Status', 'Actions'], rows)
        : ui.empty('No bookings match these filters.');
    }

    const refresh = async () => {
      bookings = await api.getBookings();
      if (results.isConnected) draw();
    };

    filters.addEventListener('input', draw);
    filters.addEventListener('change', draw);
    results.addEventListener('click', async event => {
      const editBtn = event.target.closest('[data-bk-edit]');
      if (editBtn) {
        const bk = bookings.find(item => String(item.id) === editBtn.dataset.bkEdit);
        if (bk) editBookingModal(bk, halls.filter(h => h.active), refresh);
        return;
      }
      const completeBtn = event.target.closest('[data-bk-complete]');
      if (completeBtn) {
        if (!await H.confirm('Mark booking completed?', 'Completed bookings remain in historical records.', 'Mark completed')) return;
        completeBtn.disabled = true;
        try {
          await api.completeBooking(completeBtn.dataset.bkComplete);
          H.toast('Booking marked completed.');
          await refresh();
        } catch (err) { completeBtn.disabled = false; H.toast(err.message, 'error'); }
        return;
      }
      const cancelBtn = event.target.closest('[data-bk-cancel]');
      if (cancelBtn) {
        if (!await H.confirm('Cancel confirmed booking?', 'This releases the reserved dates on the hall availability calendar.', 'Cancel booking')) return;
        cancelBtn.disabled = true;
        try {
          await api.cancelBooking(cancelBtn.dataset.bkCancel);
          H.toast('Booking cancelled and availability released.');
          await refresh();
        } catch (err) { cancelBtn.disabled = false; H.toast(err.message, 'error'); }
      }
    });

    draw();
  };

  H.routes['admin/manual-booking'] = async () => {
    const halls = (await api.getHalls({ includeAll: true })).filter(hall => hall.active);
    if (!halls.length) {
      H.app.innerHTML = H.dashboardShell('Record Offline Booking', ui.empty('Add or activate a marriage hall before recording an offline booking.', 'admin/manage-halls', 'Manage Halls'));
      return;
    }

    H.app.innerHTML = H.dashboardShell('Record Offline Booking', `
      <p class="dash-lead">Record confirmed offline bookings reported by marriage hall owners. Availability is checked atomically in SQLite. No online payment is collected.</p>
      <form class="dash-form" id="manual-reservation">
        <section class="dash-panel">
          <h2>Customer &amp; Event Details</h2>
          <div class="dash-form-grid">
            <label class="field">Hall selection<select name="hall_id" required>${ui.options(halls)}</select></label>
            <label class="field">Event type<select name="event_type" required><option value="">Select an event</option>${ui.valueOptions(ui.eventTypes)}</select></label>
            <label class="field">Customer name<input name="customer_name" maxlength="120" required></label>
            <label class="field">Contact number<input name="customer_phone" type="tel" pattern="(?:\\+91[ ]?)?[0-9]{10}" maxlength="14" title="Enter a 10-digit mobile number." required></label>
            <label class="field">Customer email (optional)<input name="customer_email" type="email" maxlength="150"></label>
            <label class="field">Estimated rental (₹)<input name="rental_amount" type="number" min="0" step="0.01" value="${e(halls[0].price)}"></label>
            <label class="field">Start date and time<input name="start_datetime" type="datetime-local" min="${H.today()}T00:00" required></label>
            <label class="field">End date and time<input name="end_datetime" type="datetime-local" min="${H.today()}T00:00" required></label>
            <label class="field">Guest count<input name="guest_count" type="number" min="1" step="1" required></label>
            <label class="field dash-span">Additional notes (optional)<textarea rows="3" name="notes" maxlength="2000" placeholder="e.g., Reported by hall owner over phone"></textarea></label>
          </div>
        </section>
        <p class="dash-error" role="alert"></p>
        <div class="dash-actions">
          ${ui.linkButton('admin/confirmed-bookings', 'Cancel')}
          <button class="btn btn-primary" type="submit">Save Offline Booking</button>
        </div>
      </form>
    `);

    const form = document.getElementById('manual-reservation');
    const { hall_id, start_datetime, end_datetime, guest_count, rental_amount } = form.elements;

    function syncHall() {
      const hall = halls.find(item => String(item.id) === hall_id.value);
      if (hall) {
        guest_count.max = hall.capacity;
        rental_amount.value = String(hall.price);
      }
      end_datetime.min = start_datetime.value || H.today() + 'T00:00';
    }
    hall_id.addEventListener('change', syncHall);
    start_datetime.addEventListener('change', () => { end_datetime.min = start_datetime.value || H.today() + 'T00:00'; });
    syncHall();

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const submit = form.querySelector('[type="submit"]');
      const errorBox = form.querySelector('[role="alert"]');
      errorBox.textContent = '';
      submit.disabled = true;
      try {
        HBValidation.period(data.start_datetime, data.end_datetime, false);
        const booking = await api.createManualBooking({
          ...data,
          hall_id: Number(data.hall_id),
          guest_count: Number(data.guest_count)
        });
        H.toast('Offline booking recorded · ' + booking.reference);
        H.go('admin/confirmed-bookings?ref=' + encodeURIComponent(booking.reference));
      } catch (error) {
        errorBox.textContent = error.message;
        submit.disabled = false;
      }
    });
  };

  H.routes['admin/availability'] = async params => {
    const halls = await api.getHalls({ includeAll: true });
    if (!halls.length) {
      H.app.innerHTML = H.dashboardShell('Availability Management', ui.empty('Add a marriage hall first to manage its availability calendar.', 'admin/add-hall', 'Add New Hall'));
      return;
    }
    const id = ui.getParam(params, 'id');
    const hall = halls.find(item => String(item.id) === String(id)) || halls[0];

    H.app.innerHTML = H.dashboardShell('Availability Management', `
      <div class="dash-filters">
        <label class="field">Marriage hall<select id="calendar-hall">${ui.options(halls, hall.id)}</select></label>
      </div>
      <div class="dash-calendar-columns">
        <section class="dash-panel dash-calendar-panel">
          <h2>${e(hall.name)} · ${e(hall.city)}</h2>
          <div id="admin-calendar"></div>
        </section>
        <section class="dash-panel">
          <h2>Mark Unavailable / Block Period</h2>
          <p class="muted" style="font-size:.85rem;margin:-6px 0 14px;">Block dates for maintenance or offline reservations reported by ${e(hall.ownerName)}.</p>
          <form class="dash-block-form" id="block-period">
            <label class="field">Start date and time<input type="datetime-local" name="start_datetime" min="${H.today()}T00:00" required></label>
            <label class="field">End date and time<input type="datetime-local" name="end_datetime" min="${H.today()}T00:00" required></label>
            <label class="field">Reason<textarea name="reason" rows="3" maxlength="500" placeholder="e.g., Hall renovation or owner private event" required></textarea></label>
            <p class="dash-error" role="alert"></p>
            <button class="btn btn-primary" type="submit">Block Date / Period</button>
          </form>
        </section>
      </div>
      <section class="dash-panel">
        <header><h2>Blocked / Unavailable Periods</h2></header>
        <div id="blocked-periods"></div>
      </section>
    `);

    document.getElementById('calendar-hall').addEventListener('change', event => H.go('admin/availability?id=' + encodeURIComponent(event.target.value)));
    const calendar = document.getElementById('admin-calendar');
    const blocked = document.getElementById('blocked-periods');
    const form = document.getElementById('block-period');
    const { start_datetime, end_datetime } = form.elements;

    function selectDate(date) {
      start_datetime.value = date + 'T08:00';
      end_datetime.value = date + 'T20:00';
      end_datetime.min = start_datetime.value;
    }
    start_datetime.addEventListener('input', () => { end_datetime.min = start_datetime.value || H.today() + 'T00:00'; });

    async function refresh() {
      const availability = await api.getAvailability(hall.id, true);
      if (!calendar.isConnected) return;
      await H.mountCalendar(calendar, hall.id, { onSelect: selectDate, asAdmin: true });
      const rows = [...availability.blocks].sort((a, b) => a.start.localeCompare(b.start)).map(block => `<tr>
        <td>${e(H.dateTime(block.start))}</td>
        <td>${e(H.dateTime(block.end))}</td>
        <td>${e(block.reason)}</td>
        <td><button class="dash-inline-action" data-unblock="${e(block.id)}">Unblock</button></td>
      </tr>`).join('');
      blocked.innerHTML = rows ? ui.table(['Starts', 'Ends', 'Reason', 'Action'], rows) : ui.empty('No blocked periods for this hall.');
    }

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('button');
      const errorBox = form.querySelector('[role="alert"]');
      errorBox.textContent = '';
      submit.disabled = true;
      try {
        await api.blockAvailability({ hall_id: hall.id, ...Object.fromEntries(new FormData(form)) });
        form.reset();
        end_datetime.min = H.today() + 'T00:00';
        H.toast('Unavailable period added to calendar.');
        await refresh();
      } catch (error) { errorBox.textContent = error.message; }
      finally { submit.disabled = false; }
    });

    blocked.addEventListener('click', async event => {
      const button = event.target.closest('[data-unblock]');
      if (!button || !await H.confirm('Remove block?', 'This period will return to green (Available) on the calendar.', 'Unblock period')) return;
      button.disabled = true;
      try {
        await api.unblockAvailability(button.dataset.unblock);
        H.toast('Availability block removed.');
        await refresh();
      } catch (error) { button.disabled = false; H.toast(error.message, 'error'); }
    });

    await refresh();
  };

  H.routes['admin/customers'] = async () => {
    let customers = await api.getCustomers();
    H.app.innerHTML = H.dashboardShell('Customer Management', `
      <div class="dash-filters">
        <label class="field">Search registered customers<input id="customer-search" type="search" placeholder="Name, email, phone or city"></label>
      </div>
      <section class="dash-panel">
        <header><h2>Registered Customers</h2><span id="customer-count" class="dash-result-count" aria-live="polite"></span></header>
        <div id="customer-list"></div>
      </section>
    `);

    const input = document.getElementById('customer-search');
    const list = document.getElementById('customer-list');

    function draw() {
      const query = input.value.trim().toLowerCase();
      const matches = customers.filter(c => [c.name, c.email, c.phone, c.city].join(' ').toLowerCase().includes(query));
      document.getElementById('customer-count').textContent = matches.length + (matches.length === 1 ? ' customer' : ' customers');

      const rows = matches.map(c => `<tr>
        <td><strong>${e(c.name)}</strong><small>${e(c.city)}</small></td>
        <td>${e(c.email)}</td>
        <td>${e(c.phone)}</td>
        <td>${e(c.total_enquiries)} (${e(c.confirmed_enquiries)} confirmed)</td>
        <td>${ui.status(c.is_active ? 'active' : 'inactive')}</td>
        <td><div class="dash-table-actions">
          <button class="dash-inline-action" data-customer-history="${e(c.id)}" data-customer-name="${e(c.name)}">Enquiries</button>
          <button class="dash-inline-action" data-customer-toggle="${e(c.id)}" data-active="${c.is_active}">${c.is_active ? 'Deactivate' : 'Activate'}</button>
          <button class="dash-inline-action dash-danger-link" data-customer-delete="${e(c.id)}">Delete</button>
        </div></td>
      </tr>`).join('');

      list.innerHTML = rows
        ? ui.table(['Customer', 'Email', 'Phone', 'Enquiries', 'Account', 'Actions'], rows)
        : ui.empty('No customers match your search.');
    }

    input.addEventListener('input', draw);
    list.addEventListener('click', async event => {
      const histBtn = event.target.closest('[data-customer-history]');
      if (histBtn) {
        try {
          const enquiries = await api.getCustomerEnquiries(histBtn.dataset.customerHistory);
          const rows = enquiries.map(b => `<tr>
            <td><strong>${e(b.reference)}</strong><small>${e(b.hallName)}</small></td>
            <td>${e(b.eventType)}<small>${e(H.dateTime(b.start))}</small></td>
            <td>${ui.status(b.status)}</td>
          </tr>`).join('');
          H.modal(histBtn.dataset.customerName + ' · Enquiry History', rows ? ui.table(['Enquiry', 'Event', 'Status'], rows) : '<p class="muted">No enquiries submitted yet.</p>');
        } catch (err) { H.toast(err.message, 'error'); }
        return;
      }

      const toggleBtn = event.target.closest('[data-customer-toggle]');
      if (toggleBtn) {
        const currentlyActive = toggleBtn.dataset.active === 'true';
        const verb = currentlyActive ? 'Deactivate' : 'Activate';
        if (!await H.confirm(`${verb} customer account?`, currentlyActive ? 'Deactivated customers cannot log in or submit new enquiries.' : 'Customer will regain login access.', verb)) return;
        toggleBtn.disabled = true;
        try {
          await api.toggleCustomerStatus(toggleBtn.dataset.customerToggle, !currentlyActive);
          customers = await api.getCustomers();
          H.toast('Customer account status updated.');
          draw();
        } catch (err) { toggleBtn.disabled = false; H.toast(err.message, 'error'); }
        return;
      }

      const deleteBtn = event.target.closest('[data-customer-delete]');
      if (deleteBtn) {
        const customer = customers.find(item => String(item.id) === deleteBtn.dataset.customerDelete);
        if (!customer || !await H.confirm(
          `Delete ${customer.name}'s account?`,
          'This permanently removes the customer only if they have no enquiries or bookings. Accounts with history must be deactivated instead.',
          'Delete customer'
        )) return;
        deleteBtn.disabled = true;
        try {
          await api.deleteCustomer(customer.id);
          customers = await api.getCustomers();
          H.toast('Customer deleted.');
          draw();
        } catch (err) { deleteBtn.disabled = false; H.toast(err.message, 'error'); }
      }
    });

    draw();
  };
})();
