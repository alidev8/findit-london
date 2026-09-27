// Match scoring: compares a lost report with a found report and returns an
// explainable score from 0 to 100 plus the reasons behind it.
const { postcodeDistrict } = require('./validate');

function clampScore(n) {
  return Math.max(0, Math.min(100, Math.round(n)));
}

function words(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function overlap(leftList, rightList) {
  const left = new Set(leftList);
  const right = new Set(rightList);
  if (!left.size || !right.size) return 0;
  let common = 0;
  for (const w of left) if (right.has(w)) common += 1;
  return common / Math.max(left.size, right.size);
}

const same = (a, b) => a && b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

function scoreMatch(pair) {
  let score = 0;
  const reasons = [];

  if (pair.lost_category_id === pair.found_category_id) { score += 35; reasons.push('same category'); }

  const colours = (s) => String(s || '').toLowerCase().split(',').map((c) => c.trim()).filter(Boolean);
  const colourScore = overlap(colours(pair.lost_colors), colours(pair.found_colors));
  if (colourScore > 0) { score += 25 * colourScore; reasons.push('matching colour'); }

  const nameScore = overlap(words(pair.lost_item_name), words(pair.found_item_name));
  if (nameScore > 0) { score += 22 * nameScore; reasons.push('similar item name'); }

  const detailScore = overlap(
    words([pair.lost_item_name, pair.lost_brand, pair.lost_size, pair.lost_description].join(' ')),
    words([pair.found_item_name, pair.found_brand, pair.found_size, pair.found_description].join(' '))
  );
  if (detailScore > 0) { score += 20 * detailScore; reasons.push('similar description'); }

  if (same(pair.lost_brand, pair.found_brand)) { score += 8; reasons.push('same brand'); }
  if (same(pair.lost_serial_number, pair.found_serial_number)) { score += 30; reasons.push('same serial number'); }
  if (same(pair.lost_city, pair.found_city)) { score += 6; reasons.push('same borough / city'); }
  if (same(pair.lost_area, pair.found_area)) { score += 5; reasons.push('same place'); }

  const lostDistrict = postcodeDistrict(pair.lost_postcode);
  if (lostDistrict && lostDistrict === postcodeDistrict(pair.found_postcode)) {
    score += 6; reasons.push(`same postcode area (${lostDistrict})`);
  }

  const lostDate = pair.lost_date ? new Date(pair.lost_date) : null;
  const foundDate = pair.found_date ? new Date(pair.found_date) : null;
  if (lostDate && foundDate && !Number.isNaN(lostDate.getTime()) && !Number.isNaN(foundDate.getTime())) {
    const diff = (foundDate - lostDate) / 86400000;
    if (diff >= -1 && diff <= 1) { score += 7; reasons.push('dates are very close'); }
    else if (diff > 1 && diff <= 7) { score += 4; reasons.push('dates are close'); }
    else if (diff < -1) { score -= 10; reasons.push('found before it was lost'); }
  }

  return { score: clampScore(score), reason: reasons.length ? reasons.join(', ') : 'low similarity' };
}

// Strong pairs are always suggested. Weaker pairs are only worth a moderator's
// time when both reports are in the same category.
function shouldSuggest(pair, score) {
  if (score >= 40) return true;
  return score >= 25 && pair.lost_category_id === pair.found_category_id;
}

module.exports = { scoreMatch, shouldSuggest, words, overlap };
