/**
 * CloudCampus Storage — File Manager JS
 */

let currentFolderId = null; // null = root
let viewMode        = 'grid';
let searchTerm      = '';
let currentPreviewFileId = null;

/* ── Init ─────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', async () => {
  const user = await checkAuth();
  if (!user) return;

  initFileManager();
  loadContents();
});

function initFileManager() {
  // ── Drop Zone ────────────────────────────────────────────
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');

  dropZone.addEventListener('click', (e) => {
    if (!e.target.closest('#upload-progress-wrap')) fileInput.click();
  });
  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault(); dropZone.classList.add('dragover');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault(); dropZone.classList.remove('dragover');
    const files = Array.from(e.dataTransfer.files);
    if (files.length) uploadFiles(files);
  });
  fileInput.addEventListener('change', () => {
    const files = Array.from(fileInput.files);
    if (files.length) uploadFiles(files);
    fileInput.value = '';
  });

  // ── Search ───────────────────────────────────────────────
  let searchTimer;
  document.getElementById('search-input').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTerm = e.target.value;
    searchTimer = setTimeout(() => loadContents(), 400);
  });

  // ── View Toggle ──────────────────────────────────────────
  document.getElementById('btn-grid-view').addEventListener('click', () => setViewMode('grid'));
  document.getElementById('btn-list-view').addEventListener('click', () => setViewMode('list'));

  // ── New Folder ───────────────────────────────────────────
  document.getElementById('btn-new-folder').addEventListener('click', () => {
    document.getElementById('folder-name-input').value = '';
    openModal('modal-folder');
    setTimeout(() => document.getElementById('folder-name-input').focus(), 100);
  });

  document.getElementById('btn-create-folder').addEventListener('click', handleCreateFolder);
  document.getElementById('folder-name-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleCreateFolder();
  });

  // ── Rename Confirm ───────────────────────────────────────
  document.getElementById('btn-confirm-rename').addEventListener('click', handleRename);
  document.getElementById('rename-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') handleRename();
  });

  // ── Delete Confirm ───────────────────────────────────────
  document.getElementById('btn-confirm-delete').addEventListener('click', handleDeleteFile);
  document.getElementById('btn-confirm-delete-folder').addEventListener('click', handleDeleteFolder);

  // ── Download from Preview ─────────────────────────────────
  document.getElementById('btn-download-preview').addEventListener('click', () => {
    if (currentPreviewFileId) downloadFile(currentPreviewFileId);
  });
}

/* ── Load Contents (folders + files) ────────────────────── */
async function loadContents() {
  await Promise.all([loadFolders(), loadFiles()]);
}

async function loadFolders() {
  const params = new URLSearchParams();
  if (currentFolderId) params.append('parent_id', currentFolderId);
  if (searchTerm.trim()) params.append('search', searchTerm.trim());

  try {
    const res = await fetch(`/api/folders?${params}`);
    const data = await res.json();
    window._folders = data.success ? data.data : [];
  } catch {
    window._folders = [];
  }
  renderContents();
}

async function loadFiles() {
  const params = new URLSearchParams();
  if (currentFolderId) params.append('folder_id', currentFolderId);
  if (searchTerm.trim()) params.append('search', searchTerm.trim());

  try {
    const res  = await fetch(`/api/files?${params}`);
    const data = await res.json();
    window._files = data.success ? data.data : [];
  } catch {
    window._files = [];
  }
  renderContents();
}

