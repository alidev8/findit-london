// lib/statuses.js — single source of truth for Item_Statuses IDs.
// These match the lookup data in database/schema.sql
// (status 5 "closed" applies to both lost and found items after the UK migration).

const LOST = { active: 1, matched: 3, returned: 4, closed: 5 };
const FOUND = { unclaimed: 2, matched: 8, returned: 9, closed: 5 };

// Items that should no longer appear in public browse results
const LOST_HIDDEN = [LOST.returned, LOST.closed];
const FOUND_HIDDEN = [FOUND.returned, FOUND.closed];

// Items that can still be auto-matched (open, not yet matched)
const LOST_OPEN = [LOST.active];
const FOUND_OPEN = [FOUND.unclaimed];

// Match_Statuses
const MATCH = { pending: 1, confirmed: 2, rejected: 3, completed: 4 };

/**
 * Convert a status name ("active", "matched"...) to the right ID for an item type.
 * Accepts "active"/"unclaimed" interchangeably so the UI can use either.
 * Returns null for an unknown status.
 */
function statusIdFor(type, name) {
  const key = String(name || '').toLowerCase().trim();
  if (type === 'lost') {
    if (key === 'unclaimed') return LOST.active;
    return LOST[key] ?? null;
  }
  if (type === 'found') {
    if (key === 'active') return FOUND.unclaimed;
    return FOUND[key] ?? null;
  }
  return null;
}

const list = (arr) => arr.join(', ');

module.exports = {
  LOST, FOUND, MATCH,
  LOST_HIDDEN, FOUND_HIDDEN, LOST_OPEN, FOUND_OPEN,
  statusIdFor, list,
};
