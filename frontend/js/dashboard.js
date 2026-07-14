/**
 * CloudCampus Storage — Dashboard JS
 */

let uploadChartInstance = null;

document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;

  await loadDashboardStats();
});

async function loadDashboardStats() {
  try {
    const res  = await fetch('/api/dashboard/stats');
    const data = await res.json();

    if (!data.success) throw new Error(data.message);

    const { totalFiles, totalSize, totalUsers, todayUploads, totalFolders, uploadTrend, recentFiles } = data.data;

    // ── Render Stats Cards ────────────────────────────────
    document.getElementById('stats-grid').innerHTML = `
      <div class="stat-card">
        <div class="stat-icon indigo"><i class="bi bi-file-earmark-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Total File</div>
          <div class="stat-value" id="stat-files">${totalFiles.toLocaleString('id-ID')}</div>
          <div class="stat-sub">File tersimpan</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon purple"><i class="bi bi-hdd-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Storage Terpakai</div>
          <div class="stat-value">${formatSize(totalSize)}</div>
          <div class="stat-sub">Total data</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon emerald"><i class="bi bi-people-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Total Pengguna</div>
          <div class="stat-value">${totalUsers.toLocaleString('id-ID')}</div>
          <div class="stat-sub">User terdaftar</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon amber"><i class="bi bi-cloud-upload-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Upload Hari Ini</div>
          <div class="stat-value">${todayUploads.toLocaleString('id-ID')}</div>
          <div class="stat-sub">File diupload</div>
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-icon cyan"><i class="bi bi-folder-fill"></i></div>
        <div class="stat-info">
          <div class="stat-label">Total Folder</div>
          <div class="stat-value">${totalFolders.toLocaleString('id-ID')}</div>
          <div class="stat-sub">Folder dibuat</div>
        </div>
      </div>
    `;

    // ── Upload Trend Chart ────────────────────────────────
    renderUploadChart(uploadTrend);

    // ── Recent Files ──────────────────────────────────────
    renderRecentFiles(recentFiles);

  } catch (err) {
    console.error('Dashboard error:', err);
    showToast('Gagal memuat data dashboard.', 'error');
  }
}

function renderUploadChart(trend) {
  // Build 7-day label array
  const labels = [];
  const counts = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    labels.push(d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }));
    const found = trend.find(t => t.date && t.date.toString().slice(0, 10) === key);
    counts.push(found ? parseInt(found.count) : 0);
  }

  if (uploadChartInstance) uploadChartInstance.destroy();

  const ctx = document.getElementById('upload-chart').getContext('2d');
  uploadChartInstance = new Chart(ctx, {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Upload',
        data: counts,
        backgroundColor: 'rgba(99,102,241,.5)',
        borderColor: 'rgba(99,102,241,1)',
        borderWidth: 2,
        borderRadius: 6,
        hoverBackgroundColor: 'rgba(139,92,246,.7)',
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#1e293b',
          titleColor: '#f1f5f9',
          bodyColor: '#94a3b8',
          borderColor: 'rgba(99,102,241,.3)',
          borderWidth: 1,
          callbacks: { label: ctx => ` ${ctx.raw} file diupload` }
        }
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,.05)' },
          ticks: { color: '#64748b', font: { family: 'Inter', size: 11 } }
        },
        y: {
          grid: { color: 'rgba(255,255,255,.05)' },
          ticks: { color: '#64748b', font: { family: 'Inter', size: 11 }, stepSize: 1 },
          beginAtZero: true
        }
      }
    }
  });
}

function renderRecentFiles(files) {
  const el = document.getElementById('recent-files');

  if (!files || files.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <i class="bi bi-inbox"></i>
        <h3>Belum ada file</h3>
        <p>Upload file pertama Anda di File Manager</p>
      </div>`;
    return;
  }

  // Gunakan grid card horizontal layaknya playlist Spotify
  el.innerHTML = `
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 1rem; width: 100%;">
      ${files.map(f => {
        const { icon, color } = getFileIcon(f.mime_type, f.original_name);
        return `
          <div class="file-card" style="padding: 0.75rem; text-align: center; background: rgba(255,255,255,0.03); border-radius: 6px; position: relative;">
            <div class="file-card-icon" style="height: 90px; font-size: 2.2rem; margin-bottom: 0.5rem; background: #242424; border-radius: 4px; display: flex; align-items: center; justify-content: center;">
              <i class="bi ${icon}" style="color:${color}"></i>
            </div>
            <div style="font-size: 0.8rem; font-weight: 700; color: #fff; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;" title="${f.original_name}">
              ${f.original_name}
            </div>
            <div style="font-size: 0.7rem; color: var(--text-muted); margin-top: 0.15rem;">
              ${formatSize(f.size)}
            </div>
            <div class="file-card-actions" style="position: absolute; bottom: 2.2rem; right: 1rem; display: flex; gap: 0.25rem;">
              <button class="action-btn action-btn-download" style="width: 30px; height: 30px; font-size: 0.8rem; background: var(--spotify-green); color: #000;" title="Download" onclick="downloadFile(${f.id})">
                <i class="bi bi-download"></i>
              </button>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;
}

function downloadFile(id) {
  window.location.assign(`/api/files/download/${id}`);
}
