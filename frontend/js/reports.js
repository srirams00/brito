/* Central administrator SQLite reports (non-financial directory, enquiry, and availability reports). */
(() => {
  'use strict';
  const H = window.HB;
  const api = window.HBApi;
  const ui = H.ownerUI;
  const e = H.esc;

  H.routes['admin/reports'] = async () => {
    let startDate = '';
    let endDate = '';

    async function loadAndRender() {
      const report = await api.getReports({ start_date: startDate, end_date: endDate });
      const account = api.getSession();
      const ov = report.overview || {};
      const statusCounts = ov.status_counts || {};

      const locationRows = report.locations.map(loc => `<tr>
        <th scope="row">${e(loc.city)}</th>
        <td>${e(loc.total)}</td>
        <td>${e(loc.active)}</td>
        <td>${e(loc.inactive)}</td>
      </tr>`).join('');

      const monthlyRows = report.monthlyEnquiries.map(month => `<tr>
        <th scope="row">${e(month.label)}</th>
        <td>${e(month.count)}</td>
        <td>${e(month.confirmed)}</td>
      </tr>`).join('');

      const mostEnquiredRows = report.halls.map(hall => `<tr>
        <th scope="row">${e(hall.hall_name)}<small>${e(hall.city)}</small></th>
        <td>${e(hall.enquiry_count)}</td>
        <td>${e(hall.confirmed_enquiries)}</td>
      </tr>`).join('');

      const upcomingRows = report.upcomingEvents.map(ev => `<tr>
        <th scope="row">${e(ev.reference)}<small>${e(ev.source)}</small></th>
        <td>${e(ev.hall_name)}</td>
        <td>${e(ev.name)}<small>${e(ev.event_type)}</small></td>
        <td>${e(H.dateTime(ev.start))}</td>
      </tr>`).join('');

      const availabilityRows = report.halls.map(hall => `<tr>
        <th scope="row">${e(hall.hall_name)}<small>${e(hall.city)}</small></th>
        <td>${ui.status(hall.active ? 'active' : 'inactive')}</td>
        <td>${e(hall.booked_events)}</td>
        <td>${e(hall.blocked_periods)}</td>
      </tr>`).join('');

      H.app.innerHTML = H.dashboardShell('Platform Reports', `
        <div class="dash-intro">
          <div>
            <h2>${e(account.businessName || 'HallBook Administration')}</h2>
            <p>Prepared ${e(H.date(H.today()))} · Live SQLite directory, enquiry, and availability reports</p>
          </div>
          <button type="button" class="btn btn-outline dash-print" id="print-report">${H.icon('print', 17)} Print Report</button>
        </div>

        <form class="dash-filters dash-print" id="report-date-filter">
          <label class="field">From date<input type="date" name="start_date" value="${e(startDate)}"></label>
          <label class="field">To date<input type="date" name="end_date" value="${e(endDate)}"></label>
          <button type="submit" class="btn btn-primary">Apply Filter</button>
          <button type="button" class="btn btn-outline" id="reset-report-filter">Reset</button>
        </form>

        <div class="dash-stats dash-report-stats">
          ${[
            ['Total listed halls', ov.total_halls || 0],
            ['Active halls', ov.active_halls || 0],
            ['Total enquiries', ov.total_enquiries || 0],
            ['Confirmed enquiries', statusCounts.confirmed || 0],
            ['Upcoming events', ov.upcoming_events_count || 0]
          ].map(([name, value]) => ui.stat(name, value)).join('')}
        </div>

        <section class="dash-panel">
          <header><h2>Monthly Customer Enquiries</h2></header>
          ${ui.monthlyChart(report.monthlyEnquiries)}
        </section>

        <div class="dash-panels dash-report-panels">
          <section class="dash-panel">
            <header><h2>Location-Wise Hall Listings</h2></header>
            ${locationRows ? ui.table(['City', 'Total Halls', 'Active', 'Inactive'], locationRows) : ui.empty('No halls listed yet.')}
          </section>
          <section class="dash-panel">
            <header><h2>Most Enquired Halls</h2></header>
            ${mostEnquiredRows ? ui.table(['Marriage Hall', 'Total Enquiries', 'Confirmed'], mostEnquiredRows) : ui.empty('No enquiry records yet.')}
          </section>
        </div>

        <div class="dash-panels dash-report-panels">
          <section class="dash-panel">
            <header><h2>Monthly Enquiry Breakdown</h2></header>
            ${monthlyRows ? ui.table(['Month', 'Enquiries', 'Confirmed'], monthlyRows) : ui.empty('No monthly enquiry records.')}
          </section>
          <section class="dash-panel">
            <header><h2>Hall Availability Summary</h2></header>
            ${availabilityRows ? ui.table(['Marriage Hall', 'Status', 'Booked Events', 'Blocked Periods'], availabilityRows) : ui.empty('No halls listed yet.')}
          </section>
        </div>

        <section class="dash-panel">
          <header><h2>Upcoming Confirmed Events</h2></header>
          ${upcomingRows ? ui.table(['Reference', 'Marriage Hall', 'Customer & Event', 'Starts'], upcomingRows) : ui.empty('No upcoming confirmed events.')}
        </section>
      `);

      document.getElementById('print-report').addEventListener('click', () => window.print());
      const filterForm = document.getElementById('report-date-filter');
      filterForm.addEventListener('submit', async ev => {
        ev.preventDefault();
        startDate = filterForm.elements.start_date.value;
        endDate = filterForm.elements.end_date.value;
        await loadAndRender();
      });
      document.getElementById('reset-report-filter').addEventListener('click', async () => {
        startDate = '';
        endDate = '';
        await loadAndRender();
      });
    }

    await loadAndRender();
  };
})();
