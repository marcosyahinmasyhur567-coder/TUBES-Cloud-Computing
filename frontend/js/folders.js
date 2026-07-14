/**
 * CloudCampus Storage — Folders JS
 * (Digunakan bersama files.js di files.html)
 */

async function createFolder(name, parentId) {
  const res  = await fetch('/api/folders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, parent_id: parentId })
  });
  return await res.json();
}

async function deleteFolder(folderId) {
  const res  = await fetch(`/api/folders/${folderId}`, { method: 'DELETE' });
  return await res.json();
}

async function getFolders(parentId) {
  const q   = parentId ? `?parent_id=${parentId}` : '?parent_id=';
  const res = await fetch(`/api/folders${q}`);
  return await res.json();
}

async function getBreadcrumb(folderId) {
  const res = await fetch(`/api/folders/breadcrumb/${folderId}`);
  return await res.json();
}
