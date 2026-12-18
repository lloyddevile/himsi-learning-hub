    let token = localStorage.getItem('himsi_admin_token') || '';
    let loadedMenus = [];
    let activePage = 'overview';
    let hasUnsavedChanges = false;
    let activityLogs = [];
    let pendingBackupData = null;
    let pendingBulkRows = [];
    const trackUnsavedChanges = event => {
      if (event.target.closest('.menu-editor, .create-panel, #admin-users')) hasUnsavedChanges = true;
    };
    window.addEventListener('beforeunload', event => {
      if (!hasUnsavedChanges) return;
      event.preventDefault();
      event.returnValue = '';
    });
    const loginSection = document.getElementById('login-section');
    const adminSection = document.getElementById('admin-section');
    adminSection.addEventListener('input', trackUnsavedChanges);
    adminSection.addEventListener('change', trackUnsavedChanges);
    const dashboardLayout = document.getElementById('dashboard-layout');
    const sidebarToggle = document.getElementById('sidebar-toggle');
    const sidebarBackdrop = document.getElementById('sidebar-backdrop');
    let isMobileSidebar = window.matchMedia('(max-width: 900px)').matches;

    function syncSidebarControl(expanded) {
      sidebarToggle.setAttribute('aria-expanded', String(expanded));
      sidebarToggle.setAttribute('aria-label', expanded ? 'Tutup navigasi' : 'Buka navigasi');
      sidebarBackdrop.setAttribute('aria-hidden', String(!expanded || !isMobileSidebar));
    }

    function closeMobileSidebar() {
      dashboardLayout.classList.remove('sidebar-open');
      syncSidebarControl(false);
    }

    function showPage(pageName) {
      activePage = pageName;
      if (isMobileSidebar) closeMobileSidebar();
      document.querySelectorAll('.dashboard-nav').forEach(button => {
        button.classList.toggle('active', button.dataset.page === pageName);
      });
      document.querySelectorAll('.page-view').forEach(page => {
        page.classList.toggle('hidden', page.id !== `page-${pageName}`);
      });
      renderMenuPage();
      if (pageName === 'activity') loadActivity();
      if (pageName === 'accounts') loadAdminUsers();
      if (pageName === 'trash') loadTrash();
    }

    document.querySelectorAll('.dashboard-nav').forEach(button => {
      button.addEventListener('click', () => showPage(button.dataset.page));
    });
    sidebarToggle.addEventListener('click', () => {
      const open = isMobileSidebar
        ? dashboardLayout.classList.toggle('sidebar-open')
        : dashboardLayout.classList.toggle('sidebar-collapsed');
      syncSidebarControl(isMobileSidebar ? open : !open);
    });
    sidebarBackdrop.addEventListener('click', closeMobileSidebar);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && dashboardLayout.classList.contains('sidebar-open')) {
        closeMobileSidebar();
        sidebarToggle.focus();
      }
    });
    window.addEventListener('resize', () => {
      const mobile = window.matchMedia('(max-width: 900px)').matches;
      if (mobile === isMobileSidebar) return;
      isMobileSidebar = mobile;
      dashboardLayout.classList.remove('sidebar-open', 'sidebar-collapsed');
      syncSidebarControl(!isMobileSidebar);
    });
    document.querySelectorAll('[data-open-page]').forEach(button => {
      button.addEventListener('click', () => showPage(button.dataset.openPage));
    });
    document.getElementById('quick-export-backup').addEventListener('click', exportBackup);
    document.getElementById('search-button').addEventListener('click', runSearch);
    document.getElementById('admin-search').addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      runSearch();
    });
    document.getElementById('activity-search').addEventListener('input', renderActivityLogs);
    document.getElementById('activity-action-filter').addEventListener('change', renderActivityLogs);
    document.getElementById('refresh-trash-button').addEventListener('click', loadTrash);
    document.getElementById('check-content-button').addEventListener('click', checkContentQuality);
    document.getElementById('download-csv-template').addEventListener('click', downloadCsvTemplate);
    document.getElementById('bulk-import-file').addEventListener('change', previewBulkImport);
    document.getElementById('apply-bulk-import').addEventListener('click', applyBulkImport);
    document.getElementById('import-backup').addEventListener('change', previewBackupImport);
    document.getElementById('apply-backup-import').addEventListener('click', applyBackupImport);
    document.getElementById('close-preview-dialog').addEventListener('click', () => {
      document.getElementById('content-preview-dialog').close();
    });

    function showAdmin() {
      loginSection.classList.add('hidden');
      adminSection.classList.remove('hidden');
      showPage('overview');
      loadMenus();
      loadTrash();
    }
    const adminThemeToggle = document.getElementById('admin-theme-toggle');
    const adminThemeIcon = document.getElementById('admin-theme-icon');
    const adminThemeLabel = document.getElementById('admin-theme-label');
    const savedTheme = localStorage.getItem('himsi_admin_theme');
    let adminTheme = savedTheme === 'light' ? 'light' : 'dark';

    function setAdminTheme(theme) {
      adminTheme = theme;
      document.documentElement.setAttribute('data-admin-theme', theme);
      adminThemeIcon.textContent = theme === 'dark' ? '\u2600' : '\u263d';
      adminThemeLabel.textContent = theme === 'dark' ? 'Terang' : 'Gelap';
      adminThemeToggle.setAttribute('aria-label', `Ganti ke tema ${theme === 'dark' ? 'terang' : 'gelap'}`);
      localStorage.setItem('himsi_admin_theme', theme);
    }

    setAdminTheme(adminTheme);
    adminThemeToggle.addEventListener('click', () => {
      setAdminTheme(adminTheme === 'dark' ? 'light' : 'dark');
    });
    async function api(path, options = {}) {
      const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
      if (token) headers.Authorization = `Bearer ${token}`;
      const response = await fetch(window.himsiApiUrl(path), { ...options, headers });
      if (response.status === 204) return null;
      if (!(response.headers.get('content-type') || '').includes('application/json')) {
        throw new Error(`Respons server tidak valid (HTTP ${response.status}). Pastikan server sudah dimulai ulang.`);
      }
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Permintaan gagal');
      return data;
    }
    document.getElementById('login-button').addEventListener('click', async () => {
      try {
        const result = await api('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username: document.getElementById('username').value, password: document.getElementById('password').value })
        });
        token = result.token;
        localStorage.setItem('himsi_admin_token', token);
        showAdmin();
      } catch (error) { alert(error.message); }
    });
    document.getElementById('logout-button').addEventListener('click', () => {
      if (hasUnsavedChanges && !confirm('Ada perubahan yang belum disimpan. Tetap keluar dan buang perubahan?')) return;
      hasUnsavedChanges = false;
      token = '';
      localStorage.removeItem('himsi_admin_token');
      adminSection.classList.add('hidden');
      loginSection.classList.remove('hidden');
    });
    document.getElementById('create-admin-button').addEventListener('click', async () => {
      try {
        const username = document.getElementById('new-admin-username').value.trim();
        const password = document.getElementById('new-admin-password').value;
        await api('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            username,
            password,
            role: document.getElementById('new-admin-role').value,
            active: true
          })
        });
        document.getElementById('new-admin-username').value = '';
        document.getElementById('new-admin-password').value = '';
        setStatus(`Akun admin ${username} berhasil dibuat.`);
        loadAdminUsers();
      } catch (error) { alert(error.message); }
    });
    async function loadAdminUsers() {
      try {
        const users = await api('/api/admin/users');
        document.getElementById('admin-users').innerHTML = users.map(user =>
          `<div class="entry">
            <label>Username</label>
            <input id="username-${user.id}" value="${escapeHtml(user.username)}">
            <label>Password baru (kosongkan jika tidak diganti)</label>
            <input id="password-${user.id}" type="password" placeholder="Password baru">
            <label>Role</label>
            <select id="role-${user.id}">
              <option value="editor" ${user.role === 'editor' ? 'selected' : ''}>Editor</option>
              <option value="super_admin" ${user.role === 'super_admin' ? 'selected' : ''}>Super Admin</option>
            </select>
            <label>Status</label>
            <select id="active-${user.id}">
              <option value="true" ${user.active ? 'selected' : ''}>Aktif</option>
              <option value="false" ${!user.active ? 'selected' : ''}>Nonaktif</option>
            </select>
            <div class="actions">
              <button class="primary" onclick="saveAdmin(${user.id})">Simpan</button>
              <button class="danger" onclick="deleteAdmin(${user.id})">Hapus</button>
            </div>
          </div>`
        ).join('');
      } catch (error) { alert(error.message); }
    }
    async function saveAdmin(id) {
      try {
        await api(`/api/admin/users/${id}`, {
          method: 'PUT',
          body: JSON.stringify({
            username: document.getElementById(`username-${id}`).value,
            password: document.getElementById(`password-${id}`).value,
            role: document.getElementById(`role-${id}`).value,
            active: document.getElementById(`active-${id}`).value === 'true'
          })
        });
        setStatus('Akun admin berhasil diperbarui.');
        loadAdminUsers();
      } catch (error) { alert(error.message); }
    }
    async function deleteAdmin(id) {
      if (!confirm('Hapus akun admin ini?')) return;
      try {
        await api(`/api/admin/users/${id}`, { method: 'DELETE' });
        setStatus('Akun admin berhasil dihapus.');
        loadAdminUsers();
      } catch (error) { alert(error.message); }
    }
    document.getElementById('create-menu-button').addEventListener('click', async () => {
      try {
        const number = Number(document.getElementById('new-menu-number').value);
        const name = document.getElementById('new-menu-name').value.trim();
        if (!Number.isInteger(number) || number < 1) {
          document.getElementById('new-menu-number').focus();
          throw new Error('Isi urutan menu dengan angka 1 atau lebih.');
        }
        if (!name) {
          document.getElementById('new-menu-name').focus();
          throw new Error('Isi nama menu terlebih dahulu.');
        }
        const lines = document.getElementById('new-menu-lines').value.split(',').map(value => Number(value.trim()));
        if (lines.some(value => value !== 0 && value !== 1)) {
          document.getElementById('new-menu-lines').focus();
          throw new Error('Pola simbol hanya boleh berisi angka 0 atau 1.');
        }
        await api('/api/admin/menus', {
          method: 'POST',
          body: JSON.stringify({
            number,
            name,
            lines,
            cardLayout: document.getElementById('new-menu-layout').value
          })
        });
        document.getElementById('new-menu-number').value = '';
        document.getElementById('new-menu-name').value = '';
        setStatus('Menu berhasil ditambahkan.');
        loadMenus();
      } catch (error) { setErrorStatus(error.message); }
    });
    async function loadMenus() {
      try {
        const menus = await api('/api/admin/menus');
        loadedMenus = menus;
        document.getElementById('stat-menus').textContent = menus.filter(menu => menu.published && !menu.isDraft).length;
        document.getElementById('stat-cards').textContent = menus.reduce((total, menu) => total + (menu.cards || []).length, 0);
        document.getElementById('stat-schedules').textContent = menus.reduce((total, menu) => total + (menu.schedule || []).length, 0);
        document.getElementById('stat-media').textContent = menus.reduce((total, menu) => total + (menu.mediaItems || []).length, 0);
        document.getElementById('badge-menus').textContent = menus.length;
        document.getElementById('badge-cards').textContent = menus.reduce((total, menu) => total + (menu.cards || []).length, 0);
        document.getElementById('badge-schedules').textContent = menus.reduce((total, menu) => total + (menu.schedule || []).length, 0);
        document.getElementById('badge-media').textContent = menus.reduce((total, menu) => total + (menu.mediaItems || []).length, 0);
        checkContentQuality();
        renderMenuPage();
      } catch (error) {
        if (error.message.includes('Token')) document.getElementById('logout-button').click();
        alert(error.message);
      }
    }
    function renderMenuPage() {
      const pageConfig = {
        menus: { target: 'menu-management-list', predicate: () => true },
        cards: { target: 'card-management-list', predicate: menu => ['rect', 'square'].includes(menu.cardLayout) },
        schedules: { target: 'schedule-management-list', predicate: menu => menu.cardLayout === 'schedule' },
        documentation: { target: 'documentation-management-list', predicate: menu => menu.cardLayout === 'media' }
      }[activePage];
      if (!pageConfig) return;
      ['menu-management-list', 'card-management-list', 'schedule-management-list', 'documentation-management-list']
        .filter(id => id !== pageConfig.target)
        .forEach(id => { document.getElementById(id).innerHTML = ''; });
      const target = document.getElementById(pageConfig.target);
      target.innerHTML = loadedMenus
        .filter(pageConfig.predicate)
        .map(renderMenuEditor)
        .join('') || '<div class="empty-state">Belum ada konten untuk halaman ini.</div>';
    }
    function renderMenuEditor(menu) {
      const menuType = {
        rect: 'Materi belajar',
        square: 'Sumber belajar',
        media: 'Dokumentasi',
        schedule: 'Jadwal'
      }[menu.cardLayout] || 'Menu';
      return `
        <section class="menu-editor">
          <div class="menu-editor-heading">
            <div>
              <p class="eyebrow">MENU ${String(menu.number).padStart(2, '0')} · ${menuType}</p>
              <h3>${escapeHtml(menu.name)}</h3>
            </div>
            <span class="publish-state ${menu.published && !menu.isDraft ? 'is-published' : 'is-draft'}">
              ${menu.isDraft ? 'Draft' : menu.published ? 'Tayang' : 'Disembunyikan'}
            </span>
          </div>
          <label for="menu-name-${menu.id}">Nama menu</label>
          <input id="menu-name-${menu.id}" value="${escapeHtml(menu.name)}">
          <label for="menu-number-${menu.id}">Urutan menu</label>
          <input id="menu-number-${menu.id}" type="number" min="1" value="${menu.number}">
          <small class="field-hint">Nomor lebih kecil tampil lebih dulu.</small>
          <label for="menu-icon-${menu.id}">Ikon (opsional)</label>
          <input id="menu-icon-${menu.id}" value="${escapeHtml(menu.icon || '')}" placeholder="Contoh: 📚">
          <small class="field-hint">Kosongkan jika ingin memakai ikon bawaan.</small>
          <label for="menu-lines-${menu.id}">Pola simbol (0 atau 1)</label>
          <input id="menu-lines-${menu.id}" value="${menu.lines.join(',')}">
          <small class="field-hint">Biarkan nilai ini jika tidak ingin mengubah simbol.</small>
          <label for="menu-published-${menu.id}">Penayangan di halaman utama</label>
          <select id="menu-published-${menu.id}">
            <option value="true" ${menu.published ? 'selected' : ''}>Tampilkan</option>
            <option value="false" ${!menu.published ? 'selected' : ''}>Sembunyikan</option>
          </select>
          <label class="checkbox-label"><input id="menu-draft-${menu.id}" type="checkbox" ${menu.isDraft ? 'checked' : ''}> Simpan sebagai draft (belum tampil)</label>
          <div class="actions">
            <button class="primary" onclick="saveMenu(${menu.id})">Simpan perubahan</button>
            <button type="button" onclick="previewMenu(${menu.id})">Pratinjau</button>
            <button class="danger" onclick="deleteMenu(${menu.id})">Hapus Menu</button>
          </div>
          <p class="field-hint">Setelah disimpan, buka Tampilan Utama untuk memeriksa hasilnya.</p>
          ${renderCreateEntry(menu)}
          <div class="grid">${renderEntries(menu)}</div>
        </section>`;
    }
    function checkContentQuality() {
      const issues = [];
      for (const menu of loadedMenus) {
        const page = menu.cardLayout === 'schedule' ? 'schedules'
          : menu.cardLayout === 'media' ? 'documentation'
          : 'cards';
        const cards = menu.cards || [];
        const schedules = menu.schedule || [];
        const media = menu.mediaItems || [];
        if (!menu.name.trim()) issues.push({ page: 'menus', message: `Menu nomor ${menu.number} belum memiliki nama.` });
        if (menu.cardLayout === 'schedule' && !schedules.length) issues.push({ page, message: `Menu "${menu.name}" belum memiliki jadwal.` });
        if (menu.cardLayout === 'media' && !media.length) issues.push({ page, message: `Menu "${menu.name}" belum memiliki dokumentasi.` });
        if (['rect', 'square'].includes(menu.cardLayout) && !cards.length) issues.push({ page, message: `Menu "${menu.name}" belum memiliki materi.` });

        const titles = new Set();
        const urls = new Set();
        for (const card of cards) {
          if (!card.title.trim()) issues.push({ page, message: `Ada materi tanpa nama pada menu "${menu.name}".` });
          const title = card.title.trim().toLowerCase();
          if (title && titles.has(title)) issues.push({ page, message: `Judul "${card.title}" muncul lebih dari sekali pada menu "${menu.name}".` });
          if (title) titles.add(title);
          if (card.url) {
            try {
              const url = new URL(card.url);
              if (!['http:', 'https:'].includes(url.protocol)) throw new Error('protokol tidak diizinkan');
              if (urls.has(url.href)) issues.push({ page, message: `Tautan ${url.href} digunakan lebih dari sekali pada menu "${menu.name}".` });
              urls.add(url.href);
            } catch {
              issues.push({ page, message: `Tautan pada materi "${card.title}" tidak valid.` });
            }
          }
        }
        for (const schedule of schedules) {
          if (!schedule.day || !schedule.topic || !schedule.time) {
            issues.push({ page, message: `Jadwal pada menu "${menu.name}" belum lengkap.` });
          }
        }
        for (const item of media) {
          if (!item.src) issues.push({ page, message: `Dokumentasi pada menu "${menu.name}" belum memiliki foto.` });
        }
      }

      const result = document.getElementById('content-health-results');
      if (!issues.length) {
        result.innerHTML = '<p class="health-success">Semua konten sudah memiliki data dasar yang dibutuhkan.</p>';
        return;
      }
      result.innerHTML = `<p class="health-summary">${issues.length} hal perlu diperiksa.</p>
        <ul>${issues.slice(0, 12).map((issue, index) => `<li>
          <span>${escapeHtml(issue.message)}</span>
          <button type="button" class="text-btn" data-health-page="${issue.page}">Buka <span aria-hidden="true">&#8594;</span></button>
        </li>`).join('')}</ul>
        ${issues.length > 12 ? `<small>Menampilkan 12 dari ${issues.length} temuan.</small>` : ''}`;
      result.querySelectorAll('[data-health-page]').forEach(button => {
        button.addEventListener('click', () => showPage(button.dataset.healthPage));
      });
    }
    function previewMenu(id) {
      const current = loadedMenus.find(item => item.id === id);
      if (!current) {
        setErrorStatus('Menu belum tersedia untuk dipratinjau.');
        return;
      }
      const readDraftValue = (fieldId, fallback) => document.getElementById(fieldId)?.value ?? fallback;
      const menu = {
        ...current,
        name: readDraftValue(`menu-name-${id}`, current.name),
        published: document.getElementById(`menu-published-${id}`).value === 'true',
        isDraft: document.getElementById(`menu-draft-${id}`).checked,
        cards: current.cards.map(item => ({
          ...item,
          title: readDraftValue(`title-${item.id}`, item.title),
          url: readDraftValue(`url-${item.id}`, item.url)
        })),
        schedule: current.schedule.map(item => ({
          ...item,
          day: readDraftValue(`day-${item.id}`, item.day),
          topic: readDraftValue(`topic-${item.id}`, item.topic),
          time: readDraftValue(`time-${item.id}`, item.time),
          duration: readDraftValue(`duration-${item.id}`, item.duration)
        })),
        mediaItems: current.mediaItems.map(item => ({
          ...item,
          src: readDraftValue(`src-${item.id}`, item.src),
          caption: readDraftValue(`caption-${item.id}`, item.caption),
          date: readDraftValue(`date-${item.id}`, item.date)
        }))
      };
      const body = document.getElementById('content-preview-body');
      const title = document.getElementById('content-preview-title');
      title.textContent = menu.name;
      let content = `<p class="preview-menu-type">${escapeHtml(menu.cardLayout === 'schedule' ? 'Jadwal belajar' : menu.cardLayout === 'media' ? 'Dokumentasi' : 'Materi dan sumber belajar')}</p>`;
      if (menu.cardLayout === 'schedule') {
        content += `<div class="preview-items">${(menu.schedule || []).map(item =>
          `<article><strong>${escapeHtml(item.day)}</strong><h3>${escapeHtml(item.topic)}</h3><p>${escapeHtml(item.time)} · ${escapeHtml(item.duration)}</p></article>`
        ).join('') || '<p>Belum ada jadwal.</p>'}</div>`;
      } else if (menu.cardLayout === 'media') {
        content += `<div class="preview-items preview-media">${(menu.mediaItems || []).map(item =>
          `<article>${item.src ? `<img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.caption || 'Dokumentasi')}">` : ''}
            <strong>${escapeHtml(item.caption || 'Dokumentasi')}</strong><p>${escapeHtml(item.date)}</p></article>`
        ).join('') || '<p>Belum ada dokumentasi.</p>'}</div>`;
      } else {
        content += `<div class="preview-items">${(menu.cards || []).map(item => {
          let link = '';
          try {
            const url = new URL(item.url);
            if (['http:', 'https:'].includes(url.protocol)) link = ` href="${escapeHtml(url.href)}" target="_blank" rel="noopener"`;
          } catch {}
          return `<article><a${link}>${escapeHtml(item.title)}</a></article>`;
        }).join('') || '<p>Belum ada materi.</p>'}</div>`;
      }
      body.innerHTML = content;
      document.getElementById('content-preview-dialog').showModal();
    }
    function selectExistingMedia(menuId) {
      const select = document.getElementById(`existing-media-${menuId}`);
      const option = select.options[select.selectedIndex];
      if (!option || !option.value) return;
      document.getElementById(`new-src-${menuId}`).value = option.value;
      document.getElementById(`new-caption-${menuId}`).value = option.dataset.caption || '';
      document.getElementById(`new-date-${menuId}`).value = option.dataset.date || '';
    }
    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
      })[char]);
    }
    function renderEntries(menu) {
      if (menu.cardLayout === 'schedule') {
        return menu.schedule.map(item => `
          <div class="entry">
            <h4>Jadwal ${escapeHtml(item.day)}</h4>
            <label>Hari</label><input id="day-${item.id}" value="${escapeHtml(item.day)}">
            <label>Topik</label><input id="topic-${item.id}" value="${escapeHtml(item.topic)}">
            <label>Waktu</label><input id="time-${item.id}" value="${escapeHtml(item.time)}">
            <label>Durasi</label><input id="duration-${item.id}" value="${escapeHtml(item.duration)}">
            <div class="actions">
              <button class="primary" onclick="saveSchedule(${item.id})">Simpan</button>
              <button class="danger" onclick="deleteSchedule(${item.id})">Hapus</button>
              <button onclick="moveEntry('schedule_items', ${menu.id}, ${item.id}, -1)">Naik</button>
              <button onclick="moveEntry('schedule_items', ${menu.id}, ${item.id}, 1)">Turun</button>
            </div>
          </div>
        `).join('');
      }
      if (menu.cardLayout === 'media') {
        return menu.mediaItems.map(item => `
          <div class="entry">
            <h4>${escapeHtml(item.caption || 'Dokumentasi')}</h4>
            <label>URL Foto</label><input id="src-${item.id}" value="${escapeHtml(item.src)}" onchange="previewMedia(${item.id})">
            <img id="preview-${item.id}" class="preview" src="${escapeHtml(item.src)}" alt="Preview dokumentasi">
            <label>Text / Caption</label><input id="caption-${item.id}" value="${escapeHtml(item.caption)}">
            <label>Tanggal / Pertemuan</label><input id="date-${item.id}" value="${escapeHtml(item.date)}">
            <div class="actions">
              <button class="primary" onclick="saveMedia(${item.id})">Simpan</button>
              <button class="danger" onclick="deleteMedia(${item.id})">Hapus</button>
              <button onclick="moveEntry('media_items', ${menu.id}, ${item.id}, -1)">Naik</button>
              <button onclick="moveEntry('media_items', ${menu.id}, ${item.id}, 1)">Turun</button>
            </div>
          </div>
        `).join('');
      }
      return menu.cards.map(item => `
        <div class="entry">
          <h4>Card ${escapeHtml(item.title)}</h4>
          <label>Text Card</label><input id="title-${item.id}" value="${escapeHtml(item.title)}">
          <label>URL</label><input id="url-${item.id}" value="${escapeHtml(item.url)}">
          <div class="actions">
            <button class="primary" onclick="saveItem(${item.id})">Simpan</button>
            <button class="danger" onclick="deleteItem(${item.id})">Hapus</button>
            <button onclick="moveEntry('menu_items', ${menu.id}, ${item.id}, -1)">Naik</button>
            <button onclick="moveEntry('menu_items', ${menu.id}, ${item.id}, 1)">Turun</button>
          </div>
        </div>
      `).join('');
    }
    function setStatus(message) {
      hasUnsavedChanges = false;
      const status = document.getElementById('status');
      status.classList.remove('is-error');
      status.textContent = message;
    }
    function setErrorStatus(message) {
      const status = document.getElementById('status');
      status.classList.add('is-error');
      status.textContent = message;
    }
    async function moveEntry(entity, menuId, itemId, direction) {
      const menu = loadedMenus.find(item => item.id === menuId);
      if (!menu) return;
      const list = entity === 'menu_items' ? menu.cards
        : entity === 'schedule_items' ? menu.schedule
        : menu.mediaItems;
      const index = list.findIndex(item => item.id === itemId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= list.length) return;
      [list[index], list[target]] = [list[target], list[index]];
      await api(`/api/admin/reorder/${entity}`, {
        method: 'PUT',
        body: JSON.stringify({ ids: list.map(item => item.id) })
      });
      setStatus('Urutan berhasil diubah.');
      loadMenus();
    }
    async function searchContent() {
      const query = document.getElementById('admin-search').value.trim();
      const result = await api(`/api/search?q=${encodeURIComponent(query)}`);
      const entries = [
        ...result.menus.map(item => `Menu: ${item.name}`),
        ...result.cards.map(item => `Card: ${item.title}`),
        ...result.schedules.map(item => `Jadwal: ${item.topic}`),
        ...result.media.map(item => `Dokumentasi: ${item.caption}`)
      ];
      document.getElementById('search-results').innerHTML = entries.length
        ? entries.map(item => `<div class="entry">${escapeHtml(item)}</div>`).join('')
        : '<div class="entry">Tidak ada hasil.</div>';
    }
    async function runSearch() {
      try {
        await searchContent();
      } catch (error) {
        setErrorStatus(`Pencarian gagal: ${error.message}`);
      }
    }
    async function loadActivity() {
      try {
        activityLogs = await api('/api/admin/activity');
        renderActivityLogs();
      } catch (error) {
        setErrorStatus(`Log aktivitas gagal dimuat: ${error.message}`);
      }
    }
    function renderActivityLogs() {
      const query = document.getElementById('activity-search').value.trim().toLowerCase();
      const action = document.getElementById('activity-action-filter').value;
      const filtered = activityLogs.filter(log => {
        const searchable = `${log.username || ''} ${log.action} ${log.entity} ${log.entity_id} ${JSON.stringify(log.details || {})}`.toLowerCase();
        return (!action || log.action === action) && (!query || searchable.includes(query));
      });
      document.getElementById('activity-log').innerHTML = filtered.length
        ? filtered.map(log => {
          const date = new Date(log.created_at);
          const displayDate = Number.isNaN(date.getTime()) ? log.created_at : date.toLocaleString('id-ID');
          return `<div class="entry activity-entry">
            <strong>${escapeHtml(log.username || 'Sistem')}</strong>
            <span>${escapeHtml(log.action)} · ${escapeHtml(log.entity)} ${escapeHtml(log.entity_id)}</span>
            <small>${escapeHtml(displayDate)}</small>
          </div>`;
        }).join('')
        : '<div class="empty-state">Tidak ada aktivitas yang cocok dengan filter.</div>';
    }
    async function loadTrash() {
      try {
        const entries = await api('/api/admin/trash');
        document.getElementById('badge-trash').textContent = entries.length;
        document.getElementById('trash-list').innerHTML = entries.length
          ? entries.map(entry => {
            const names = {
              menu: entry.payload.name,
              card: entry.payload.title,
              schedule: entry.payload.topic,
              media: entry.payload.caption || entry.payload.src
            };
            const types = { menu: 'Menu', card: 'Materi', schedule: 'Jadwal', media: 'Dokumentasi' };
            const date = new Date(entry.deleted_at);
            const displayDate = Number.isNaN(date.getTime()) ? entry.deleted_at : date.toLocaleString('id-ID');
            return `<div class="entry trash-entry">
              <span class="publish-state is-draft">${types[entry.entity] || 'Data'}</span>
              <h3>${escapeHtml(names[entry.entity] || 'Tanpa judul')}</h3>
              <small>Dihapus ${escapeHtml(displayDate)}</small>
              <div class="actions">
                <button class="primary" onclick="restoreTrash(${entry.id})">Pulihkan</button>
                <button class="danger" onclick="purgeTrash(${entry.id})">Hapus permanen</button>
              </div>
            </div>`;
          }).join('')
          : '<div class="empty-state">Sampah kosong. Data yang dihapus akan muncul di sini.</div>';
      } catch (error) {
        setErrorStatus(`Sampah gagal dimuat: ${error.message}`);
      }
    }
    async function restoreTrash(id) {
      try {
        await api(`/api/admin/trash/${id}/restore`, { method: 'POST' });
        setStatus('Data berhasil dipulihkan.');
        await loadMenus();
        await loadTrash();
      } catch (error) {
        setErrorStatus(`Data belum dapat dipulihkan: ${error.message}`);
      }
    }
    async function purgeTrash(id) {
      if (!confirm('Hapus permanen? Data ini tidak bisa dipulihkan lagi.')) return;
      try {
        await api(`/api/admin/trash/${id}`, { method: 'DELETE' });
        setStatus('Data dihapus permanen.');
        loadTrash();
      } catch (error) {
        setErrorStatus(`Data gagal dihapus: ${error.message}`);
      }
    }
    async function exportBackup() {
      try {
        const response = await fetch(window.himsiApiUrl('/api/admin/export'), {
          headers: token ? { Authorization: `Bearer ${token}` } : {}
        });
        if (!response.ok) throw new Error('Permintaan unduh ditolak. Silakan masuk ulang dan coba lagi.');
        const blob = await response.blob();
        const link = document.createElement('a');
        const objectUrl = URL.createObjectURL(blob);
        link.href = objectUrl;
        link.download = 'himsi-learning-hub-backup.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
        setStatus('Cadangan data berhasil diunduh.');
      } catch (error) {
        setErrorStatus(`Cadangan gagal diunduh: ${error.message}`);
      }
    }
    async function previewBackupImport() {
      const file = document.getElementById('import-backup').files[0];
      const preview = document.getElementById('backup-import-preview');
      const button = document.getElementById('apply-backup-import');
      pendingBackupData = null;
      button.disabled = true;
      preview.classList.remove('hidden');
      if (!file) {
        preview.textContent = '';
        preview.classList.add('hidden');
        return;
      }
      try {
        const data = JSON.parse(await file.text());
        if (!data || !Array.isArray(data.menus)) throw new Error('File tidak memiliki daftar menu yang valid.');
        for (const key of ['cards', 'schedules', 'media']) {
          if (data[key] !== undefined && !Array.isArray(data[key])) throw new Error(`Daftar ${key} di backup tidak valid.`);
        }
        const layouts = ['rect', 'square', 'schedule', 'media'];
        if (data.menus.some(menu => !menu || typeof menu !== 'object' || !Number.isInteger(Number(menu.number))
          || Number(menu.number) < 1 || !String(menu.name || '').trim() || !layouts.includes(menu.card_layout)
          || !Array.isArray(menu.lines) || !menu.lines.length || menu.lines.some(line => line !== 0 && line !== 1))) {
          throw new Error('Backup berisi menu dengan nomor, nama, jenis, atau pola simbol yang tidak valid.');
        }
        const childLists = [
          ['materi', data.cards || []],
          ['jadwal', data.schedules || []],
          ['dokumentasi', data.media || []]
        ];
        for (const [type, items] of childLists) {
          if (items.some(item => !item || typeof item !== 'object' || Array.isArray(item))) {
            throw new Error(`Backup berisi data ${type} dengan format tidak valid.`);
          }
          if (type === 'materi' && items.some(item => !String(item.title || '').trim() || (item.url && !/^https?:\/\//i.test(item.url)))) {
            throw new Error('Backup berisi materi tanpa judul atau dengan tautan tidak valid.');
          }
          if (type === 'jadwal' && items.some(item => !item.day || !item.topic || !item.time)) {
            throw new Error('Backup berisi jadwal yang belum lengkap.');
          }
          if (type === 'dokumentasi' && items.some(item => !item.src)) {
            throw new Error('Backup berisi dokumentasi tanpa tautan foto.');
          }
        }
        const counts = {
          menus: data.menus.length,
          cards: Array.isArray(data.cards) ? data.cards.length : 0,
          schedules: Array.isArray(data.schedules) ? data.schedules.length : 0,
          media: Array.isArray(data.media) ? data.media.length : 0
        };
        pendingBackupData = data;
        preview.innerHTML = `<strong>Backup siap diperiksa</strong>
          <p>${counts.menus} menu · ${counts.cards} materi · ${counts.schedules} jadwal · ${counts.media} dokumentasi.</p>
          <small>Mode gabung: data dengan nomor/judul yang sama diperbarui; data lain tetap dipertahankan.</small>`;
        button.disabled = false;
      } catch (error) {
        preview.innerHTML = `<p class="import-error">${escapeHtml(error.message)}</p>`;
      }
    }
    async function applyBackupImport() {
      if (!pendingBackupData) return;
      try {
        const result = await api('/api/admin/import', {
          method: 'POST',
          body: JSON.stringify(pendingBackupData)
        });
        const totals = Object.entries(result.counts || {}).map(([type, count]) =>
          `${type}: ${count.added} baru, ${count.updated} diperbarui`
        ).join(' · ');
        setStatus(`Backup berhasil digabungkan. ${totals}`);
        pendingBackupData = null;
        document.getElementById('import-backup').value = '';
        document.getElementById('backup-import-preview').classList.add('hidden');
        document.getElementById('apply-backup-import').disabled = true;
        await loadMenus();
      } catch (error) {
        setErrorStatus(`Backup gagal diimpor: ${error.message}`);
      }
    }
    function parseCsv(text) {
      const rows = [];
      let row = [];
      let field = '';
      let quoted = false;
      const content = text.replace(/^\uFEFF/, '');
      for (let index = 0; index < content.length; index++) {
        const character = content[index];
        if (quoted) {
          if (character === '"' && content[index + 1] === '"') {
            field += '"';
            index++;
          } else if (character === '"') {
            quoted = false;
          } else {
            field += character;
          }
        } else if (character === '"' && field.length === 0) {
          quoted = true;
        } else if (character === ',') {
          row.push(field.trim());
          field = '';
        } else if (character === '\n' || character === '\r') {
          row.push(field.trim());
          field = '';
          if (row.some(value => value !== '')) rows.push(row);
          row = [];
          if (character === '\r' && content[index + 1] === '\n') index++;
        } else {
          field += character;
        }
      }
      if (quoted) throw new Error('File CSV memiliki tanda kutip yang belum ditutup.');
      row.push(field.trim());
      if (row.some(value => value !== '')) rows.push(row);
      return rows;
    }
    function downloadCsvTemplate() {
      const header = ['menu_number', 'type', 'title', 'url', 'day', 'topic', 'time', 'duration', 'src', 'caption', 'date'];
      const csv = `\uFEFF${header.map(value => `"${value}"`).join(',')}`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'template-konten-himsi.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
    async function previewBulkImport() {
      const file = document.getElementById('bulk-import-file').files[0];
      const preview = document.getElementById('bulk-import-preview');
      const button = document.getElementById('apply-bulk-import');
      pendingBulkRows = [];
      button.disabled = true;
      preview.classList.remove('hidden');
      if (!file) {
        preview.textContent = '';
        preview.classList.add('hidden');
        return;
      }
      try {
        const rows = parseCsv(await file.text());
        const header = rows.shift().map(value => value.trim().toLowerCase());
        const required = ['menu_number', 'type', 'title', 'url', 'day', 'topic', 'time', 'duration', 'src', 'caption', 'date'];
        const missing = required.filter(column => !header.includes(column));
        if (missing.length) throw new Error(`Kolom template belum lengkap: ${missing.join(', ')}.`);
        const errors = [];
        for (const [index, values] of rows.entries()) {
          const record = Object.fromEntries(header.map((column, columnIndex) => [column, values[columnIndex] || '']));
          record.menuNumber = Number(record.menu_number);
          record.type = record.type.toLowerCase();
          const menu = loadedMenus.find(item => item.number === record.menuNumber);
          if (!Number.isInteger(record.menuNumber) || !menu) {
            errors.push(`Baris ${index + 2}: nomor menu tidak ditemukan.`);
            continue;
          }
          const compatible = record.type === 'materi' ? ['rect', 'square'].includes(menu.cardLayout)
            : record.type === 'jadwal' ? menu.cardLayout === 'schedule'
            : record.type === 'dokumentasi' && menu.cardLayout === 'media';
          if (!compatible) {
            errors.push(`Baris ${index + 2}: jenis data tidak sesuai dengan menu "${escapeHtml(menu.name)}".`);
            continue;
          }
          if (record.type === 'materi' && (!record.title.trim() || (record.url && !/^https?:\/\//i.test(record.url)))) {
            errors.push(`Baris ${index + 2}: nama materi wajib diisi dan tautan harus diawali http:// atau https://.`);
            continue;
          }
          if (record.type === 'jadwal' && (!record.day || !record.topic || !record.time)) {
            errors.push(`Baris ${index + 2}: hari, topik, dan waktu wajib diisi.`);
            continue;
          }
          if (record.type === 'dokumentasi' && !record.src) {
            errors.push(`Baris ${index + 2}: tautan foto wajib diisi.`);
            continue;
          }
          if (!['materi', 'jadwal', 'dokumentasi'].includes(record.type)) {
            errors.push(`Baris ${index + 2}: jenis harus materi, jadwal, atau dokumentasi.`);
            continue;
          }
          pendingBulkRows.push(record);
        }
        if (errors.length) {
          pendingBulkRows = [];
          preview.innerHTML = `<strong>Perbaiki ${errors.length} baris sebelum impor</strong>
            <ul>${errors.slice(0, 10).map(error => `<li>${error}</li>`).join('')}</ul>
            ${errors.length > 10 ? `<small>Dan ${errors.length - 10} kesalahan lainnya.</small>` : ''}`;
          return;
        }
        if (!pendingBulkRows.length) throw new Error('File belum memiliki baris data.');
        preview.innerHTML = `<strong>${pendingBulkRows.length} baris siap diimpor</strong>
          <p>Data dengan judul atau kunci yang sama akan diperbarui, bukan digandakan. Data lain tetap dipertahankan.</p>`;
        button.disabled = false;
      } catch (error) {
        preview.innerHTML = `<p class="import-error">${escapeHtml(error.message)}</p>`;
      }
    }
    async function applyBulkImport() {
      if (!pendingBulkRows.length) return;
      try {
        const result = await api('/api/admin/bulk-import', {
          method: 'POST',
          body: JSON.stringify({ rows: pendingBulkRows })
        });
        const totals = Object.entries(result.counts).map(([type, count]) =>
          `${type}: ${count.added} baru, ${count.updated} diperbarui`
        ).join(' · ');
        setStatus(`Impor selesai. ${totals}`);
        pendingBulkRows = [];
        document.getElementById('bulk-import-file').value = '';
        document.getElementById('bulk-import-preview').classList.add('hidden');
        document.getElementById('apply-bulk-import').disabled = true;
        await loadMenus();
      } catch (error) {
        setErrorStatus(`Impor gagal: ${error.message}`);
      }
    }
    async function saveMenu(id) {
      try {
        const lines = document.getElementById(`menu-lines-${id}`).value.split(',').map(value => Number(value.trim()));
        if (lines.some(value => value !== 0 && value !== 1)) throw new Error('Garis harus berisi angka 0 atau 1');
        await api(`/api/admin/menus/${id}`, {
          method: 'PUT',
          body: JSON.stringify({
            name: document.getElementById(`menu-name-${id}`).value,
            number: Number(document.getElementById(`menu-number-${id}`).value),
            icon: document.getElementById(`menu-icon-${id}`).value,
            lines,
            published: document.getElementById(`menu-published-${id}`).value === 'true',
            isDraft: document.getElementById(`menu-draft-${id}`).checked
          })
        });
        setStatus('Menu berhasil diperbarui.');
        loadMenus();
      } catch (error) { alert(error.message); }
    }
    async function deleteMenu(id) {
      if (!confirm('Pindahkan menu dan seluruh isinya ke Sampah? Data masih bisa dipulihkan.')) return;
      try {
        await api(`/api/admin/menus/${id}`, { method: 'DELETE' });
        setStatus('Menu dipindahkan ke Sampah dan masih bisa dipulihkan.');
        await loadMenus();
        await loadTrash();
      } catch (error) { setErrorStatus(`Menu gagal dipindahkan: ${error.message}`); }
    }
    function renderCreateEntry(menu) {
      if (menu.cardLayout === 'schedule') {
        return `<div class="entry">
          <h4>Tambah Jadwal</h4>
          <label for="new-day-${menu.id}">Hari</label>
          <input id="new-day-${menu.id}" placeholder="Contoh: Senin">
          <label for="new-topic-${menu.id}">Topik</label>
          <input id="new-topic-${menu.id}" placeholder="Materi yang dibahas">
          <label for="new-time-${menu.id}">Waktu</label>
          <input id="new-time-${menu.id}" placeholder="Contoh: 13.00–15.00">
          <label for="new-duration-${menu.id}">Durasi (opsional)</label>
          <input id="new-duration-${menu.id}" placeholder="Contoh: 2 jam">
          <button class="primary" onclick="createSchedule(${menu.id})">Tambah jadwal</button>
        </div>`;
      }
      if (menu.cardLayout === 'media') {
        const existingMedia = loadedMenus.flatMap(owner => (owner.mediaItems || []).map(item => ({
          ...item,
          menuName: owner.name
        })));
        const uniqueMedia = [...new Map(existingMedia.map(item => [item.src, item])).values()];
        return `<div class="entry">
          <h4>Tambah Dokumentasi</h4>
          <label for="existing-media-${menu.id}">Gunakan foto yang sudah diunggah</label>
          <select id="existing-media-${menu.id}" onchange="selectExistingMedia(${menu.id})">
            <option value="">Pilih foto (opsional)</option>
            ${uniqueMedia.map(item => `<option value="${escapeHtml(item.src)}" data-caption="${escapeHtml(item.caption)}" data-date="${escapeHtml(item.date)}">${escapeHtml(item.caption || 'Foto tanpa keterangan')} · ${escapeHtml(item.menuName)}</option>`).join('')}
          </select>
          <label for="new-src-${menu.id}">Tautan foto</label>
          <input id="new-src-${menu.id}" placeholder="Tempel URL foto di sini">
          <small class="field-hint">Atau unggah file gambar di bawah.</small>
          <label for="new-file-${menu.id}">Unggah foto</label>
          <input type="file" id="new-file-${menu.id}" accept="image/jpeg,image/png,image/webp" onchange="uploadMedia(${menu.id})">
          <label for="new-caption-${menu.id}">Keterangan foto</label>
          <input id="new-caption-${menu.id}" placeholder="Ceritakan kegiatan pada foto">
          <label for="new-date-${menu.id}">Tanggal atau nama pertemuan</label>
          <input id="new-date-${menu.id}" placeholder="Contoh: Pertemuan 1">
          <button class="primary" onclick="createMedia(${menu.id})">Tambah dokumentasi</button>
        </div>`;
      }
      return `<div class="entry">
        <h4>Tambah Materi atau Sumber</h4>
        <label for="new-title-${menu.id}">Nama materi</label>
        <input id="new-title-${menu.id}" placeholder="Contoh: Belajar JavaScript">
        <label for="new-url-${menu.id}">Tautan (opsional)</label>
        <input id="new-url-${menu.id}" type="url" placeholder="https://...">
        <small class="field-hint">Jika diisi, tautan harus diawali https:// atau http://.</small>
        <button class="primary" onclick="createItem(${menu.id})">Tambah materi</button>
      </div>`;
    }
    async function createItem(menuId) {
      const titleInput = document.getElementById(`new-title-${menuId}`);
      const urlInput = document.getElementById(`new-url-${menuId}`);
      const title = titleInput.value.trim();
      const url = urlInput.value.trim();
      if (!title) {
        titleInput.focus();
        setErrorStatus('Isi nama materi terlebih dahulu.');
        return;
      }
      if (url && !/^https?:\/\//i.test(url)) {
        urlInput.focus();
        setErrorStatus('Tautan harus diawali http:// atau https://.');
        return;
      }
      try {
        await api(`/api/admin/menus/${menuId}/items`, { method: 'POST', body: JSON.stringify({ title, url }) });
        setStatus('Materi berhasil ditambahkan.');
        loadMenus();
      } catch (error) { setErrorStatus(`Materi gagal ditambahkan: ${error.message}`); }
    }
    async function createSchedule(menuId) {
      const dayInput = document.getElementById(`new-day-${menuId}`);
      const topicInput = document.getElementById(`new-topic-${menuId}`);
      const timeInput = document.getElementById(`new-time-${menuId}`);
      const day = dayInput.value.trim();
      const topic = topicInput.value.trim();
      const time = timeInput.value.trim();
      if (!day || !topic || !time) {
        const firstMissing = !day ? dayInput : !topic ? topicInput : timeInput;
        firstMissing.focus();
        setErrorStatus('Isi hari, topik, dan waktu untuk menambahkan jadwal.');
        return;
      }
      try {
        await api(`/api/admin/menus/${menuId}/schedules`, { method: 'POST', body: JSON.stringify({
          day,
          topic,
          time,
          duration: document.getElementById(`new-duration-${menuId}`).value.trim()
        }) });
        setStatus('Jadwal berhasil ditambahkan.');
        loadMenus();
      } catch (error) { setErrorStatus(`Jadwal gagal ditambahkan: ${error.message}`); }
    }
    async function createMedia(menuId) {
      const srcInput = document.getElementById(`new-src-${menuId}`);
      const src = srcInput.value.trim();
      if (!src) {
        srcInput.focus();
        setErrorStatus('Tambahkan tautan foto atau unggah file terlebih dahulu.');
        return;
      }
      try {
        await api(`/api/admin/menus/${menuId}/media`, { method: 'POST', body: JSON.stringify({
          src,
          caption: document.getElementById(`new-caption-${menuId}`).value.trim(),
          date: document.getElementById(`new-date-${menuId}`).value.trim()
        }) });
        setStatus('Dokumentasi berhasil ditambahkan.');
        loadMenus();
      } catch (error) { setErrorStatus(`Dokumentasi gagal ditambahkan: ${error.message}`); }
    }
    async function uploadMedia(menuId) {
      try {
        const fileInput = document.getElementById(`new-file-${menuId}`);
        const originalFile = fileInput.files[0];
        if (!originalFile) return;
        if (originalFile.size > 20 * 1024 * 1024) {
          throw new Error('Ukuran foto maksimal 20 MB sebelum dikompres.');
        }
        let photo = originalFile;
        if (typeof createImageBitmap === 'function') {
          const bitmap = await createImageBitmap(originalFile);
          try {
            if (bitmap.width > 1600 || bitmap.height > 1600 || originalFile.size > 1024 * 1024) {
              const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round(bitmap.width * scale));
              canvas.height = Math.max(1, Math.round(bitmap.height * scale));
              const context = canvas.getContext('2d');
              if (!context) throw new Error('Foto tidak dapat diproses di browser ini.');
              context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
              photo = await new Promise((resolve, reject) => {
                canvas.toBlob(blob => {
                  if (!blob) {
                    reject(new Error('Kompresi foto gagal.'));
                    return;
                  }
                  resolve(new File([blob], `${originalFile.name.replace(/\.[^.]+$/, '')}.webp`, { type: 'image/webp' }));
                }, 'image/webp', 0.82);
              });
            }
          } finally {
            bitmap.close();
          }
        }
        if (photo.size > 5 * 1024 * 1024) throw new Error('Foto masih lebih dari 5 MB setelah dikompres.');
        const form = new FormData();
        form.append('photo', photo);
        const headers = token ? { Authorization: `Bearer ${token}` } : {};
        const response = await fetch(window.himsiApiUrl('/api/admin/media/upload'), { method: 'POST', headers, body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Upload gagal');
        document.getElementById(`new-src-${menuId}`).value = data.src;
        setStatus(`Foto berhasil diunggah (${(originalFile.size / 1024 / 1024).toFixed(1)} MB → ${(photo.size / 1024 / 1024).toFixed(1)} MB). Sekarang pilih "Tambah dokumentasi".`);
      } catch (error) { setErrorStatus(`Foto gagal diunggah: ${error.message}`); }
    }
    async function saveItem(id) {
      try {
        await api(`/api/admin/items/${id}`, { method: 'PUT', body: JSON.stringify({
          title: document.getElementById(`title-${id}`).value,
          url: document.getElementById(`url-${id}`).value
        }) });
        setStatus('Card berhasil disimpan.');
        loadMenus();
      } catch (error) { alert(error.message); }
    }
    async function saveSchedule(id) {
      try {
        await api(`/api/admin/schedules/${id}`, { method: 'PUT', body: JSON.stringify({
          day: document.getElementById(`day-${id}`).value,
          topic: document.getElementById(`topic-${id}`).value,
          time: document.getElementById(`time-${id}`).value,
          duration: document.getElementById(`duration-${id}`).value
        }) });
        setStatus('Jadwal berhasil disimpan.');
        loadMenus();
      } catch (error) { alert(error.message); }
    }
    function previewMedia(id) {
      const src = document.getElementById(`src-${id}`).value;
      document.getElementById(`preview-${id}`).src = src;
    }
    async function saveMedia(id) {
      try {
        await api(`/api/admin/media/${id}`, { method: 'PUT', body: JSON.stringify({
          src: document.getElementById(`src-${id}`).value,
          caption: document.getElementById(`caption-${id}`).value,
          date: document.getElementById(`date-${id}`).value
        }) });
        setStatus('Dokumentasi berhasil disimpan.');
        loadMenus();
      } catch (error) { alert(error.message); }
    }
    async function deleteItem(id) {
      if (!confirm('Pindahkan materi ini ke Sampah? Data masih bisa dipulihkan.')) return;
      try {
        await api(`/api/admin/items/${id}`, { method: 'DELETE' });
        setStatus('Materi dipindahkan ke Sampah.');
        await loadMenus();
        await loadTrash();
      } catch (error) { setErrorStatus(`Materi gagal dipindahkan: ${error.message}`); }
    }
    async function deleteSchedule(id) {
      if (!confirm('Pindahkan jadwal ini ke Sampah? Data masih bisa dipulihkan.')) return;
      try {
        await api(`/api/admin/schedules/${id}`, { method: 'DELETE' });
        setStatus('Jadwal dipindahkan ke Sampah.');
        await loadMenus();
        await loadTrash();
      } catch (error) { setErrorStatus(`Jadwal gagal dipindahkan: ${error.message}`); }
    }
    async function deleteMedia(id) {
      if (!confirm('Pindahkan dokumentasi ini ke Sampah? Data masih bisa dipulihkan.')) return;
      try {
        await api(`/api/admin/media/${id}`, { method: 'DELETE' });
        setStatus('Dokumentasi dipindahkan ke Sampah.');
        await loadMenus();
        await loadTrash();
      } catch (error) { setErrorStatus(`Dokumentasi gagal dipindahkan: ${error.message}`); }
    }

    if (token) showAdmin();