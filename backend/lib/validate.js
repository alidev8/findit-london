// lib/validate.js — small input validators (UK-specific where relevant)

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// UK phone: 07xxx xxxxxx, 01/02/03 landlines, or +44 forms. Spaces, dashes and brackets allowed.
function normalisePhone(raw) {
  return String(raw || '').replace(/[\s\-()]/g, '');
}
function isUkPhone(raw) {
  const p = normalisePhone(raw);
  return /^(?:\+44|0044|0)(?:1\d{8,9}|2\d{9}|3\d{9}|7\d{9}|8\d{8,9})$/.test(p);
}

// UK postcode (full, e.g. "SW1A 1AA"), case-insensitive, optional space.
const POSTCODE_RE = /^(GIR ?0AA|[A-PR-UWYZ][A-HK-Y]?\d[A-Z\d]? ?\d[ABD-HJLNP-UW-Z]{2})$/i;
function normalisePostcode(raw) {
  const s = String(raw || '').toUpperCase().replace(/\s+/g, '');
  if (s.length < 5) return s;
  return `${s.slice(0, -3)} ${s.slice(-3)}`;
}
function isUkPostcode(raw) {
  return POSTCODE_RE.test(normalisePostcode(raw));
}
// Outward code / district, e.g. "SW1A 1AA" -> "SW1A"
function postcodeDistrict(raw) {
  const pc = normalisePostcode(raw);
  return pc.includes(' ') ? pc.split(' ')[0] : '';
}

function isEmail(raw) {
  return EMAIL_RE.test(String(raw || '').trim());
}
function normaliseEmail(raw) {
  return String(raw || '').trim().toLowerCase();
}

// Rewards are stored as text; keep them tidy and in pounds, e.g. "£50".
function normaliseReward(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  const num = s.replace(/[£,\s]|gbp/gi, '');
  if (/^\d+(\.\d{1,2})?$/.test(num)) return `£${num}`;
  return s.slice(0, 100);
}

// ISO date string (YYYY-MM-DD) that is not in the future (allow 1 day for time zones)
function isPastOrToday(dateStr) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || ''))) return false;
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return false;
  return d.getTime() <= Date.now() + 24 * 60 * 60 * 1000;
}

function clampInt(value, def, min, max) {
  const n = parseInt(value, 10);
  if (Number.isNaN(n)) return def;
  return Math.min(Math.max(n, min), max);
}

module.exports = {
  isEmail, normaliseEmail,
  isUkPhone, normalisePhone,
  isUkPostcode, normalisePostcode, postcodeDistrict,
  normaliseReward, isPastOrToday, clampInt,
};
