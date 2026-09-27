// src/uk.js — UK / London settings and formatting helpers

export const LONDON_BOROUGHS = [
  "Barking and Dagenham", "Barnet", "Bexley", "Brent", "Bromley", "Camden",
  "City of London", "Croydon", "Ealing", "Enfield", "Greenwich", "Hackney",
  "Hammersmith and Fulham", "Haringey", "Harrow", "Havering", "Hillingdon",
  "Hounslow", "Islington", "Kensington and Chelsea", "Kingston upon Thames",
  "Lambeth", "Lewisham", "Merton", "Newham", "Redbridge", "Richmond upon Thames",
  "Southwark", "Sutton", "Tower Hamlets", "Waltham Forest", "Wandsworth", "Westminster",
];

export const UK_CITIES = [
  "Birmingham", "Brighton", "Bristol", "Cambridge", "Cardiff", "Edinburgh",
  "Glasgow", "Leeds", "Leicester", "Liverpool", "Manchester", "Newcastle",
  "Nottingham", "Oxford", "Sheffield", "Belfast",
];

// For <SelectField>: London boroughs first, then other UK cities
export const LOCATION_OPTIONS = [
  ...LONDON_BOROUGHS.map((b) => ({ value: b, label: b })),
  ...UK_CITIES.sort().map((c) => ({ value: c, label: `${c} (outside London)` })),
];

export const ALL_AREAS = "All of London & UK";

export const CATEGORIES = [
  "Electronics", "Wallets & Cards", "Keys", "Bags & Backpacks",
  "Clothing & Accessories", "Jewellery & Watches", "Books & Stationery",
  "ID & Documents", "Sports Equipment", "Other",
];

export const COLOUR_SUGGESTIONS = ["Black", "White", "Grey", "Silver", "Gold", "Brown", "Blue", "Red", "Green", "Pink"];

// Dates from the API are stored as wall-clock values, so format them in UTC
// to show exactly what was saved (e.g. "27 Sept 2026").
export function formatDate(value, opts = {}) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC", ...opts });
}

export function formatDateTime(value) {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
}

// Today's date as YYYY-MM-DD in UK time (for max= on date inputs)
export function todayUK() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date());
}

export function formatReward(value) {
  if (!value) return "";
  const s = String(value).trim();
  return /^\d+(\.\d{1,2})?$/.test(s) ? `£${s}` : s;
}

const POSTCODE_RE = /^(GIR ?0AA|[A-PR-UWYZ][A-HK-Y]?\d[A-Z\d]? ?\d[ABD-HJLNP-UW-Z]{2})$/i;
export function normalisePostcode(raw) {
  const s = String(raw || "").toUpperCase().replace(/\s+/g, "");
  return s.length >= 5 ? `${s.slice(0, -3)} ${s.slice(-3)}` : s;
}
export const isUkPostcode = (raw) => POSTCODE_RE.test(normalisePostcode(raw));

export function isUkPhone(raw) {
  const p = String(raw || "").replace(/[\s\-()]/g, "");
  return /^(?:\+44|0044|0)(?:1\d{8,9}|2\d{9}|3\d{9}|7\d{9}|8\d{8,9})$/.test(p);
}

export const isEmail = (raw) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(raw || "").trim());

export function placeLabel(item) {
  return [item?.area, item?.city].filter(Boolean).join(", ");
}

// Status → label + tone for badges
export const STATUS_META = {
  active:    { label: "Open",      tone: "open" },
  unclaimed: { label: "Open",      tone: "open" },
  matched:   { label: "Matched",   tone: "matched" },
  returned:  { label: "Returned",  tone: "done" },
  closed:    { label: "Closed",    tone: "muted" },
};
export const statusMeta = (s) => STATUS_META[String(s || "").toLowerCase()] || STATUS_META.active;
