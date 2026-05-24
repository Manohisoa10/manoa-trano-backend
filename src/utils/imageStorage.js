const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');

const uploadDir = path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

async function saveBase64Image(base64Str, prefix = 'img', req) {
  if (!base64Str || typeof base64Str !== 'string') return null;
  const matches = base64Str.match(/^data:image\/(\w+);base64,(.+)$/);
  if (!matches) return base64Str;
  const ext = matches[1] === 'jpeg' ? 'jpg' : matches[1];
  const data = Buffer.from(matches[2], 'base64');
  const filename = `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const filepath = path.join(uploadDir, filename);
  await fsp.writeFile(filepath, data);
  const relPath = `/uploads/${filename}`;
  return relPath;
}

async function saveBase64Images(images, prefix = 'img', req) {
  if (!images || !Array.isArray(images)) return [];
  const results = await Promise.all(images.map(img => saveBase64Image(img, prefix, req)));
  return results.filter(Boolean);
}

module.exports = { saveBase64Image, saveBase64Images };
