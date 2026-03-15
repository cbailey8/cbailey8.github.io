/* =========================================================
   Wedding Guest Manager — Client-Side Application
   All data persisted in localStorage
   ========================================================= */

(function () {
  'use strict';

  // ── Data Store ──────────────────────────────────────────
  const STORAGE_KEY = 'weddingGuestManager';

  const defaultData = () => ({
    guests: [],
    events: [],
    tables: [],
    budget: { perHead: 0, favors: 0, other: 0 },
    activity: [],
    nextId: 1,
  });

  let data = loadData();

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        // Ensure all keys exist (migration)
        const d = defaultData();
        for (const k of Object.keys(d)) {
          if (!(k in parsed)) parsed[k] = d[k];
        }
        return parsed;
      }
    } catch (_) { /* ignore */ }
    return defaultData();
  }

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  function genId() {
    return data.nextId++;
  }

  // ── Utilities ───────────────────────────────────────────
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }

  function toast(msg, type) {
    const el = document.createElement('div');
    el.className = 'toast toast-' + (type || 'success');
    el.textContent = msg;
    $('#toast-container').appendChild(el);
    setTimeout(() => el.remove(), 3000);
  }

  function addActivity(msg) {
    data.activity.unshift({ msg, time: Date.now() });
    if (data.activity.length > 50) data.activity.length = 50;
  }

  function timeAgo(ts) {
    const diff = Date.now() - ts;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + 'm ago';
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return hrs + 'h ago';
    const days = Math.floor(hrs / 24);
    return days + 'd ago';
  }

  function escHtml(str) {
    if (!str) return '';
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // ── Navigation ──────────────────────────────────────────
  const navLinks = $$('.nav-links a');
  const views = $$('.view');

  function switchView(viewName) {
    views.forEach(v => v.classList.toggle('active', v.id === 'view-' + viewName));
    navLinks.forEach(a => a.classList.toggle('active', a.dataset.view === viewName));
    // Refresh the view
    const refreshMap = {
      dashboard: renderDashboard,
      guests: renderGuestList,
      events: renderEvents,
      seating: renderSeating,
      meals: renderMeals,
      budget: renderBudget,
      'import-export': () => {},
    };
    if (refreshMap[viewName]) refreshMap[viewName]();
    // Close mobile sidebar
    $('#sidebar').classList.remove('open');
  }

  navLinks.forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      switchView(a.dataset.view);
    });
  });

  // Hamburger
  $('#btn-hamburger').addEventListener('click', () => {
    $('#sidebar').classList.toggle('open');
  });

  // ── Modals ──────────────────────────────────────────────
  function openModal(id) { $('#' + id).classList.add('active'); }
  function closeModal(id) { $('#' + id).classList.remove('active'); }

  $$('.modal-close, [data-modal]').forEach(btn => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.modal || btn.closest('.modal-overlay').id;
      if (id) closeModal(id);
    });
  });

  // Close modal on overlay click
  $$('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) closeModal(overlay.id);
    });
  });

  // ── Guest CRUD ──────────────────────────────────────────
  function getGuest(id) { return data.guests.find(g => g.id === id); }

  function openGuestModal(guest) {
    const isEdit = !!guest;
    $('#modal-guest-title').textContent = isEdit ? 'Edit Guest' : 'Add Guest';
    $('#gf-id').value = isEdit ? guest.id : '';
    $('#gf-first').value = isEdit ? guest.firstName : '';
    $('#gf-last').value = isEdit ? guest.lastName : '';
    $('#gf-email').value = isEdit ? (guest.email || '') : '';
    $('#gf-phone').value = isEdit ? (guest.phone || '') : '';
    $('#gf-group').value = isEdit ? (guest.group || '') : '';
    $('#gf-rsvp').value = isEdit ? (guest.rsvp || 'pending') : 'pending';
    $('#gf-address').value = isEdit ? (guest.address || '') : '';
    $('#gf-meal').value = isEdit ? (guest.meal || '') : '';
    $('#gf-dietary').value = isEdit ? (guest.dietary || '') : '';
    $('#gf-allergies').value = isEdit ? (guest.allergies || '') : '';
    $('#gf-notes').value = isEdit ? (guest.notes || '') : '';
    $('#gf-plusone').checked = isEdit ? !!guest.plusOne : false;
    togglePlusOneFields();
    if (isEdit && guest.plusOne) {
      $('#gf-plusone-name').value = guest.plusOneName || '';
      $('#gf-plusone-meal').value = guest.plusOneMeal || '';
      $('#gf-plusone-dietary').value = guest.plusOneDietary || '';
      $('#gf-plusone-allergies').value = guest.plusOneAllergies || '';
    }
    populateTableDropdown();
    $('#gf-table').value = isEdit ? (guest.tableId || '') : '';
    populateGroupDatalist();
    openModal('modal-guest');
    $('#gf-first').focus();
  }

  function togglePlusOneFields() {
    $('#plusone-fields').style.display = $('#gf-plusone').checked ? 'block' : 'none';
  }
  $('#gf-plusone').addEventListener('change', togglePlusOneFields);

  function populateTableDropdown() {
    const sel = $('#gf-table');
    const current = sel.value;
    sel.innerHTML = '<option value="">-- Unassigned --</option>';
    data.tables.forEach(t => {
      sel.innerHTML += `<option value="${t.id}">${escHtml(t.name)}</option>`;
    });
    sel.value = current;
  }

  function populateGroupDatalist() {
    const dl = $('#group-datalist');
    dl.innerHTML = '';
    const groups = [...new Set(data.guests.map(g => g.group).filter(Boolean))];
    groups.sort().forEach(g => {
      dl.innerHTML += `<option value="${escHtml(g)}">`;
    });
  }

  function populateGroupFilter() {
    const sel = $('#guest-filter-group');
    const current = sel.value;
    sel.innerHTML = '<option value="">All Groups</option>';
    const groups = [...new Set(data.guests.map(g => g.group).filter(Boolean))];
    groups.sort().forEach(g => {
      sel.innerHTML += `<option value="${escHtml(g)}">${escHtml(g)}</option>`;
    });
    sel.value = current;
  }

  $('#guest-form').addEventListener('submit', e => {
    e.preventDefault();
    const id = $('#gf-id').value;
    const guestData = {
      firstName: $('#gf-first').value.trim(),
      lastName: $('#gf-last').value.trim(),
      email: $('#gf-email').value.trim(),
      phone: $('#gf-phone').value.trim(),
      group: $('#gf-group').value.trim(),
      rsvp: $('#gf-rsvp').value,
      address: $('#gf-address').value.trim(),
      meal: $('#gf-meal').value,
      dietary: $('#gf-dietary').value.trim(),
      allergies: $('#gf-allergies').value.trim(),
      notes: $('#gf-notes').value.trim(),
      plusOne: $('#gf-plusone').checked,
      plusOneName: $('#gf-plusone').checked ? $('#gf-plusone-name').value.trim() : '',
      plusOneMeal: $('#gf-plusone').checked ? $('#gf-plusone-meal').value : '',
      plusOneDietary: $('#gf-plusone').checked ? $('#gf-plusone-dietary').value.trim() : '',
      plusOneAllergies: $('#gf-plusone').checked ? $('#gf-plusone-allergies').value.trim() : '',
      tableId: $('#gf-table').value ? Number($('#gf-table').value) : null,
    };

    if (id) {
      // Edit
      const guest = getGuest(Number(id));
      if (guest) {
        Object.assign(guest, guestData);
        addActivity(`Updated ${guest.firstName} ${guest.lastName}`);
        toast('Guest updated');
      }
    } else {
      // Add
      guestData.id = genId();
      guestData.createdAt = Date.now();
      data.guests.push(guestData);
      addActivity(`Added ${guestData.firstName} ${guestData.lastName}`);
      toast('Guest added');
    }

    save();
    closeModal('modal-guest');
    renderGuestList();
    renderDashboard();
  });

  $('#btn-add-guest').addEventListener('click', () => openGuestModal(null));

  let confirmCallback = null;
  function confirmAction(message, cb) {
    $('#confirm-message').textContent = message;
    confirmCallback = cb;
    openModal('modal-confirm');
  }

  $('#btn-confirm-action').addEventListener('click', () => {
    closeModal('modal-confirm');
    if (confirmCallback) { confirmCallback(); confirmCallback = null; }
  });

  function deleteGuest(id) {
    const g = getGuest(id);
    if (!g) return;
    confirmAction(`Delete ${g.firstName} ${g.lastName}?`, () => {
      data.guests = data.guests.filter(x => x.id !== id);
      addActivity(`Deleted ${g.firstName} ${g.lastName}`);
      save();
      toast('Guest deleted');
      renderGuestList();
      renderDashboard();
    });
  }

  function quickRsvp(id, status) {
    const g = getGuest(id);
    if (!g) return;
    g.rsvp = status;
    addActivity(`${g.firstName} ${g.lastName} marked as ${status}`);
    save();
    toast(`${g.firstName} marked as ${status}`);
    renderGuestList();
    renderDashboard();
  }

  // ── Guest List Rendering ────────────────────────────────
  let sortCol = 'name';
  let sortDir = 'asc';

  function renderGuestList() {
    populateGroupFilter();
    const search = ($('#guest-search').value || '').toLowerCase();
    const filterRsvp = $('#guest-filter-rsvp').value;
    const filterGroup = $('#guest-filter-group').value;

    let guests = data.guests.filter(g => {
      const name = (g.firstName + ' ' + g.lastName).toLowerCase();
      if (search && !name.includes(search) && !(g.email || '').toLowerCase().includes(search)) return false;
      if (filterRsvp && g.rsvp !== filterRsvp) return false;
      if (filterGroup && g.group !== filterGroup) return false;
      return true;
    });

    // Sort
    guests.sort((a, b) => {
      let va, vb;
      switch (sortCol) {
        case 'name': va = a.firstName + ' ' + a.lastName; vb = b.firstName + ' ' + b.lastName; break;
        case 'group': va = a.group || ''; vb = b.group || ''; break;
        case 'rsvp': va = a.rsvp || ''; vb = b.rsvp || ''; break;
        case 'plusOne': va = a.plusOne ? 1 : 0; vb = b.plusOne ? 1 : 0; break;
        case 'meal': va = a.meal || ''; vb = b.meal || ''; break;
        case 'table':
          va = a.tableId ? (getTable(a.tableId) || {}).name || '' : '';
          vb = b.tableId ? (getTable(b.tableId) || {}).name || '' : '';
          break;
        default: va = ''; vb = '';
      }
      if (typeof va === 'string') { va = va.toLowerCase(); vb = vb.toLowerCase(); }
      if (va < vb) return sortDir === 'asc' ? -1 : 1;
      if (va > vb) return sortDir === 'asc' ? 1 : -1;
      return 0;
    });

    // Highlight sort column
    $$('#guest-table thead th').forEach(th => {
      th.classList.remove('sort-asc', 'sort-desc');
      if (th.dataset.sort === sortCol) th.classList.add('sort-' + sortDir);
    });

    const tbody = $('#guest-table-body');
    if (guests.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-state"><p>${data.guests.length === 0 ? 'No guests yet. Click "+ Add Guest" to get started.' : 'No guests match your filters.'}</p></td></tr>`;
    } else {
      tbody.innerHTML = guests.map(g => {
        const tableName = g.tableId ? (getTable(g.tableId) || {}).name || '' : '';
        return `<tr>
          <td><strong>${escHtml(g.firstName)} ${escHtml(g.lastName)}</strong>${g.email ? '<br><small style="color:var(--text-light)">' + escHtml(g.email) + '</small>' : ''}</td>
          <td>${escHtml(g.group || '-')}</td>
          <td><span class="badge badge-${g.rsvp}">${g.rsvp}</span></td>
          <td>${g.plusOne ? (escHtml(g.plusOneName) || 'Yes') : '-'}</td>
          <td>${g.meal ? '<span style="text-transform:capitalize">' + escHtml(g.meal) + '</span>' : '-'}</td>
          <td>${escHtml(tableName) || '-'}</td>
          <td>
            <button class="btn-icon" title="Edit" onclick="WGM.editGuest(${g.id})">&#9998;</button>
            <button class="btn-icon" title="Delete" onclick="WGM.deleteGuest(${g.id})">&#10005;</button>
            ${g.rsvp !== 'confirmed' ? `<button class="btn btn-sm btn-primary" style="margin-left:0.25rem" onclick="WGM.quickRsvp(${g.id},'confirmed')">Confirm</button>` : ''}
            ${g.rsvp !== 'declined' ? `<button class="btn btn-sm btn-secondary" onclick="WGM.quickRsvp(${g.id},'declined')">Decline</button>` : ''}
          </td>
        </tr>`;
      }).join('');
    }

    $('#guest-count-footer').textContent = `Showing ${guests.length} of ${data.guests.length} guests`;
  }

  // Table header sort
  $$('#guest-table thead th[data-sort]').forEach(th => {
    th.addEventListener('click', () => {
      if (sortCol === th.dataset.sort) {
        sortDir = sortDir === 'asc' ? 'desc' : 'asc';
      } else {
        sortCol = th.dataset.sort;
        sortDir = 'asc';
      }
      renderGuestList();
    });
  });

  $('#guest-search').addEventListener('input', renderGuestList);
  $('#guest-filter-rsvp').addEventListener('change', renderGuestList);
  $('#guest-filter-group').addEventListener('change', renderGuestList);

  // ── Dashboard ───────────────────────────────────────────
  function renderDashboard() {
    const guests = data.guests;
    const total = guests.length;
    const confirmed = guests.filter(g => g.rsvp === 'confirmed').length;
    const declined = guests.filter(g => g.rsvp === 'declined').length;
    const pending = guests.filter(g => g.rsvp === 'pending' || g.rsvp === 'invited').length;
    const plusOnes = guests.filter(g => g.plusOne && g.rsvp !== 'declined').length;
    const attending = confirmed + guests.filter(g => g.rsvp === 'confirmed' && g.plusOne).length;

    $('#stat-total').textContent = total;
    $('#stat-confirmed').textContent = confirmed;
    $('#stat-declined').textContent = declined;
    $('#stat-pending').textContent = pending;
    $('#stat-plusones').textContent = plusOnes;
    $('#stat-attending').textContent = attending;

    // RSVP progress
    const responded = confirmed + declined;
    const pct = total > 0 ? Math.round((responded / total) * 100) : 0;
    $('#rsvp-progress-bar').style.width = pct + '%';
    $('#rsvp-progress-text').textContent = `${pct}% responded (${responded}/${total})`;

    // Meal breakdown
    const meals = {};
    guests.filter(g => g.rsvp === 'confirmed').forEach(g => {
      if (g.meal) meals[g.meal] = (meals[g.meal] || 0) + 1;
      if (g.plusOne && g.plusOneMeal) meals[g.plusOneMeal] = (meals[g.plusOneMeal] || 0) + 1;
    });
    const mealDiv = $('#meal-breakdown-chart');
    if (Object.keys(meals).length === 0) {
      mealDiv.innerHTML = '<div class="breakdown-item"><span class="label" style="color:var(--text-light)">No meal selections yet</span></div>';
    } else {
      mealDiv.innerHTML = Object.entries(meals).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
        `<div class="breakdown-item"><span class="label">${escHtml(k)}</span><span class="count">${v}</span></div>`
      ).join('');
    }

    // Group breakdown
    const groups = {};
    guests.forEach(g => {
      const grp = g.group || 'Ungrouped';
      groups[grp] = (groups[grp] || 0) + 1;
    });
    const groupDiv = $('#group-breakdown');
    if (Object.keys(groups).length === 0) {
      groupDiv.innerHTML = '<div class="breakdown-item"><span class="label" style="color:var(--text-light)">No guests yet</span></div>';
    } else {
      groupDiv.innerHTML = Object.entries(groups).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
        `<div class="breakdown-item"><span class="label">${escHtml(k)}</span><span class="count">${v}</span></div>`
      ).join('');
    }

    // Recent activity
    const actDiv = $('#recent-activity');
    if (data.activity.length === 0) {
      actDiv.innerHTML = '<div class="activity-item" style="color:var(--text-light)">No recent activity</div>';
    } else {
      actDiv.innerHTML = data.activity.slice(0, 10).map(a =>
        `<div class="activity-item">${escHtml(a.msg)}<span class="activity-time">${timeAgo(a.time)}</span></div>`
      ).join('');
    }
  }

  // ── Events ──────────────────────────────────────────────
  function openEventModal(evt) {
    const isEdit = !!evt;
    $('#modal-event-title').textContent = isEdit ? 'Edit Event' : 'Add Event';
    $('#ef-id').value = isEdit ? evt.id : '';
    $('#ef-name').value = isEdit ? evt.name : '';
    $('#ef-date').value = isEdit ? (evt.date || '') : '';
    $('#ef-time').value = isEdit ? (evt.time || '') : '';
    $('#ef-location').value = isEdit ? (evt.location || '') : '';
    $('#ef-description').value = isEdit ? (evt.description || '') : '';
    $('#ef-invite-all').value = isEdit ? (evt.inviteAll ? 'yes' : 'no') : 'yes';
    openModal('modal-event');
    $('#ef-name').focus();
  }

  $('#btn-add-event').addEventListener('click', () => openEventModal(null));

  $('#event-form').addEventListener('submit', e => {
    e.preventDefault();
    const id = $('#ef-id').value;
    const eventData = {
      name: $('#ef-name').value.trim(),
      date: $('#ef-date').value,
      time: $('#ef-time').value,
      location: $('#ef-location').value.trim(),
      description: $('#ef-description').value.trim(),
      inviteAll: $('#ef-invite-all').value === 'yes',
    };

    if (id) {
      const evt = data.events.find(e => e.id === Number(id));
      if (evt) {
        Object.assign(evt, eventData);
        toast('Event updated');
      }
    } else {
      eventData.id = genId();
      eventData.guestIds = eventData.inviteAll ? data.guests.map(g => g.id) : [];
      data.events.push(eventData);
      addActivity(`Created event: ${eventData.name}`);
      toast('Event added');
    }
    save();
    closeModal('modal-event');
    renderEvents();
  });

  function renderEvents() {
    const container = $('#events-list');
    if (data.events.length === 0) {
      container.innerHTML = '<div class="empty-state"><p>No events yet. Add events like Ceremony, Reception, Rehearsal Dinner, etc.</p></div>';
      return;
    }
    container.innerHTML = data.events.map(evt => {
      const guestCount = evt.inviteAll ? data.guests.length : (evt.guestIds || []).length;
      const confirmedCount = data.guests.filter(g => {
        const invited = evt.inviteAll || (evt.guestIds || []).includes(g.id);
        return invited && g.rsvp === 'confirmed';
      }).length;
      return `<div class="event-card">
        <h4>${escHtml(evt.name)}</h4>
        <div class="event-meta">
          ${evt.date ? `<span>${evt.date}${evt.time ? ' at ' + evt.time : ''}</span>` : ''}
          ${evt.location ? `<span>${escHtml(evt.location)}</span>` : ''}
          ${evt.description ? `<span>${escHtml(evt.description)}</span>` : ''}
        </div>
        <div class="event-stats">
          <span><strong>${guestCount}</strong> invited</span>
          <span><strong>${confirmedCount}</strong> confirmed</span>
        </div>
        <div class="event-actions">
          <button class="btn btn-sm btn-secondary" onclick="WGM.editEvent(${evt.id})">Edit</button>
          <button class="btn btn-sm btn-danger" onclick="WGM.deleteEvent(${evt.id})">Delete</button>
        </div>
      </div>`;
    }).join('');
  }

  function deleteEvent(id) {
    const evt = data.events.find(e => e.id === id);
    if (!evt) return;
    confirmAction(`Delete event "${evt.name}"?`, () => {
      data.events = data.events.filter(e => e.id !== id);
      addActivity(`Deleted event: ${evt.name}`);
      save();
      toast('Event deleted');
      renderEvents();
    });
  }

  // ── Seating Chart ───────────────────────────────────────
  function getTable(id) { return data.tables.find(t => t.id === id); }

  function openTableModal(table) {
    const isEdit = !!table;
    $('#modal-table-title').textContent = isEdit ? 'Edit Table' : 'Add Table';
    $('#tf-id').value = isEdit ? table.id : '';
    $('#tf-name').value = isEdit ? table.name : '';
    $('#tf-capacity').value = isEdit ? table.capacity : 10;
    openModal('modal-table');
    $('#tf-name').focus();
  }

  $('#btn-add-table').addEventListener('click', () => openTableModal(null));

  $('#table-form').addEventListener('submit', e => {
    e.preventDefault();
    const id = $('#tf-id').value;
    const tableData = {
      name: $('#tf-name').value.trim(),
      capacity: Number($('#tf-capacity').value) || 10,
    };
    if (id) {
      const table = getTable(Number(id));
      if (table) { Object.assign(table, tableData); toast('Table updated'); }
    } else {
      tableData.id = genId();
      data.tables.push(tableData);
      addActivity(`Created table: ${tableData.name}`);
      toast('Table added');
    }
    save();
    closeModal('modal-table');
    renderSeating();
  });

  function renderSeating() {
    const tablesContainer = $('#seating-tables');
    const unseatedContainer = $('#unseated-list');

    // Get confirmed guests (only seat confirmed guests by default)
    const seatedGuests = data.guests.filter(g => g.rsvp === 'confirmed' || g.tableId);

    if (data.tables.length === 0) {
      tablesContainer.innerHTML = '<div class="empty-state"><p>No tables created yet. Click "+ Add Table" to set up your seating chart.</p></div>';
    } else {
      tablesContainer.innerHTML = data.tables.map(table => {
        const seated = seatedGuests.filter(g => g.tableId === table.id);
        const count = seated.length;
        const isFull = count >= table.capacity;
        return `<div class="table-card" data-table-id="${table.id}">
          <div class="table-card-header">
            <span>${escHtml(table.name)}</span>
            <span class="capacity-badge ${isFull ? 'full' : ''}">${count}/${table.capacity}</span>
          </div>
          <div class="table-card-body" data-table-id="${table.id}" ondragover="WGM.dragOver(event)" ondrop="WGM.dropOnTable(event, ${table.id})">
            ${seated.map(g => `<div class="table-guest" draggable="true" ondragstart="WGM.dragStart(event, ${g.id})">
              <span>${escHtml(g.firstName)} ${escHtml(g.lastName)}${g.plusOne ? ' (+1)' : ''}</span>
              <button class="remove-from-table" onclick="WGM.unseatGuest(${g.id})">&times;</button>
            </div>`).join('')}
            ${seated.length === 0 ? '<div style="color:var(--text-light);font-size:0.85rem;padding:0.5rem;text-align:center">Drop guests here</div>' : ''}
          </div>
          <div class="table-card-footer">
            <button class="btn-icon" title="Edit table" onclick="WGM.editTable(${table.id})">&#9998;</button>
            <button class="btn-icon" title="Delete table" onclick="WGM.deleteTable(${table.id})">&#10005;</button>
          </div>
        </div>`;
      }).join('');
    }

    // Unseated confirmed guests
    const unseated = data.guests.filter(g => g.rsvp === 'confirmed' && !g.tableId);
    if (unseated.length === 0) {
      unseatedContainer.innerHTML = '<div style="color:var(--text-light);font-size:0.85rem;padding:0.5rem">All confirmed guests are seated!</div>';
    } else {
      unseatedContainer.innerHTML = unseated.map(g =>
        `<div class="unseated-guest" draggable="true" ondragstart="WGM.dragStart(event, ${g.id})">${escHtml(g.firstName)} ${escHtml(g.lastName)}${g.plusOne ? ' (+1)' : ''}</div>`
      ).join('');
    }
  }

  // Drag and drop
  let dragGuestId = null;

  function dragStart(e, guestId) {
    dragGuestId = guestId;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', guestId);
  }

  function dragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    e.currentTarget.classList.add('drag-over');
  }

  function dropOnTable(e, tableId) {
    e.preventDefault();
    e.currentTarget.classList.remove('drag-over');
    if (dragGuestId == null) return;
    const guest = getGuest(dragGuestId);
    const table = getTable(tableId);
    if (!guest || !table) return;

    const seatedCount = data.guests.filter(g => g.tableId === tableId).length;
    if (seatedCount >= table.capacity) {
      toast(`${table.name} is full!`, 'error');
      return;
    }

    guest.tableId = tableId;
    addActivity(`Seated ${guest.firstName} ${guest.lastName} at ${table.name}`);
    save();
    renderSeating();
    dragGuestId = null;
  }

  function unseatGuest(id) {
    const g = getGuest(id);
    if (!g) return;
    g.tableId = null;
    save();
    renderSeating();
  }

  function deleteTable(id) {
    const t = getTable(id);
    if (!t) return;
    confirmAction(`Delete "${t.name}"? Guests will be unseated.`, () => {
      data.guests.forEach(g => { if (g.tableId === id) g.tableId = null; });
      data.tables = data.tables.filter(x => x.id !== id);
      addActivity(`Deleted table: ${t.name}`);
      save();
      toast('Table deleted');
      renderSeating();
    });
  }

  // Auto-assign unseated guests
  $('#btn-auto-seat').addEventListener('click', () => {
    const unseated = data.guests.filter(g => g.rsvp === 'confirmed' && !g.tableId);
    if (unseated.length === 0) { toast('All confirmed guests are seated!'); return; }

    let placed = 0;
    for (const guest of unseated) {
      // Try to seat with same group first
      let bestTable = null;
      if (guest.group) {
        bestTable = data.tables.find(t => {
          const count = data.guests.filter(g => g.tableId === t.id).length;
          const hasGroupMember = data.guests.some(g => g.tableId === t.id && g.group === guest.group);
          return count < t.capacity && hasGroupMember;
        });
      }
      // Fallback to any table with space
      if (!bestTable) {
        bestTable = data.tables.find(t => {
          const count = data.guests.filter(g => g.tableId === t.id).length;
          return count < t.capacity;
        });
      }
      if (bestTable) {
        guest.tableId = bestTable.id;
        placed++;
      }
    }
    if (placed > 0) {
      addActivity(`Auto-seated ${placed} guests`);
      save();
      toast(`Seated ${placed} guests`);
    } else {
      toast('No available seats. Add more tables.', 'error');
    }
    renderSeating();
  });

  // Drag-over visual on body elements
  document.addEventListener('dragend', () => {
    $$('.drag-over').forEach(el => el.classList.remove('drag-over'));
    dragGuestId = null;
  });

  // ── Meals & Dietary ─────────────────────────────────────
  function renderMeals() {
    const confirmed = data.guests.filter(g => g.rsvp === 'confirmed');

    // Meal summary (including +1s)
    const meals = {};
    confirmed.forEach(g => {
      const m = g.meal || 'unselected';
      meals[m] = (meals[m] || 0) + 1;
      if (g.plusOne) {
        const pm = g.plusOneMeal || 'unselected';
        meals[pm] = (meals[pm] || 0) + 1;
      }
    });
    const mealDiv = $('#meal-summary');
    if (Object.keys(meals).length === 0) {
      mealDiv.innerHTML = '<div class="breakdown-item"><span style="color:var(--text-light)">No confirmed guests yet</span></div>';
    } else {
      mealDiv.innerHTML = Object.entries(meals).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
        `<div class="breakdown-item"><span class="label">${escHtml(k)}</span><span class="count">${v}</span></div>`
      ).join('');
    }

    // Dietary summary
    const dietary = {};
    data.guests.forEach(g => {
      if (g.dietary) g.dietary.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).forEach(d => { dietary[d] = (dietary[d] || 0) + 1; });
      if (g.allergies) g.allergies.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).forEach(a => { dietary['ALLERGY: ' + a] = (dietary['ALLERGY: ' + a] || 0) + 1; });
      if (g.plusOneDietary) g.plusOneDietary.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).forEach(d => { dietary[d] = (dietary[d] || 0) + 1; });
      if (g.plusOneAllergies) g.plusOneAllergies.split(',').map(s => s.trim().toLowerCase()).filter(Boolean).forEach(a => { dietary['ALLERGY: ' + a] = (dietary['ALLERGY: ' + a] || 0) + 1; });
    });
    const dietDiv = $('#dietary-summary');
    if (Object.keys(dietary).length === 0) {
      dietDiv.innerHTML = '<div class="breakdown-item"><span style="color:var(--text-light)">No dietary requirements recorded</span></div>';
    } else {
      dietDiv.innerHTML = Object.entries(dietary).sort((a, b) => b[1] - a[1]).map(([k, v]) =>
        `<div class="breakdown-item"><span class="label">${escHtml(k)}</span><span class="count">${v}</span></div>`
      ).join('');
    }

    // Detailed table of guests with special requirements
    const special = data.guests.filter(g => g.dietary || g.allergies || g.plusOneDietary || g.plusOneAllergies);
    const tbody = $('#dietary-table-body');
    if (special.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" class="empty-state"><p>No guests with special dietary needs recorded</p></td></tr>';
    } else {
      let rows = '';
      special.forEach(g => {
        rows += `<tr>
          <td>${escHtml(g.firstName)} ${escHtml(g.lastName)}</td>
          <td style="text-transform:capitalize">${escHtml(g.meal || '-')}</td>
          <td>${escHtml(g.dietary || '-')}</td>
          <td>${escHtml(g.allergies || '-')}</td>
          <td>${escHtml(g.notes || '-')}</td>
        </tr>`;
        if (g.plusOne && (g.plusOneDietary || g.plusOneAllergies)) {
          rows += `<tr>
            <td style="padding-left:1.5rem;color:var(--text-light)">${escHtml(g.plusOneName || 'Guest of ' + g.firstName)} (+1)</td>
            <td style="text-transform:capitalize">${escHtml(g.plusOneMeal || '-')}</td>
            <td>${escHtml(g.plusOneDietary || '-')}</td>
            <td>${escHtml(g.plusOneAllergies || '-')}</td>
            <td>-</td>
          </tr>`;
        }
      });
      tbody.innerHTML = rows;
    }
  }

  // ── Budget ──────────────────────────────────────────────
  function renderBudget() {
    $('#cost-per-head').value = data.budget.perHead || 0;
    $('#cost-favors').value = data.budget.favors || 0;
    $('#cost-other').value = data.budget.other || 0;

    const costPerGuest = (data.budget.perHead || 0) + (data.budget.favors || 0) + (data.budget.other || 0);
    const confirmed = data.guests.filter(g => g.rsvp === 'confirmed');
    const attendingCount = confirmed.length + confirmed.filter(g => g.plusOne).length;
    const pendingGuests = data.guests.filter(g => g.rsvp === 'pending' || g.rsvp === 'invited');
    const ifAllCount = attendingCount + pendingGuests.length + pendingGuests.filter(g => g.plusOne).length;

    $('#budget-total-guests').textContent = attendingCount;
    $('#budget-cost-per').textContent = '$' + costPerGuest.toLocaleString();
    $('#budget-estimated').textContent = '$' + (costPerGuest * attendingCount).toLocaleString();
    $('#budget-if-all').textContent = '$' + (costPerGuest * ifAllCount).toLocaleString();
  }

  ['cost-per-head', 'cost-favors', 'cost-other'].forEach(id => {
    $('#' + id).addEventListener('input', () => {
      data.budget.perHead = Number($('#cost-per-head').value) || 0;
      data.budget.favors = Number($('#cost-favors').value) || 0;
      data.budget.other = Number($('#cost-other').value) || 0;
      save();
      renderBudget();
    });
  });

  // ── CSV Import ──────────────────────────────────────────
  const dropZone = $('#import-drop-zone');
  const fileInput = $('#csv-file-input');

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('dragover', e => { e.preventDefault(); dropZone.classList.add('drag-over'); });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', e => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files.length) handleCsvFile(e.dataTransfer.files[0]);
  });
  fileInput.addEventListener('change', () => { if (fileInput.files.length) handleCsvFile(fileInput.files[0]); });

  let csvData = null;
  let csvHeaders = [];

  function parseCSV(text) {
    const rows = [];
    let current = '';
    let inQuotes = false;
    const chars = text.split('');
    const row = [];

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      if (inQuotes) {
        if (ch === '"') {
          if (chars[i + 1] === '"') { current += '"'; i++; }
          else { inQuotes = false; }
        } else { current += ch; }
      } else {
        if (ch === '"') { inQuotes = true; }
        else if (ch === ',') { row.push(current.trim()); current = ''; }
        else if (ch === '\n' || (ch === '\r' && chars[i + 1] === '\n')) {
          if (ch === '\r') i++;
          row.push(current.trim());
          rows.push([...row]);
          row.length = 0;
          current = '';
        } else { current += ch; }
      }
    }
    if (current || row.length) { row.push(current.trim()); rows.push(row); }
    return rows;
  }

  const FIELD_MAP = [
    { field: 'firstName', labels: ['first name', 'first', 'firstname', 'given name'] },
    { field: 'lastName', labels: ['last name', 'last', 'lastname', 'surname', 'family name'] },
    { field: 'email', labels: ['email', 'e-mail', 'email address'] },
    { field: 'phone', labels: ['phone', 'telephone', 'mobile', 'cell', 'phone number'] },
    { field: 'group', labels: ['group', 'category', 'side', 'relation', 'party'] },
    { field: 'rsvp', labels: ['rsvp', 'status', 'rsvp status', 'response', 'attending'] },
    { field: 'meal', labels: ['meal', 'meal choice', 'entree', 'dinner', 'food'] },
    { field: 'dietary', labels: ['dietary', 'dietary restrictions', 'diet', 'dietary needs', 'dietary requirements'] },
    { field: 'allergies', labels: ['allergies', 'allergy', 'food allergies'] },
    { field: 'address', labels: ['address', 'mailing address', 'street address'] },
    { field: 'plusOneName', labels: ['plus one', 'plus one name', '+1', '+1 name', 'guest name', 'companion'] },
    { field: 'notes', labels: ['notes', 'comments', 'special notes', 'other'] },
    { field: 'name', labels: ['name', 'full name', 'guest name', 'guest'] },
  ];

  function autoMapColumn(header) {
    const h = header.toLowerCase().trim();
    for (const fm of FIELD_MAP) {
      if (fm.labels.includes(h)) return fm.field;
    }
    // Fuzzy: check if header contains any label
    for (const fm of FIELD_MAP) {
      for (const lbl of fm.labels) {
        if (h.includes(lbl) || lbl.includes(h)) return fm.field;
      }
    }
    return '';
  }

  function handleCsvFile(file) {
    const reader = new FileReader();
    reader.onload = e => {
      const rows = parseCSV(e.target.result);
      if (rows.length < 2) { toast('CSV appears empty', 'error'); return; }
      csvHeaders = rows[0];
      csvData = rows.slice(1).filter(r => r.some(cell => cell));

      // Build column mapping UI
      const mappingDiv = $('#column-mapping');
      const allFields = [
        { value: '', label: '-- Skip --' },
        { value: 'name', label: 'Full Name' },
        { value: 'firstName', label: 'First Name' },
        { value: 'lastName', label: 'Last Name' },
        { value: 'email', label: 'Email' },
        { value: 'phone', label: 'Phone' },
        { value: 'group', label: 'Group' },
        { value: 'rsvp', label: 'RSVP Status' },
        { value: 'meal', label: 'Meal Choice' },
        { value: 'dietary', label: 'Dietary Restrictions' },
        { value: 'allergies', label: 'Allergies' },
        { value: 'address', label: 'Address' },
        { value: 'plusOneName', label: 'Plus One Name' },
        { value: 'notes', label: 'Notes' },
      ];

      mappingDiv.innerHTML = csvHeaders.map((h, i) => {
        const mapped = autoMapColumn(h);
        return `<div class="form-row" style="align-items:center">
          <span style="flex:1;font-weight:600;font-size:0.9rem">${escHtml(h)}</span>
          <span style="color:var(--text-light);margin:0 0.5rem">→</span>
          <select class="csv-map filter-select" data-col="${i}" style="flex:1">
            ${allFields.map(f => `<option value="${f.value}" ${f.value === mapped ? 'selected' : ''}>${f.label}</option>`).join('')}
          </select>
        </div>`;
      }).join('');

      $('#import-preview').style.display = 'block';
      toast(`Found ${csvData.length} rows and ${csvHeaders.length} columns`);
    };
    reader.readAsText(file);
  }

  $('#btn-confirm-import').addEventListener('click', () => {
    if (!csvData) return;
    const mappings = {};
    $$('.csv-map').forEach(sel => {
      if (sel.value) mappings[sel.dataset.col] = sel.value;
    });

    let imported = 0;
    for (const row of csvData) {
      const guest = { id: genId(), createdAt: Date.now(), rsvp: 'pending', plusOne: false };
      for (const [colIdx, field] of Object.entries(mappings)) {
        const val = (row[colIdx] || '').trim();
        if (!val) continue;

        if (field === 'name') {
          // Split full name
          const parts = val.split(/\s+/);
          guest.firstName = parts[0] || '';
          guest.lastName = parts.slice(1).join(' ') || '';
        } else if (field === 'rsvp') {
          const lower = val.toLowerCase();
          if (lower.includes('confirm') || lower.includes('accept') || lower === 'yes' || lower === 'y') guest.rsvp = 'confirmed';
          else if (lower.includes('declin') || lower === 'no' || lower === 'n') guest.rsvp = 'declined';
          else if (lower.includes('invite')) guest.rsvp = 'invited';
          else guest.rsvp = 'pending';
        } else if (field === 'plusOneName') {
          if (val) { guest.plusOne = true; guest.plusOneName = val; }
        } else {
          guest[field] = val;
        }
      }

      // Skip if no name
      if (!guest.firstName && !guest.lastName) continue;
      if (!guest.firstName) guest.firstName = '';
      if (!guest.lastName) guest.lastName = '';

      data.guests.push(guest);
      imported++;
    }

    save();
    addActivity(`Imported ${imported} guests from CSV`);
    toast(`Imported ${imported} guests!`);
    csvData = null;
    csvHeaders = [];
    $('#import-preview').style.display = 'none';
    fileInput.value = '';
    renderGuestList();
    renderDashboard();
  });

  // ── CSV Export ──────────────────────────────────────────
  $('#btn-export-csv').addEventListener('click', () => {
    const headers = ['First Name', 'Last Name', 'Email', 'Phone', 'Group', 'RSVP', 'Meal', 'Dietary', 'Allergies', 'Address', 'Plus One', 'Plus One Name', 'Plus One Meal', 'Table', 'Notes'];
    const rows = data.guests.map(g => [
      g.firstName, g.lastName, g.email || '', g.phone || '', g.group || '',
      g.rsvp || '', g.meal || '', g.dietary || '', g.allergies || '',
      g.address || '', g.plusOne ? 'Yes' : 'No', g.plusOneName || '', g.plusOneMeal || '',
      g.tableId ? (getTable(g.tableId) || {}).name || '' : '', g.notes || ''
    ]);

    const csvContent = [headers, ...rows].map(r =>
      r.map(cell => '"' + String(cell).replace(/"/g, '""') + '"').join(',')
    ).join('\n');

    downloadFile(csvContent, 'wedding-guests.csv', 'text/csv');
    toast('CSV exported');
  });

  $('#btn-export-json').addEventListener('click', () => {
    downloadFile(JSON.stringify(data, null, 2), 'wedding-guests-backup.json', 'application/json');
    toast('JSON backup exported');
  });

  function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Clear Data ──────────────────────────────────────────
  $('#btn-clear-data').addEventListener('click', () => {
    confirmAction('Are you sure you want to delete ALL data? This cannot be undone.', () => {
      data = defaultData();
      save();
      toast('All data cleared');
      switchView('dashboard');
    });
  });

  // ── Global API (for inline onclick handlers) ────────────
  window.WGM = {
    editGuest: id => openGuestModal(getGuest(id)),
    deleteGuest: deleteGuest,
    quickRsvp: quickRsvp,
    editEvent: id => openEventModal(data.events.find(e => e.id === id)),
    deleteEvent: deleteEvent,
    editTable: id => openTableModal(getTable(id)),
    deleteTable: deleteTable,
    unseatGuest: unseatGuest,
    dragStart: dragStart,
    dragOver: dragOver,
    dropOnTable: dropOnTable,
  };

  // ── Initial Render ──────────────────────────────────────
  renderDashboard();
  renderGuestList();

})();
