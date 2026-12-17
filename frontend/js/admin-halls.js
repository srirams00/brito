/* Central administrator hall inventory management & real multipart image uploads. */
(() => {
  'use strict';
  const H = window.HB;
  const api = window.HBApi;
  const e = H.esc;
  const ui = H.ownerUI;

  function hallDetails(hall) {
    const coverSrc = hall.images?.[0] || 'assets/images/venue-1.jpg';
    H.modal(hall.name, `<img class="dash-preview-cover" alt="${e(hall.name)}" src="${e(coverSrc)}">
      <p style="margin-top:12px;">${e(hall.description)}</p>${ui.detailList([
        ['Hall owner', hall.ownerName],
        ['Business name', hall.businessName],
        ['Owner phone (sample)', '+91 ' + hall.ownerPhone],
        ['Owner WhatsApp (sample)', hall.ownerWhatsapp ? '+91 ' + hall.ownerWhatsapp : '—'],
        ['Owner email', hall.ownerEmail || '—'],
        ['Address', hall.address + ', ' + hall.city],
        ['Seating capacity', hall.capacity],
        ['Dining capacity', hall.dining],
        ['Climate control', hall.ac ? 'AC' : 'Non-AC'],
        ['Parking capacity', hall.parking],
        ['Number of rooms', hall.rooms],
        ['Estimated rental', H.money(hall.price) + ' / day'],
        ['Facilities', (hall.facilities || []).join(', ') || 'None listed'],
        ['Suitable events', (hall.suitableEvents || []).join(', ') || 'Marriage, Reception'],
        ['Featured', hall.featured ? 'Yes (Featured)' : 'No'],
        ['Listing status', hall.active ? 'Active' : 'Inactive']
      ])}`);
  }

  H.routes['admin/manage-halls'] = async () => {
    const halls = await api.getHalls({ includeAll: true });
    const cities = [...new Set(halls.map(h => h.city))].sort();

    H.app.innerHTML = H.dashboardShell('Manage Halls', `
      <div class="dash-intro">
        <p>${halls.length} marriage hall${halls.length === 1 ? '' : 's'} in directory (${halls.filter(h => h.active).length} active, ${halls.filter(h => !h.active).length} inactive)</p>
        ${ui.linkButton('admin/add-hall', 'Add New Hall', true)}
      </div>
      <div class="dash-filters">
        <label class="field">Search halls or owners<input id="admin-hall-search" type="search" placeholder="Hall name, city or owner"></label>
        <label class="field">City<select id="admin-hall-city"><option value="">All cities</option>${cities.map(c => `<option value="${e(c)}">${e(c)}</option>`).join('')}</select></label>
        <label class="field">Listing status<select id="admin-hall-status"><option value="">All listings</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="featured">Featured only</option></select></label>
      </div>
      <div class="dash-hall-grid" id="admin-halls-grid"></div>
    `);

    const list = document.getElementById('admin-halls-grid');
    const search = document.getElementById('admin-hall-search');
    const cityFilter = document.getElementById('admin-hall-city');
    const statusFilter = document.getElementById('admin-hall-status');

    function render() {
      const query = search.value.trim().toLowerCase();
      const chosenCity = cityFilter.value;
      const chosenStatus = statusFilter.value;
      const matches = halls.filter(hall => {
        const hay = [hall.name, hall.city, hall.ownerName, hall.businessName].join(' ').toLowerCase();
        if (!hay.includes(query)) return false;
        if (chosenCity && hall.city !== chosenCity) return false;
        if (chosenStatus === 'active' && !hall.active) return false;
        if (chosenStatus === 'inactive' && hall.active) return false;
        if (chosenStatus === 'featured' && !hall.featured) return false;
        return true;
      });

      list.innerHTML = matches.length ? matches.map(hall => `
        <article class="dash-hall">
          <div class="dash-hall-photo">
            <img src="${e(hall.images?.[0] || 'assets/images/venue-1.jpg')}" alt="${e(hall.name)}">
            <span>${ui.status(hall.active ? 'active' : 'inactive')}</span>
          </div>
          <div class="dash-hall-copy">
            <span class="dash-hall-city">${H.icon('pin', 14)} ${e(hall.city)} ${hall.featured ? '· ★ Featured' : ''}</span>
            <h2>${e(hall.name)}</h2>
            <p>${e(hall.ownerName)} (${e(hall.businessName)})<br>${e(hall.capacity)} seats · ${e(H.money(hall.price))} / day</p>
            <div class="dash-row-actions">
              <button class="btn btn-outline" data-hall-action="view" data-id="${e(hall.id)}">View</button>
              ${ui.linkButton('admin/edit-hall?id=' + encodeURIComponent(hall.id), 'Edit')}
              ${ui.linkButton('admin/availability?id=' + encodeURIComponent(hall.id), 'Calendar')}
            </div>
            <div class="dash-minor-actions">
              <button data-hall-action="toggle" data-id="${e(hall.id)}">${hall.active ? 'Deactivate' : 'Activate'}</button>
              <button data-hall-action="feature" data-id="${e(hall.id)}">${hall.featured ? 'Unfeature' : 'Mark Featured'}</button>
              <button class="dash-danger-link" data-hall-action="delete" data-id="${e(hall.id)}">Delete</button>
            </div>
          </div>
        </article>`).join('') : ui.empty(halls.length ? 'No halls match these filters.' : 'Add your first marriage hall.', halls.length ? '' : 'admin/add-hall', 'Add New Hall');
    }

    search.addEventListener('input', render);
    cityFilter.addEventListener('change', render);
    statusFilter.addEventListener('change', render);

    list.addEventListener('click', async event => {
      const button = event.target.closest('[data-hall-action]');
      if (!button) return;
      const hall = halls.find(item => String(item.id) === button.dataset.id);
      if (!hall) return;
      const act = button.dataset.hallAction;
      if (act === 'view') return hallDetails(hall);

      if (act === 'feature') {
        button.disabled = true;
        try {
          await api.toggleHallFeatured(hall.id, !hall.featured);
          H.toast(hall.featured ? 'Removed from featured halls.' : 'Marked as featured hall.');
          await H.routes['admin/manage-halls']();
        } catch (err) { button.disabled = false; H.toast(err.message, 'error'); }
        return;
      }

      const remove = act === 'delete';
      const verb = remove ? 'Delete' : hall.active ? 'Deactivate' : 'Activate';
      const message = remove
        ? 'This permanently removes the hall if it has no enquiries or bookings.'
        : hall.active
          ? 'Inactive halls are hidden from public Browse Halls results.'
          : 'This hall will immediately appear on the public Browse Halls page.';
      if (!await H.confirm(verb + ' ' + hall.name + '?', message, verb + ' hall')) return;
      button.disabled = true;
      try {
        if (remove) await api.removeHall(hall.id);
        else await api.toggleHallStatus(hall.id, !hall.active);
        H.toast(remove ? 'Hall deleted.' : 'Listing status updated.');
        await H.routes['admin/manage-halls']();
      } catch (error) { button.disabled = false; H.toast(error.message, 'error'); }
    });

    render();
  };

  async function hallForm(params, editing) {
    const owners = await api.getOwners();
    let hall = {};
    if (editing) {
      try {
        hall = await api.getHall(ui.getParam(params, 'id'), true);
      } catch {
        H.app.innerHTML = H.dashboardShell('Edit Hall', ui.empty('This hall could not be found.', 'admin/manage-halls', 'Manage Halls'));
        return;
      }
    }

    const chosenEvents = new Set(hall.suitableEvents || ['Marriage', 'Reception', 'Engagement']);
    let queuedFiles = [];

    function input(label, name, type = 'text', attrs = '', required = true) {
      return `<label class="field">${label}<input type="${type}" name="${name}" value="${e(hall[name] ?? '')}" ${attrs} ${required ? 'required' : ''}></label>`;
    }

    H.app.innerHTML = H.dashboardShell(editing ? 'Edit Marriage Hall' : 'Add New Marriage Hall', `
      <form class="dash-form" id="hall-form">
        <section class="dash-panel">
          <h2>Hall Owner Business Contact</h2>
          <p class="dash-lead" style="margin:4px 0 14px;">Select an existing hall owner from the directory or enter new owner details to create a contact record automatically.</p>
          <div class="dash-form-grid">
            <label class="field dash-span">Select existing owner from directory
              <select name="owner_id" id="owner-preset">
                <option value="">-- Create new owner contact record from fields below --</option>
                ${owners.map(o => `<option value="${e(o.id)}" ${String(hall.owner_id) === String(o.id) ? 'selected' : ''}>${e(o.businessName)} · ${e(o.name)} (${e(o.city)})</option>`).join('')}
              </select>
            </label>
            ${input('Hall owner name', 'ownerName', 'text', 'maxlength="120"')}
            ${input('Business name', 'businessName', 'text', 'maxlength="150"')}
            ${input('Owner phone number', 'ownerPhone', 'tel', 'inputmode="tel" pattern="(?:\\+91[ ]?)?[0-9]{10}" maxlength="14" title="Enter 10 digits"')}
            ${input('Owner WhatsApp number', 'ownerWhatsapp', 'tel', 'inputmode="tel" pattern="(?:\\+91[ ]?)?[0-9]{10}" maxlength="14" title="Enter 10 digits"', false)}
            <label class="field dash-span">Owner email address (optional)<input type="email" name="ownerEmail" value="${e(hall.ownerEmail || '')}" maxlength="150"></label>
          </div>
        </section>

        <section class="dash-panel">
          <h2>Marriage Hall Details</h2>
          <div class="dash-form-grid">
            ${input('Hall name', 'name', 'text', 'minlength="2" maxlength="150"')}
            ${input('City', 'city', 'text', 'minlength="2" maxlength="100" placeholder="e.g., Trichy, Chennai, Madurai"')}
            <label class="field dash-span">Full address<input name="address" value="${e(hall.address || '')}" minlength="3" maxlength="300" required></label>
            <label class="field dash-span">Hall description<textarea name="description" rows="4" minlength="5" maxlength="3000" required>${e(hall.description || '')}</textarea></label>
            ${input('Estimated rental price (₹ / day)', 'price', 'number', 'min="1" step="0.01"')}
            <label class="field">Air conditioning<select name="ac_type"><option value="AC"${hall.ac !== false ? ' selected' : ''}>AC</option><option value="Non-AC"${hall.ac === false ? ' selected' : ''}>Non-AC</option></select></label>
          </div>
        </section>

        <section class="dash-panel">
          <h2>Capacity, Facilities &amp; Status</h2>
          <div class="dash-form-grid">
            ${input('Seating capacity', 'capacity', 'number', 'min="1" step="1"')}
            ${input('Dining capacity', 'dining', 'number', 'min="1" step="1"')}
            ${input('Parking capacity (vehicles)', 'parking', 'number', 'min="0" step="1"')}
            ${input('Number of rooms', 'rooms', 'number', 'min="0" step="1"')}
            <label class="field">Featured status
              <select name="is_featured">
                <option value="false"${!hall.featured ? ' selected' : ''}>Standard listing</option>
                <option value="true"${hall.featured ? ' selected' : ''}>Featured on homepage</option>
              </select>
            </label>
            <label class="field">Listing status
              <select name="is_active">
                <option value="true"${hall.active !== false ? ' selected' : ''}>Active (visible in Browse Halls)</option>
                <option value="false"${hall.active === false ? ' selected' : ''}>Inactive (hidden from public)</option>
              </select>
            </label>
            <label class="field dash-span">Facilities<input name="facilities" value="${e((hall.facilities || []).join(', '))}" placeholder="Bridal suite, Mandapam stage, Generator backup, Catering kitchen"><small>Separate facilities with commas.</small></label>
            <div class="field dash-span">
              <span>Suitable event categories</span>
              <div style="display:flex;flex-wrap:wrap;gap:12px;margin-top:4px;font-weight:400;">
                ${HBValidation.eventTypes.map(ev => `<label style="display:inline-flex;align-items:center;gap:6px;cursor:pointer;">
                  <input type="checkbox" name="suitableEvents" value="${e(ev)}" ${chosenEvents.has(ev) ? 'checked' : ''} style="width:auto;min-height:auto;">
                  ${e(ev)}
                </label>`).join('')}
              </div>
            </div>
          </div>
        </section>

        <section class="dash-panel">
          <h2>Hall Images (JPG, JPEG, PNG, WEBP · Max 5 MB each)</h2>
          <label class="field">${editing ? 'Upload additional hall photos' : 'Select hall photos to upload'}
            <input type="file" id="hall-photos" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" multiple>
            <small>${editing ? 'Files upload immediately to the Flask backend.' : 'Selected files will upload automatically when the hall is published.'}</small>
          </label>
          <div class="dash-gallery" id="gallery-preview" aria-live="polite"></div>
        </section>

        <p class="dash-error" id="hall-form-error" role="alert"></p>
        <div class="dash-actions">
          ${ui.linkButton('admin/manage-halls', 'Cancel')}
          <button class="btn btn-primary" type="submit">${editing ? 'Save Changes' : 'Publish Hall'}</button>
        </div>
      </form>
    `);

    const form = document.getElementById('hall-form');
    const ownerSelect = document.getElementById('owner-preset');
    const picker = document.getElementById('hall-photos');
    const preview = document.getElementById('gallery-preview');
    const errors = document.getElementById('hall-form-error');
    const save = form.querySelector('[type="submit"]');

    function fillOwnerFields(ownerId) {
      const owner = owners.find(o => String(o.id) === String(ownerId));
      if (!owner) return;
      form.elements.ownerName.value = owner.name;
      form.elements.businessName.value = owner.businessName;
      form.elements.ownerPhone.value = owner.phone;
      form.elements.ownerWhatsapp.value = owner.whatsapp || owner.phone;
      form.elements.ownerEmail.value = owner.email || '';
    }

    ownerSelect.addEventListener('change', () => fillOwnerFields(ownerSelect.value));

    function renderGallery() {
      if (editing) {
        const records = hall.image_records || [];
        if (!records.length) {
          preview.innerHTML = '<p class="muted" style="font-size:.85rem;">No uploaded photos yet. A local fallback photo is shown until images are uploaded.</p>';
          return;
        }
        preview.innerHTML = records.map((img, idx) => {
          const isCover = hall.cover_image && hall.cover_image === img.url;
          return `<figure>
            <img src="${e(img.url)}" alt="${e(img.alt_text || 'Hall photo ' + (idx + 1))}">
            <figcaption style="flex-wrap:wrap;gap:4px;">
              <span>${isCover ? '<strong>Cover</strong>' : `Photo ${idx + 1}`}</span>
              ${isCover ? '' : `<button type="button" data-cover="${e(img.id)}">Set cover</button>`}
              <button type="button" data-remove-id="${e(img.id)}" aria-label="Remove photo ${idx + 1}">Remove</button>
            </figcaption>
          </figure>`;
        }).join('');
      } else {
        preview.innerHTML = queuedFiles.map((file, idx) => {
          const blobUrl = URL.createObjectURL(file);
          return `<figure>
            <img src="${e(blobUrl)}" alt="${e(file.name)}">
            <figcaption>${idx === 0 ? 'Cover' : `Photo ${idx + 1}`} <button type="button" data-remove-queued="${idx}">Remove</button></figcaption>
          </figure>`;
        }).join('');
      }
    }

    preview.addEventListener('click', async event => {
      const removeQueued = event.target.closest('[data-remove-queued]');
      if (removeQueued) {
        queuedFiles.splice(Number(removeQueued.dataset.removeQueued), 1);
        renderGallery();
        return;
      }
      const coverBtn = event.target.closest('[data-cover]');
      if (coverBtn && editing) {
        try {
          hall = await api.setHallCoverImage(hall.id, Number(coverBtn.dataset.cover));
          H.toast('Cover image updated.');
          renderGallery();
        } catch (err) { H.toast(err.message, 'error'); }
        return;
      }
      const removeBtn = event.target.closest('[data-remove-id]');
      if (removeBtn && editing) {
        try {
          hall = await api.deleteHallImage(hall.id, Number(removeBtn.dataset.removeId));
          H.toast('Image removed.');
          renderGallery();
        } catch (err) { H.toast(err.message, 'error'); }
      }
    });

    picker.addEventListener('change', async () => {
      errors.textContent = '';
      const files = [...picker.files];
      if (!files.length) return;
      for (const f of files) {
        if (f.size > 5 * 1024 * 1024) {
          errors.textContent = `${f.name} exceeds the 5 MB image upload limit.`;
          picker.value = '';
          return;
        }
      }
      if (editing) {
        picker.disabled = save.disabled = true;
        try {
          hall = await api.uploadHallImages(hall.id, files);
          H.toast('Hall images uploaded.');
          renderGallery();
        } catch (err) {
          errors.textContent = err.message;
        } finally {
          picker.value = '';
          picker.disabled = save.disabled = false;
        }
      } else {
        queuedFiles.push(...files);
        picker.value = '';
        renderGallery();
      }
    });

    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (save.disabled) return;
      errors.textContent = '';
      save.disabled = true;
      try {
        const fd = new FormData(form);
        let ownerId = fd.get('owner_id');
        const ownerPayload = {
          owner_name: String(fd.get('ownerName') || '').trim(),
          business_name: String(fd.get('businessName') || '').trim(),
          phone: String(fd.get('ownerPhone') || '').trim(),
          whatsapp_number: String(fd.get('ownerWhatsapp') || fd.get('ownerPhone') || '').trim(),
          email: String(fd.get('ownerEmail') || '').trim(),
          city: String(fd.get('city') || '').trim(),
          business_address: String(fd.get('address') || '').trim()
        };

        if (!ownerId) {
          const createdOwner = await api.addOwner(ownerPayload);
          ownerId = createdOwner.id;
          owners.push(createdOwner);
          const opt = document.createElement('option');
          opt.value = String(createdOwner.id);
          opt.textContent = `${createdOwner.businessName} · ${createdOwner.name} (${createdOwner.city})`;
          opt.selected = true;
          ownerSelect.appendChild(opt);
        } else if (editing) {
          const existingOwner = owners.find(o => String(o.id) === String(ownerId));
          if (existingOwner && (
            existingOwner.name !== ownerPayload.owner_name ||
            existingOwner.businessName !== ownerPayload.business_name ||
            existingOwner.phone !== ownerPayload.phone ||
            (existingOwner.whatsapp || existingOwner.phone) !== ownerPayload.whatsapp_number ||
            (existingOwner.email || '') !== ownerPayload.email
          )) {
            await api.updateOwner(ownerId, {
              ...ownerPayload,
              city: existingOwner.city || ownerPayload.city,
              business_address: existingOwner.address || ownerPayload.business_address
            });
          }
        }

        const payload = {
          owner_id: Number(ownerId),
          hall_name: String(fd.get('name')).trim(),
          city: String(fd.get('city')).trim(),
          address: String(fd.get('address')).trim(),
          description: String(fd.get('description')).trim(),
          rental_price: Number(fd.get('price')),
          ac_type: fd.get('ac_type'),
          seating_capacity: Number(fd.get('capacity')),
          dining_capacity: Number(fd.get('dining')),
          parking_capacity: Number(fd.get('parking')),
          number_of_rooms: Number(fd.get('rooms')),
          is_featured: fd.get('is_featured') === 'true',
          is_active: fd.get('is_active') === 'true',
          facilities: String(fd.get('facilities') || '').split(',').map(v => v.trim()).filter(Boolean),
          suitable_events: fd.getAll('suitableEvents')
        };

        if (editing) {
          await api.updateHall(hall.id, payload);
          H.toast('Hall details updated.');
          H.go('admin/manage-halls');
        } else {
          const created = await api.addHall(payload);
          if (queuedFiles.length) {
            try {
              await api.uploadHallImages(created.id, queuedFiles);
            } catch (imgErr) {
              H.toast('Hall saved, but image upload failed: ' + imgErr.message, 'error');
              H.go('admin/edit-hall?id=' + encodeURIComponent(created.id));
              return;
            }
          }
          H.toast('New marriage hall published.');
          H.go('admin/manage-halls');
        }
      } catch (error) {
        errors.textContent = error.message;
        save.disabled = false;
      }
    });

    renderGallery();
  }

  H.routes['admin/add-hall'] = params => hallForm(params, false);
  H.routes['admin/edit-hall'] = params => hallForm(params, true);
})();
