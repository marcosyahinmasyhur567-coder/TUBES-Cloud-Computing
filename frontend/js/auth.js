/**
 * CloudCampus Storage — Shared Auth & UI Utilities
 * Di-include di semua halaman kecuali login
 */

/* ── Toast Notification ─────────────────────────────────── */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const iconMap = { success: 'bi-check-circle-fill', error: 'bi-exclamation-triangle-fill', info: 'bi-info-circle-fill' };
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <i class="bi ${iconMap[type] || iconMap.info} toast-icon"></i>
    <span class="toast-msg">${message}</span>
    <button class="toast-close" onclick="this.parentElement.remove()"><i class="bi bi-x"></i></button>
  `;
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 4000);
}

/* ── Auth Check ─────────────────────────────────────────── */
async function checkAuth() {
  try {
    const res = await fetch('/api/auth/me');
    if (!res.ok) {
      window.location.href = '/index.html';
      return null;
    }
    const data = await res.json();
    // Update sidebar username
    const el = document.getElementById('sidebar-username');
    if (el) el.textContent = data.user.username;
    return data.user;
  } catch {
    window.location.href = '/index.html';
    return null;
  }
}

/* ── Logout ─────────────────────────────────────────────── */
async function logout() {
  try {
    await fetch('/api/auth/logout', { method: 'POST' });
  } finally {
    window.location.href = '/index.html';
  }
}

/* ── Sidebar Mobile Toggle ──────────────────────────────── */
function initSidebar() {
  const sidebar  = document.getElementById('sidebar');
  const overlay  = document.getElementById('sidebar-overlay');
  const btnOpen  = document.getElementById('btn-hamburger');
  const btnClose = document.getElementById('sidebar-close');

  function openSidebar()  { sidebar.classList.add('open');  overlay.classList.add('open'); }
  function closeSidebar() { sidebar.classList.remove('open'); overlay.classList.remove('open'); }

  if (btnOpen)  btnOpen.addEventListener('click', openSidebar);
  if (btnClose) btnClose.addEventListener('click', closeSidebar);
  if (overlay)  overlay.addEventListener('click', closeSidebar);
}

/* ── Modal helpers ──────────────────────────────────────── */
function openModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.remove('d-none');
}
function closeModal(id) {
  const el = document.getElementById(id);
  if (el) el.classList.add('d-none');
}

/* ── Format file size ───────────────────────────────────── */
function formatSize(bytes) {
  if (!bytes || bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}

/* ── Format date ────────────────────────────────────────── */
function formatDate(dateStr) {
  const d = new Date(dateStr);
  return d.toLocaleString('id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
}

/* ── File icon & color by mime type ────────────────────── */
function getFileIcon(mimeType, filename) {
  const ext = (filename || '').split('.').pop().toLowerCase();
  if (!mimeType) mimeType = '';

  if (mimeType.startsWith('image/'))
    return { icon: 'bi-file-earmark-image-fill', color: 'var(--emerald)' };
  if (mimeType === 'application/pdf' || ext === 'pdf')
    return { icon: 'bi-file-earmark-pdf-fill', color: 'var(--rose)' };
  if (mimeType.startsWith('video/'))
    return { icon: 'bi-file-earmark-play-fill', color: 'var(--purple)' };
  if (mimeType.startsWith('audio/'))
    return { icon: 'bi-file-earmark-music-fill', color: 'var(--indigo)' };
  if (['zip','rar','7z','tar','gz'].includes(ext))
    return { icon: 'bi-file-earmark-zip-fill', color: 'var(--amber)' };
  if (['doc','docx'].includes(ext) || mimeType.includes('word'))
    return { icon: 'bi-file-earmark-word-fill', color: 'var(--blue)' };
  if (['xls','xlsx'].includes(ext) || mimeType.includes('excel') || mimeType.includes('spreadsheet'))
    return { icon: 'bi-file-earmark-excel-fill', color: 'var(--emerald)' };
  if (['ppt','pptx'].includes(ext) || mimeType.includes('presentation'))
    return { icon: 'bi-file-earmark-ppt-fill', color: 'var(--amber)' };
  if (['txt','md','log'].includes(ext) || mimeType.startsWith('text/'))
    return { icon: 'bi-file-earmark-text-fill', color: 'var(--cyan)' };
  if (['js','ts','jsx','tsx','html','css','py','java','php','go','rs','cpp','c'].includes(ext))
    return { icon: 'bi-file-earmark-code-fill', color: 'var(--purple)' };

  return { icon: 'bi-file-earmark-fill', color: 'var(--text-muted)' };
}

/* ── Init on DOMContentLoaded ───────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  initSidebar();

  // Logout button
  const btnLogout = document.getElementById('btn-logout');
  if (btnLogout) btnLogout.addEventListener('click', logout);

  // Close modal on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.add('d-none');
    });
  });
});
