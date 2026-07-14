/**
 * CloudCampus Storage — MinIO Client Config
 */
const Minio = require('minio');
require('dotenv').config();

// Endpoint internal untuk komunikasi antar container docker
const internalEndpoint = process.env.MINIO_ENDPOINT || 'localhost';
const port = parseInt(process.env.MINIO_PORT || '9000');
const useSSL = process.env.MINIO_USE_SSL === 'true';

const minioClient = new Minio.Client({
  endPoint:  internalEndpoint,
  port:      port,
  useSSL:    useSSL,
  accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin'
});

// Endpoint eksternal yang diakses oleh Browser/Client fisik (localhost)
const externalEndpoint = process.env.MINIO_EXTERNAL_ENDPOINT || 'localhost';

const BUCKET = process.env.MINIO_BUCKET || 'cloudcampus';

/**
 * Helper untuk mengubah domain host 'minio' internal docker menjadi
 * domain eksternal 'localhost' agar bisa diakses oleh Browser Client.
 */
function getExternalUrl(url) {
  if (!url) return url;
  // Jika URL mengandung host internal Docker 'minio:9000', ubah menjadi external endpoint (localhost:9000)
  return url.replace('//minio:9000', `//${externalEndpoint}:${port}`);
}

/**
 * Pastikan bucket sudah ada, buat jika belum.
 */
async function ensureBucket() {
  try {
    const exists = await minioClient.bucketExists(BUCKET);
    if (!exists) {
      await minioClient.makeBucket(BUCKET, 'us-east-1');
      console.log(`✅ Bucket '${BUCKET}' berhasil dibuat.`);
    } else {
      console.log(`✅ Bucket '${BUCKET}' sudah tersedia.`);
    }
  } catch (err) {
    console.error('❌ MinIO bucket error:', err.message);
    throw err;
  }
}

module.exports = { minioClient, BUCKET, ensureBucket, getExternalUrl };
