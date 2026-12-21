const { GridFSBucket, ObjectId } = require('mongodb');
const { getDb } = require('../../config/db');
const ApiError = require('../../utils/ApiError');

// Private storage: files live in MongoDB GridFS and are never served publicly.
// Downloads will go through an authenticated endpoint after purchase verification.
const ALLOWED_EXT = [
  'zip', 'rar', '7z', 'pdf', 'psd', 'ai', 'fig', 'sketch', 'xd', 'svg',
  'png', 'jpg', 'jpeg', 'epub', 'pptx', 'key', 'html',
];
const MAX_BYTES = 25 * 1024 * 1024;

const bucket = () => new GridFSBucket(getDb(), { bucketName: 'productFiles' });
const filesCol = () => getDb().collection('productFiles.files');

const extOf = (name) => (name.includes('.') ? name.split('.').pop().toLowerCase() : '');

function uploadBuffer(file, ownerId) {
  return new Promise((resolve, reject) => {
    const stream = bucket().openUploadStream(file.originalname, {
      metadata: { ownerId, mimeType: file.mimetype },
    });
    stream.on('error', reject);
    stream.on('finish', () => resolve(stream.id));
    stream.end(file.buffer);
  });
}

/** Confirms the key exists and belongs to this seller. Returns trusted file info. */
async function getOwnedFile(fileKey, ownerId) {
  if (!ObjectId.isValid(fileKey)) throw new ApiError(400, 'Invalid product file');
  const file = await filesCol().findOne({ _id: new ObjectId(fileKey), 'metadata.ownerId': ownerId });
  if (!file) throw new ApiError(400, 'Product file not found. Upload it again.');
  const ext = extOf(file.filename);
  return {
    fileName: file.filename,
    fileType: ext.toUpperCase(),
    fileSize: file.length, // bytes, from the server, not from the client
  };
}

async function deleteFile(fileKey) {
  if (!fileKey || !ObjectId.isValid(fileKey)) return;
  try {
    await bucket().delete(new ObjectId(fileKey));
  } catch {
    /* already gone */
  }
}

module.exports = { ALLOWED_EXT, MAX_BYTES, extOf, uploadBuffer, getOwnedFile, deleteFile };
module.exports.openDownload = (fileKey) => bucket().openDownloadStream(new ObjectId(fileKey));
