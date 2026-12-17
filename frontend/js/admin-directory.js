/* Administrator-only Hall Owner Directory and Contact Messages panels backed by Flask SQLite APIs. */
(() => {
  'use strict';
  const H = window.HB;
  const api = window.HBApi;
  const ui = H.ownerUI;
  const e = H.esc;

  function openOwnerForm(owner, refresh) {
    const editing = Boolean(owner);
    H.modal(editing ? 'Edit Hall Owner Contact' : 'Add Hall Owner Contact', `
      <p class="muted" style="font-size:.86rem;margin-bottom:14px;">Business contact record only. No login credentials or owner dashboard are created.</p>
      <form id="owner-record-form" class="dash-modal-form">
        <div class="dash-form-grid">
          <label class="field">Owner name<input name="owner_name" value="${e(owner?.name || '')}" maxlength="120" required></label>
          <label class="field">Business name<input name="business_name" value="${e(owner?.businessName || '')}" maxlength="150" required></label>
          <label class="field">Phone number<input name="phone" type="tel" value="${e(owner?.phone || '')}" pattern="(?:\\+91[ ]?)?[0-9]{10}" maxlength="14" required></label>
          <label class="field">WhatsApp number<input name="whatsapp_number" type="tel" value="${e(owner?.whatsapp || '')}" pattern="(?:\\+91[ ]?)?[0-9]{10}" maxlength="14"></label>
          <label class="field">Email address (optional)<input name="email" type="email" value="${e(owner?.email || '')}" maxlength="150"></label>
          <label class="field">City<input name="city" value="${e(owner?.city || '')}" maxlength="100" required></label>
          <label class="field dash-span">Business address<input name="business_address" value="${e(owner?.address || '')}" maxlength="300" required></label>
        </div>
        <p class="dash-error" role="alert"></p>
        <div class="dialog-actions">
          <button type="button" class="btn btn-outline" data-close-owner>Cancel</button>
          <button type="submit" class="btn btn-primary">${editing ? 'Save Changes' : 'Add Owner Record'}</button>
        </div>
      </form>
    `);

    const form = document.getElementById('owner-record-form');
    form.querySelector('[data-close-owner]').onclick = () => H.closeModal();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const errBox = form.querySelector('[role="alert"]');
      const submit = form.querySelector('[type="submit"]');
      errBox.textContent = '';
      submit.disabled = true;
      try {
        const data = Object.fromEntries(new FormData(form));
        if (editing) await api.updateOwner(owner.id, data);
        else await api.addOwner(data);
        H.closeModal();
        H.toast(editing ? 'Owner contact updated.' : 'Hall owner added to directory.');
        await refresh();
      } catch (err) {
        errBox.textContent = err.message;
        submit.disabled = false;
      }
    });
  }

  H.routes['admin/owners'] = async () => {
    let owners = await api.getOwners();

    H.app.innerHTML = H.dashboardShell('Hall Owner Directory', `
      <div class="dash-intro">
        <p>Business contact directory for marriage hall owners. One business owner can have multiple halls listed on HallBook.</p>
        <button type="button" class="btn btn-primary" id="add-owner-btn">${H.icon('plus', 16)} Add Hall Owner</button>
      </div>
      <div class="dash-filters">
        <label class="field">Search owners<input id="owner-search" type="search" placeholder="Owner, business, city or phone"></label>
      </div>
      <section class="dash-panel">
        <header><h2>Hall Owner Contacts</h2><span id="owner-count" class="dash-result-count" aria-live="polite"></span></header>
        <div id="owner-list"></div>
      </section>
    `);

    const searchInput = document.getElementById('owner-search');
    const listEl = document.getElementById('owner-list');

    function draw() {
      const q = searchInput.value.trim().toLowerCase();
      const matches = owners.filter(o =>
        [o.name, o.businessName, o.city, o.phone, o.email, o.address].join(' ').toLowerCase().includes(q)
      );
      document.getElementById('owner-count').textContent = matches.length + (matches.length === 1 ? ' owner record' : ' owner records');

      const rows = matches.map(o => {
        const hallNames = o.halls?.length
          ? o.halls.map(h => h.name).join(', ')
          : 'No halls linked yet';
        return `<tr>
          <td><strong>${e(o.businessName)}</strong><small>${e(o.name)} · ${e(o.city)}</small></td>
          <td><strong>+91 ${e(o.phone)}</strong><small>WhatsApp: ${o.whatsapp ? '+91 ' + e(o.whatsapp) : '—'}</small><small>${e(o.email || 'No email')}</small></td>
          <td>${e(o.address)}</td>
          <td><strong>${o.halls?.length || 0} hall${o.halls?.length === 1 ? '' : 's'}</strong><small>${e(hallNames)}</small></td>
          <td><div class="dash-table-actions">
            <button type="button" class="dash-inline-action" data-owner-view="${e(o.id)}">View</button>
            <button type="button" class="dash-inline-action" data-owner-edit="${e(o.id)}">Edit</button>
            ${o.halls?.length ? '' : `<button type="button" class="dash-inline-action" data-owner-del="${e(o.id)}">Delete</button>`}
          </div></td>
        </tr>`;
      }).join('');

      listEl.innerHTML = rows
        ? ui.table(['Business & Owner', 'Contact Numbers & Email', 'Business Address', 'Associated Halls', 'Actions'], rows)
        : ui.empty('No hall owner records match your search.');
    }

    const refresh = async () => {
      owners = await api.getOwners();
      if (listEl.isConnected) draw();
    };

    document.getElementById('add-owner-btn').onclick = () => openOwnerForm(null, refresh);
    searchInput.addEventListener('input', draw);

    listEl.addEventListener('click', async event => {
      const viewBtn = event.target.closest('[data-owner-view]');
      const editBtn = event.target.closest('[data-owner-edit]');
      const delBtn = event.target.closest('[data-owner-del]');
      if (viewBtn) {
        const o = owners.find(item => String(item.id) === viewBtn.dataset.ownerView);
        if (!o) return;
        H.modal(o.businessName, ui.detailList([
          ['Owner name', o.name],
          ['Business name', o.businessName],
          ['Phone number (sample)', '+91 ' + o.phone],
          ['WhatsApp number (sample)', o.whatsapp ? '+91 ' + o.whatsapp : '—'],
          ['Email address', o.email || '—'],
          ['City', o.city],
          ['Business address', o.address],
          ['Associated marriage halls', o.halls?.length ? o.halls.map(h => h.name).join(', ') : 'None yet']
        ]));
      } else if (editBtn) {
        const o = owners.find(item => String(item.id) === editBtn.dataset.ownerEdit);
        if (o) openOwnerForm(o, refresh);
      } else if (delBtn) {
        if (!await H.confirm('Delete owner record?', 'This owner has no associated halls and will be removed.', 'Delete owner')) return;
        delBtn.disabled = true;
        try {
          await api.deleteOwner(delBtn.dataset.ownerDel);
          H.toast('Owner contact deleted.');
          await refresh();
        } catch (err) { delBtn.disabled = false; H.toast(err.message, 'error'); }
      }
    });

    draw();
  };

  H.routes['admin/contact-messages'] = async () => {
    let messages = await api.getContactMessages();

    H.app.innerHTML = H.dashboardShell('Contact Messages', `
      <p class="dash-lead">Hall listing requests submitted via "List Your Hall" and general customer contact messages stored in SQLite.</p>
      <div class="dash-filters">
        <label class="field">Search messages<input id="msg-search" type="search" placeholder="Name, hall, location or subject"></label>
        <label class="field">Message type
          <select id="msg-type">
            <option value="">All messages</option>
            <option value="list-hall">List Your Hall requests</option>
            <option value="general">General customer messages</option>
          </select>
        </label>
        <label class="field">Status
          <select id="msg-status">
            <option value="">All statuses</option>
            <option value="unread">Unread</option>
            <option value="read">Read</option>
            <option value="resolved">Resolved</option>
          </select>
        </label>
      </div>
      <section class="dash-panel">
        <header><h2>Inbox</h2><span id="msg-count" class="dash-result-count" aria-live="polite"></span></header>
        <div id="msg-list"></div>
      </section>
    `);

    const searchInput = document.getElementById('msg-search');
    const typeSelect = document.getElementById('msg-type');
    const statusSelect = document.getElementById('msg-status');
    const listEl = document.getElementById('msg-list');

    function draw() {
      const q = searchInput.value.trim().toLowerCase();
      const t = typeSelect.value;
      const st = statusSelect.value;
      const matches = messages.filter(m =>
        (!t || m.type === t)
        && (!st || m.status === st)
        && [m.ownerName, m.businessName, m.hallName, m.location, m.subject, m.email, m.phone].join(' ').toLowerCase().includes(q)
      );
      document.getElementById('msg-count').textContent = matches.length + (matches.length === 1 ? ' message' : ' messages');

      const rows = matches.map(m => `<tr>
        <td><strong>${m.type === 'list-hall' ? 'List Your Hall' : 'General Enquiry'}</strong><small>${e(H.dateTime(m.createdAt))}</small></td>
        <td><strong>${e(m.ownerName)}</strong>${m.businessName ? `<small>${e(m.businessName)}</small>` : ''}<small>+91 ${e(m.phone)} · ${e(m.email)}</small></td>
        <td><strong>${e(m.hallName || m.subject)}</strong><small>${e(m.location || '')}</small></td>
        <td>${ui.status(m.status || 'unread')}</td>
        <td><div class="dash-table-actions">
          <button type="button" class="dash-inline-action" data-msg-view="${e(m.id)}">View</button>
          ${m.status === 'unread' ? `<button type="button" class="dash-inline-action" data-msg-status="read" data-id="${e(m.id)}">Mark Read</button>` : ''}
          ${m.status !== 'resolved' ? `<button type="button" class="dash-inline-action dash-prominent" data-msg-status="resolved" data-id="${e(m.id)}">Resolve</button>` : ''}
        </div></td>
      </tr>`).join('');

      listEl.innerHTML = rows
        ? ui.table(['Type', 'Sender', 'Hall / Subject', 'Status', 'Actions'], rows)
        : ui.empty('No contact messages match these filters.');
    }

    searchInput.addEventListener('input', draw);
    typeSelect.addEventListener('change', draw);
    statusSelect.addEventListener('change', draw);

    listEl.addEventListener('click', async event => {
      const viewBtn = event.target.closest('[data-msg-view]');
      const statusBtn = event.target.closest('[data-msg-status]');
      if (viewBtn) {
        const m = messages.find(item => String(item.id) === viewBtn.dataset.msgView);
        if (!m) return;
        H.modal(m.type === 'list-hall' ? 'List Your Hall Request' : 'Customer Contact Message', `
          <p class="dash-detail-ref">${ui.status(m.status || 'unread')} · ${e(H.dateTime(m.createdAt))}</p>
          ${ui.detailList([
            ['Sender name', m.ownerName],
            ['Business name', m.businessName || '—'],
            ['Marriage hall name', m.hallName || '—'],
            ['Location', m.location || '—'],
            ['Phone', '+91 ' + m.phone],
            ['Email', m.email],
            ['Subject', m.subject],
            ['Message', m.message],
            ['Administrator note', m.admin_response || 'None yet']
          ])}
          <form id="msg-note-form" class="dash-modal-form" style="margin-top:16px;">
            <label class="field">Administrator note (saves &amp; marks resolved)
              <textarea name="admin_response" rows="2" required placeholder="e.g., Verified hall details over phone...">${e(m.admin_response || '')}</textarea>
            </label>
            <div class="dialog-actions">
              ${m.type === 'list-hall' ? `<a class="btn btn-outline" href="${H.link('admin/add-hall')}" onclick="HB.closeModal()">Add Hall in Directory</a>` : ''}
              <button type="submit" class="btn btn-primary">Save Note &amp; Resolve</button>
            </div>
          </form>
        `);
        const form = document.getElementById('msg-note-form');
        form.addEventListener('submit', async ev => {
          ev.preventDefault();
          try {
            await api.updateContactMessageResponse(m.id, form.elements.admin_response.value.trim());
            messages = await api.getContactMessages();
            H.closeModal();
            H.toast('Response note saved and message marked resolved.');
            draw();
          } catch (err) { H.toast(err.message, 'error'); }
        });
      } else if (statusBtn) {
        statusBtn.disabled = true;
        try {
          await api.updateContactMessageStatus(statusBtn.dataset.id, statusBtn.dataset.msgStatus);
          messages = await api.getContactMessages();
          H.toast('Message status updated.');
          draw();
        } catch (err) { statusBtn.disabled = false; H.toast(err.message, 'error'); }
      }
    });

    draw();
  };
})();
