/* Shared workspace navigation and Central Administrator overview backed by Flask SQLite APIs. */
(() => {
  'use strict';
  const H = window.HB;
  const api = window.HBApi;
  const e = H.esc;

  const adminNav = [
    ['Dashboard', 'admin/dashboard', 'grid'],
    ['Manage Halls', 'admin/manage-halls', 'building'],
    ['Add New Hall', 'admin/add-hall', 'plus'],
    ['Hall Owner Directory', 'admin/owners', 'briefcase'],
    ['Manage Enquiries', 'admin/enquiries', 'list'],
    ['Availability Management', 'admin/availability', 'calendar'],
    ['Confirmed Bookings', 'admin/confirmed-bookings', 'check-circle'],
    ['Customer Management', 'admin/customers', 'users'],
    ['Contact Messages', 'admin/contact-messages', 'mail'],
    ['Reports', 'admin/reports', 'chart'],
    ['Profile', 'admin/profile', 'user']
  ];

  const customerNav = [
    ['Dashboard', 'user/dashboard', 'grid'],
    ['Browse Halls', 'halls', 'building'],
    ['My Enquiries', 'user/my-enquiries', 'calendar'],
    ['My Profile', 'user/profile', 'user']
  ];

  function navTools(items) {
    const current = location.hash.split('?')[0];
    return items.map(([label, route, icon]) => {
      const active = current === H.link(route);
      return `<a class="dash-nav-link${active ? ' is-active' : ''}" href="${H.link(route)}"${active ? ' aria-current="page"' : ''}>
        ${H.icon(icon, 17)}<span>${label}</span></a>`;
    }).join('');
  }

  H.dashboardShell = (title, body) => {
    const session = api.getSession();
    if (!session) return '';
    const isAdmin = session.role === 'admin';
    const initials = session.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('');
    return `<div class="dash-layout">
      <aside class="dash-sidebar" aria-label="Dashboard sidebar">
        <div class="dash-brand">${H.brand()}</div>
        <div class="dash-identity">
          <span class="dash-avatar">${e(initials)}</span>
          <div>
            <strong>${e(session.name)}</strong>
            <small>${isAdmin ? 'Central Administrator' : 'Customer'}</small>
          </div>
        </div>
        <button type="button" class="dash-menu-toggle" aria-controls="workspace-navigation" aria-expanded="false" data-dash-menu>${H.icon('menu', 18)} Workspace menu</button>
        <nav class="dash-nav" id="workspace-navigation" aria-label="Workspace">${navTools(isAdmin ? adminNav : customerNav)}
          <button class="dash-nav-link dash-logout" data-dash-logout>${H.icon('logout', 17)}<span>Logout</span></button>
        </nav>
      </aside>
      <section class="dash-main">
        <div class="dash-topbar">
          <span>${isAdmin ? 'Central Administration Panel' : 'Customer Workspace'}</span>
          <a href="${H.link('home')}">Visit public website ${H.icon('arrow-right', 15)}</a>
        </div>
        <div class="dash-content"><h1 class="dash-title">${e(title)}</h1>${body}</div>
      </section>
    </div>`;
  };

  document.addEventListener('click', async event => {
    const toggle = event.target.closest('[data-dash-menu]');
    if (toggle) {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      document.getElementById('workspace-navigation')?.classList.toggle('is-open', open);
    }
    if (event.target.closest('[data-dash-logout]')) {
      if (!await H.confirm('Log out?', 'You can sign in again to return to your workspace.', 'Log out')) return;
      try {
        await api.logout();
        H.go('home');
        H.toast('You have logged out.');
      } catch (error) { H.toast(error.message, 'error'); }
    }
  });

  const cap = value => {
    const str = String(value || '');
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
  };
  const status = value => `<span class="dash-status status-${e(String(value).toLowerCase())}"><i></i>${e(cap(value))}</span>`;
  const empty = (message, route = '', label = '') => `<div class="dash-empty">${H.icon('calendar', 25)}
    <p>${e(message)}</p>${route ? `<a class="btn btn-outline" href="${H.link(route)}">${e(label)}</a>` : ''}</div>`;
  const options = (items, value = '') => items.map(item => `<option value="${e(item.id)}"${String(item.id) === String(value) ? ' selected' : ''}>${e(item.name || item.hall_name)}</option>`).join('');
  const valueOptions = values => values.map(value => `<option value="${e(value)}">${e(cap(value))}</option>`).join('');
  const stat = (label, value) => `<div class="dash-stat"><span>${e(label)}</span><strong>${e(value)}</strong></div>`;
  const table = (headers, rows) => `<div class="dash-table-scroll" tabindex="0" aria-label="Scrollable table"><table class="dash-table"><thead><tr>${headers.map(label => `<th scope="col">${e(label)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const linkButton = (route, label, primary = false) => `<a class="btn ${primary ? 'btn-primary' : 'btn-outline'}" href="${H.link(route)}">${e(label)}</a>`;
  const getParam = (params, key) => typeof params?.get === 'function' ? params.get(key) : params?.[key];
  const detailList = pairs => `<dl class="dash-details">${pairs.map(([label, value]) => `<div><dt>${e(label)}</dt><dd>${e(value ?? '—')}</dd></div>`).join('')}</dl>`;
  const statuses = ['pending', 'contacted', 'confirmed', 'rejected', 'cancelled'];
  const eventTypes = window.HBValidation.eventTypes;

  function monthlyChart(months) {
    if (!months.length) return empty('No enquiry activity to display.');
    const max = Math.max(1, ...months.map(month => month.count));
    return `<div class="dash-chart" aria-label="Monthly enquiries">${months.map(month => {
      const [year, number] = month.month.split('-');
      const label = number
        ? new Intl.DateTimeFormat('en', { month: 'short' }).format(new Date(Number(year), Number(number) - 1, 1))
        : month.label;
      return `<div class="dash-chart-item" title="${e(month.label)}: ${month.count} enquiries">
        <span class="dash-chart-count">${month.count}</span>
        <div class="dash-chart-track"><span style="height:${Math.round(month.count / max * 100)}%"></span></div>
        <small>${e(label)}</small></div>`;
    }).join('')}</div>`;
  }

  function enquiryDetailsModal(enquiry) {
    H.modal('Enquiry Details', `<p class="dash-detail-ref">${e(enquiry.reference)} · ${status(enquiry.status)}</p>${detailList([
      ['Marriage hall', enquiry.hallName],
      ['Hall owner contact', enquiry.owner_name ? `${enquiry.owner_name} (+91 ${enquiry.owner_phone})` : 'See Hall Owner Directory'],
      ['Event type', enquiry.eventType],
      ['Customer name', enquiry.name],
      ['Email', enquiry.email || 'Not supplied'],
      ['Mobile', enquiry.phone],
      ['Preferred start', H.dateTime(enquiry.start)],
      ['Preferred end', H.dateTime(enquiry.end)],
      ['Guest count', enquiry.guests],
      ['Additional requirements', enquiry.requirements || 'None'],
      ['Customer message', enquiry.message || 'None'],
      ['Administrator response', enquiry.adminResponse || enquiry.rejection_reason || 'None yet']
    ])}`);
  }

  H.ownerUI = {
    status, statuses, eventTypes, empty, options, valueOptions, stat, table, linkButton,
    getParam, detailList, monthlyChart, bookingDetails: enquiryDetailsModal
  };

  H.routes['admin/dashboard'] = async () => {
    const data = await api.getAdminDashboard();
    const s = data.stats || {};
    const recentEnquiries = data.recent_enquiries || [];
    const recentHalls = data.recent_halls || [];
    const upcoming = data.upcoming_bookings || [];

    const enquiryRows = recentEnquiries.map(b => `<tr>
      <td><strong>${e(b.name)}</strong><small>${e(b.reference)}</small></td>
      <td>${e(b.hallName)}</td>
      <td>${e(b.eventType)}<small>${e(H.dateTime(b.start))}</small></td>
      <td>${status(b.status)}</td>
      <td><a href="${H.link('admin/enquiries?ref=' + encodeURIComponent(b.reference))}">Manage</a></td>
    </tr>`).join('');

    const hallRows = recentHalls.map(h => `<tr>
      <td><strong>${e(h.name)}</strong><small>${e(h.city)}</small></td>
      <td>${e(h.ownerName)}<small>${e(h.businessName)}</small></td>
      <td>${e(h.capacity)} seats</td>
      <td>${status(h.active ? 'active' : 'inactive')}</td>
      <td><a href="${H.link('admin/edit-hall?id=' + encodeURIComponent(h.id))}">Edit</a></td>
    </tr>`).join('');

    const statusSummary = [
      ['pending', s.pending_enquiries || 0],
      ['contacted', s.contacted_enquiries || 0],
      ['confirmed', s.confirmed_enquiries || 0],
      ['rejected', s.rejected_enquiries || 0],
      ['cancelled', s.cancelled_enquiries || 0]
    ];

    H.app.innerHTML = H.dashboardShell('Central Admin Dashboard', `
      <div class="dash-welcome">
        <div>
          <h2>Welcome, ${e(api.getSession().name)}</h2>
          <p>${s.pending_enquiries || 0} pending enquiry${s.pending_enquiries === 1 ? '' : 's'} · ${s.unread_messages || 0} unread contact / listing message${s.unread_messages === 1 ? '' : 's'}.</p>
        </div>
        <div class="dash-actions">
          ${linkButton('admin/add-hall', 'Add New Hall', true)}
          ${linkButton('admin/manual-booking', 'Record Offline Booking')}
        </div>
      </div>

      <div class="dash-stats">
        ${[
          ['Total listed halls', s.total_halls || 0],
          ['Active hall listings', s.active_halls || 0],
          ['Inactive hall listings', s.inactive_halls || 0],
          ['Total hall owners', s.total_owners || 0],
          ['Registered customers', s.total_customers || 0],
          ['Pending enquiries', s.pending_enquiries || 0],
          ['Confirmed enquiries', s.confirmed_enquiries || 0],
          ['Upcoming bookings', s.upcoming_bookings || 0]
        ].map(([name, value]) => stat(name, value)).join('')}
      </div>

      <div class="dash-panels">
        <section class="dash-panel">
          <header><h2>Monthly Enquiries</h2><a href="${H.link('admin/reports')}">Full reports</a></header>
          ${monthlyChart(data.monthly_enquiries || [])}
        </section>
        <section class="dash-panel">
          <header><h2>Enquiry Status Summary</h2></header>
          <ul class="dash-summary">${statusSummary.map(([st, cnt]) => `<li>${status(st)}<strong>${cnt}</strong></li>`).join('')}</ul>
        </section>
      </div>

      <section class="dash-panel">
        <header><h2>Recent Customer Enquiries</h2><a href="${H.link('admin/enquiries')}">Manage all enquiries</a></header>
        ${enquiryRows ? table(['Customer', 'Hall', 'Event', 'Status', 'Action'], enquiryRows) : empty('No enquiries submitted yet.')}
      </section>

      <div class="dash-panels">
        <section class="dash-panel">
          <header><h2>Recently Added Halls</h2><a href="${H.link('admin/manage-halls')}">Manage halls</a></header>
          ${hallRows ? table(['Hall', 'Owner', 'Capacity', 'Status', 'Edit'], hallRows) : empty('No halls added yet.')}
        </section>
        <section class="dash-panel">
          <header><h2>Upcoming Confirmed Bookings</h2><a href="${H.link('admin/confirmed-bookings')}">View all</a></header>
          ${upcoming.length
            ? `<div class="dash-event-list">${upcoming.slice(0, 5).map(ev => `<div>
                <span class="dash-date-tile">${e(new Date(ev.start).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }))}</span>
                <span><strong>${e(ev.event_type)} · ${e(ev.name)}</strong><small>${e(ev.hall_name)} · ${e(H.dateTime(ev.start))} (${e(ev.source)})</small></span>
              </div>`).join('')}</div>`
            : empty('No upcoming confirmed bookings.')}
        </section>
      </div>
    `);
  };
})();