/* ── Render Contents ─────────────────────────────────────── */
function renderContents() {
  const folders = window._folders || [];
  const files   = window._files   || [];
  const container = document.getElementById('file-container');

  if (folders.length === 0 && files.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="bi bi-folder2-open"></i>
        <h3>Folder kosong</h3>
        <p>Upload file atau buat folder baru untuk memulai</p>
      </div>`;
    return;
  }

  if (viewMode === 'grid') {
    container.innerHTML = `<div class="file-grid">
      ${folders.map(renderFolderCard).join('')}
      ${files.map(renderFileCard).join('')}
    </div>`;
  } else {
    container.innerHTML = `<div class="file-list">
      ${folders.map(renderFolderListItem).join('')}
      ${files.map(renderFileListItem).join('')}
    </div>`;
  }
}

/* ── Render: Folder Grid Card ────────────────────────────── */
function renderFolderCard(folder) {
  return `
    <div class="file-card folder-card" ondblclick="navigateToFolder(${folder.id})">
      <div class="file-card-actions">
        <button class="action-btn action-btn-delete" title="Hapus folder"
          onclick="event.stopPropagation();confirmDeleteFolder(${folder.id},'${escHtml(folder.name)}')">
          <i class="bi bi-trash3-fill"></i>
        </button>
      </div>
      <i class="bi bi-folder-fill folder-icon"></i>
      <div class="file-card-name" title="${escHtml(folder.name)}">${escHtml(folder.name)}</div>
      <div class="file-card-size">${formatDate(folder.created_at).split(',')[0]}</div>
    </div>`;
}

/* ── Render: File Grid Card ──────────────────────────────── */
function renderFileCard(file) {
  const { icon, color } = getFileIcon(file.mime_type, file.original_name);
  const canPreview = isPreviewable(file.mime_type);
  return `
    <div class="file-card">
      <div class="file-card-actions">
        <button class="action-btn action-btn-download" title="Download"
          onclick="event.stopPropagation();downloadFile(${file.id})">
          <i class="bi bi-download"></i>
        </button>
        ${canPreview ? `
        <button class="action-btn action-btn-preview" title="Preview"
          onclick="event.stopPropagation();previewFile(${file.id},'${escHtml(file.original_name)}','${file.mime_type}')">
          <i class="bi bi-eye-fill"></i>
        </button>` : ''}
        <button class="action-btn action-btn-rename" title="Rename"
          onclick="event.stopPropagation();openRenameModal(${file.id},'${escHtml(file.original_name)}')">
          <i class="bi bi-pencil-fill"></i>
        </button>
        <button class="action-btn action-btn-delete" title="Hapus"
          onclick="event.stopPropagation();confirmDeleteFile(${file.id},'${escHtml(file.original_name)}')">
          <i class="bi bi-trash3-fill"></i>
        </button>
      </div>
      <i class="bi ${icon} file-card-icon" style="color:${color}"></i>
      <div class="file-card-name" title="${escHtml(file.original_name)}">${escHtml(file.original_name)}</div>
      <div class="file-card-size">${formatSize(file.size)}</div>
    </div>`;
}

/* ── Render: Folder List Item ────────────────────────────── */
function renderFolderListItem(folder) {
  return `
    <div class="file-list-item" ondblclick="navigateToFolder(${folder.id})" style="cursor:pointer">
      <i class="bi bi-folder-fill file-list-icon" style="color:var(--amber)"></i>
      <div class="file-list-info">
        <div class="file-list-name">${escHtml(folder.name)}</div>
        <div class="file-list-meta">Folder &bull; ${formatDate(folder.created_at)}</div>
      </div>
      <div class="file-list-actions">
        <button class="action-btn action-btn-delete" title="Hapus folder"
          onclick="event.stopPropagation();confirmDeleteFolder(${folder.id},'${escHtml(folder.name)}')">
          <i class="bi bi-trash3-fill"></i>
        </button>
      </div>
    </div>`;
}

/* ── Render: File List Item ──────────────────────────────── */
function renderFileListItem(file) {
  const { icon, color } = getFileIcon(file.mime_type, file.original_name);
  const canPreview = isPreviewable(file.mime_type);
  return `
    <div class="file-list-item">
      <i class="bi ${icon} file-list-icon" style="color:${color}"></i>
      <div class="file-list-info">
        <div class="file-list-name" title="${escHtml(file.original_name)}">${escHtml(file.original_name)}</div>
        <div class="file-list-meta">${formatSize(file.size)} &bull; ${formatDate(file.created_at)}</div>
      </div>
      <div class="file-list-actions">
        <button class="action-btn action-btn-download" title="Download" onclick="downloadFile(${file.id})">
          <i class="bi bi-download"></i>
        </button>
        ${canPreview ? `
        <button class="action-btn action-btn-preview" title="Preview"
          onclick="previewFile(${file.id},'${escHtml(file.original_name)}','${file.mime_type}')">
          <i class="bi bi-eye-fill"></i>
        </button>` : ''}
        <button class="action-btn action-btn-rename" title="Rename"
          onclick="openRenameModal(${file.id},'${escHtml(file.original_name)}')">
          <i class="bi bi-pencil-fill"></i>
        </button>
        <button class="action-btn action-btn-delete" title="Hapus"
          onclick="confirmDeleteFile(${file.id},'${escHtml(file.original_name)}')">
          <i class="bi bi-trash3-fill"></i>
        </button>
      </div>
    </div>`;
}

/* ── Navigation ──────────────────────────────────────────── */
async function navigateToFolder(folderId) {
  currentFolderId = folderId;
  await updateBreadcrumb(folderId);
  await loadContents();
}

async function updateBreadcrumb(folderId) {
  const breadcrumb = document.getElementById('breadcrumb');

  if (!folderId) {
    breadcrumb.innerHTML = `
      <span class="breadcrumb-item active">
        <i class="bi bi-house-door-fill"></i> Home
      </span>`;
    return;
  }

  const data   = await getBreadcrumb(folderId);
  const crumbs = data.success ? data.data : [];

  let html = `
    <span class="breadcrumb-item" onclick="navigateToFolder(null)" style="cursor:pointer">
      <i class="bi bi-house-door-fill"></i> Home
    </span>`;

  crumbs.forEach((crumb, i) => {
    const isLast = i === crumbs.length - 1;
    html += `<span class="breadcrumb-sep"><i class="bi bi-chevron-right"></i></span>`;
    if (isLast) {
      html += `<span class="breadcrumb-item active">${escHtml(crumb.name)}</span>`;
    } else {
      html += `<span class="breadcrumb-item" onclick="navigateToFolder(${crumb.id})" style="cursor:pointer">${escHtml(crumb.name)}</span>`;
    }
  });

  breadcrumb.innerHTML = html;
}

/* ── Upload Files ────────────────────────────────────────── */
async function uploadFiles(fileList) {
  const progressWrap = document.getElementById('upload-progress-wrap');
  const progressFill = document.getElementById('upload-progress-fill');
  const progressText = document.getElementById('upload-progress-text');

  progressWrap.style.display = 'block';
  let uploaded = 0;

  for (const file of fileList) {
    progressText.textContent = `Mengupload: ${file.name} (${uploaded + 1}/${fileList.length})`;
    progressFill.style.width = `${Math.round((uploaded / fileList.length) * 100)}%`;

    const formData = new FormData();
    formData.append('file', file);
    if (currentFolderId) formData.append('folder_id', currentFolderId);

    try {
      const res  = await fetch('/api/files/upload', { method: 'POST', body: formData });
      const data = await res.json();
      if (data.success) {
        showToast(`✓ ${file.name} berhasil diupload`, 'success');
      } else {
        showToast(`✗ ${file.name}: ${data.message}`, 'error');
      }
    } catch {
      showToast(`✗ ${file.name}: Gagal upload`, 'error');
    }
    uploaded++;
  }

  progressFill.style.width = '100%';
  progressText.textContent = `Selesai! ${uploaded} file diupload.`;
  setTimeout(() => { progressWrap.style.display = 'none'; progressFill.style.width = '0%'; }, 2000);

  loadContents();
}

/* ── View Mode ───────────────────────────────────────────── */
function setViewMode(mode) {
  viewMode = mode;
  document.getElementById('btn-grid-view').classList.toggle('active', mode === 'grid');
  document.getElementById('btn-list-view').classList.toggle('active', mode === 'list');
  renderContents();
}

/* ── Create Folder ───────────────────────────────────────── */
async function handleCreateFolder() {
  const name = document.getElementById('folder-name-input').value.trim();
  if (!name) {
    showToast('Nama folder tidak boleh kosong.', 'error');
    return;
  }
  const data = await createFolder(name, currentFolderId);
  if (data.success) {
    showToast(data.message, 'success');
    closeModal('modal-folder');
    loadFolders();
  } else {
    showToast(data.message || 'Gagal membuat folder.', 'error');
  }
}

/* ── Rename ──────────────────────────────────────────────── */
function openRenameModal(fileId, currentName) {
  document.getElementById('rename-file-id').value = fileId;
  document.getElementById('rename-input').value    = currentName;
  openModal('modal-rename');
  setTimeout(() => {
    const inp = document.getElementById('rename-input');
    inp.focus(); inp.select();
  }, 100);
}

async function handleRename() {
  const fileId  = document.getElementById('rename-file-id').value;
  const newName = document.getElementById('rename-input').value.trim();
  if (!newName) { showToast('Nama tidak boleh kosong.', 'error'); return; }

  const res  = await fetch(`/api/files/${fileId}/rename`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ new_name: newName })
  });
  const data = await res.json();

  if (data.success) {
    showToast(data.message, 'success');
    closeModal('modal-rename');
    loadFiles();
  } else {
    showToast(data.message || 'Gagal rename.', 'error');
  }
}

/* ── Delete File ─────────────────────────────────────────── */
function confirmDeleteFile(fileId, filename) {
  document.getElementById('delete-file-id').value   = fileId;
  document.getElementById('delete-filename').textContent = filename;
  openModal('modal-delete');
}

async function handleDeleteFile() {
  const fileId = document.getElementById('delete-file-id').value;
  const res  = await fetch(`/api/files/${fileId}`, { method: 'DELETE' });
  const data = await res.json();

  if (data.success) {
    showToast(data.message, 'success');
    closeModal('modal-delete');
    loadContents();
  } else {
    showToast(data.message || 'Gagal hapus file.', 'error');
  }
}

/* ── Delete Folder ───────────────────────────────────────── */
function confirmDeleteFolder(folderId, name) {
  document.getElementById('delete-folder-id').value   = folderId;
  document.getElementById('delete-foldername').textContent = name;
  openModal('modal-delete-folder');
}

async function handleDeleteFolder() {
  const folderId = document.getElementById('delete-folder-id').value;
  const data = await deleteFolder(folderId);

  if (data.success) {
    showToast(data.message, 'success');
    closeModal('modal-delete-folder');
    loadContents();
  } else {
    showToast(data.message || 'Gagal hapus folder.', 'error');
  }
}

/* ── Download ────────────────────────────────────────────── */
function downloadFile(fileId) {
  window.location.assign(`/api/files/download/${fileId}`);
}

/* ── Preview ─────────────────────────────────────────────── */
function previewFile(fileId, filename, mimeType) {
  try {
    const previewUrl = `/api/files/preview/${fileId}`;

    // Jika PDF, buka langsung di tab baru agar tidak diblokir iframe browser
    if (mimeType === 'application/pdf') {
      const w = window.open(previewUrl, '_blank');
      if (w) {
        w.focus();
      } else {
        showToast('Popup diblokir browser. Izinkan popup untuk melihat PDF.', 'error');
      }
      return;
    }

    // Jika gambar, tampilkan di modal popup
    currentPreviewFileId = fileId;
    document.getElementById('preview-filename').innerHTML =
      `<i class="bi bi-eye-fill me-2 text-cyan"></i>${escHtml(filename)}`;
    document.getElementById('preview-content').innerHTML =
      `<span class="skeleton" style="width:100%;height:400px;display:block;border-radius:var(--radius-sm)"></span>`;
    openModal('modal-preview');

    if (mimeType.startsWith('image/')) {
      document.getElementById('preview-content').innerHTML =
        `<img src="${previewUrl}" class="modal-preview-img" alt="${escHtml(filename)}">`;
    } else {
      document.getElementById('preview-content').innerHTML =
        `<div class="empty-state"><i class="bi bi-eye-slash"></i><h3>Preview tidak tersedia</h3><p>Tipe file ini tidak dapat dipratinjau</p></div>`;
    }
  } catch (err) {
    showToast('Gagal memuat preview.', 'error');
  }
}

/* ── Helpers ─────────────────────────────────────────────── */
function isPreviewable(mimeType) {
  if (!mimeType) return false;
  return mimeType.startsWith('image/') || mimeType === 'application/pdf';
}

function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
