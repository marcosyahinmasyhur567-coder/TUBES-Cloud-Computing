/**
 * CloudCampus Storage — Activity Log JS
 */

let currentFilter  = 'all';
let currentPage    = 0;
const PAGE_SIZE    = 20;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;

  await loadActivityStats();
  await loadActivity();
});

/* ── Filter ──────────────────────────────────────────────── */
function setFilter(action) {
  currentFilter = action;
  currentPage   = 0;

  // Update button styles
  ['all','upload','download','delete','rename'].forEach(f => {
    const btn = document.getElementById(`filter-${f}`);
    if (btn) btn.classList.toggle('active', f === action);
  });

  loadActivity();
}

/* ── Load Stats ──────────────────────────────────────────── */
async function loadActivityStats() {
  try {
    const res  = await fetch('/api/dashboard/stats');
    const data = await res.json();
    if (!data.success) return;

    document.getElementById('activity-stats').innerHTML = `
      <div class="stat-card">
        <div class="stat-icon emerald"><i class="bi bi-cloud-upload-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Total Upload</div>
          <div class="stat-value">${(data.data.todayUploads || 0).toLocaleString('id-ID')}</div>
          <div class="stat-sub">Hari ini</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon indigo"><i class="bi bi-file-earmark-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Total File</div>
          <div class="stat-value">${(data.data.totalFiles || 0).toLocaleString('id-ID')}</div>
          <div class="stat-sub">Tersimpan</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon purple"><i class="bi bi-hdd-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Storage</div>
          <div class="stat-value">${formatSize(data.data.totalSize || 0)}</div>
          <div class="stat-sub">Terpakai</div>
        </div>
      </div>
    `;
  } catch { /* silent */ }
}

/* ── Load Activity Table ─────────────────────────────────── */
async function loadActivity() {
  const tbody = document.getElementById('activity-tbody');
  tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:2rem;color:var(--text-muted)">
    <span class="spinner" style="display:inline-block;margin:0 auto"></span> Memuat...
  </td></tr>`;

  const params = new URLSearchParams({
    limit:  PAGE_SIZE,
    offset: currentPage * PAGE_SIZE
  });
  if (currentFilter !== 'all') params.append('action', currentFilter);

  try {
    const res  = await fetch(`/api/activity?${params}`);
    const data = await res.json();

    if (!data.success) throw new Error(data.message);

    if (data.data.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4">
        <div class="empty-state">
          <i class="bi bi-clock-history"></i>
          <h3>Belum ada aktivitas</h3>
          <p>Aktivitas upload, download, dan delete akan muncul di sini</p>
        </div>
      </td></tr>`;
    } else {
      tbody.innerHTML = data.data.map((log, idx) => `
        <tr>
          <td style="color:var(--text-muted);font-size:.8rem;">${currentPage * PAGE_SIZE + idx + 1}</td>
          <td>${renderActionBadge(log.action)}</td>
          <td style="max-width:360px">
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;display:block" title="${escActivity(log.file_name || '')}">
              ${escActivity(log.file_name || '—')}
            </span>
          </td>
          <td style="color:var(--text-muted);font-size:.8125rem;white-space:nowrap">
            <i class="bi bi-clock me-1"></i>${formatDate(log.created_at)}
          </td>
        </tr>
      `).join('');
    }

    // Pagination
    renderPagination(data.total);

  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="4" style="text-align:center;padding:2rem;color:var(--rose)">
      <i class="bi bi-exclamation-triangle me-2"></i>Gagal memuat data
    </td></tr>`;
  }
}

/* ── Action Badge ────────────────────────────────────────── */
function renderActionBadge(action) {
  const map = {
    upload:        ['badge-upload',   'bi-cloud-upload-fill', 'Upload'],
    download:      ['badge-download', 'bi-cloud-download-fill','Download'],
    delete:        ['badge-delete',   'bi-trash3-fill',       'Delete'],
    rename:        ['badge-rename',   'bi-pencil-fill',       'Rename'],
    create_folder: ['badge-folder-c', 'bi-folder-plus-fill',  'Buat Folder'],
    delete_folder: ['badge-folder-d', 'bi-folder-x-fill',    'Hapus Folder'],
  };
  const [cls, icon, label] = map[action] || ['', 'bi-question-circle', action];
  return `<span class="badge ${cls}"><i class="bi ${icon}"></i>${label}</span>`;
}

/* ── Pagination ──────────────────────────────────────────── */
function renderPagination(total) {
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const wrap = document.getElementById('pagination-wrap');

  if (totalPages <= 1) { wrap.innerHTML = ''; return; }

  let html = `
    <button class="page-btn" ${currentPage === 0 ? 'disabled' : ''} onclick="goPage(${currentPage - 1})">
      <i class="bi bi-chevron-left"></i>
    </button>`;

  for (let i = 0; i < totalPages; i++) {
    if (Math.abs(i - currentPage) > 2 && i !== 0 && i !== totalPages - 1) {
      if (i === currentPage - 3 || i === currentPage + 3) html += `<span style="color:var(--text-muted);padding:0 .25rem">…</span>`;
      continue;
    }
    html += `<button class="page-btn ${i === currentPage ? 'active' : ''}" onclick="goPage(${i})">${i + 1}</button>`;
  }

  html += `
    <button class="page-btn" ${currentPage >= totalPages - 1 ? 'disabled' : ''} onclick="goPage(${currentPage + 1})">
      <i class="bi bi-chevron-right"></i>
    </button>`;

  wrap.innerHTML = html;
}

function goPage(page) {
  currentPage = page;
  loadActivity();
}

/* ── Escape HTML ─────────────────────────────────────────── */
function escActivity(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
