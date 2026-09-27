// src/Api.js — one place for talking to the FindIt API.
// In development the React dev server proxies /api and /uploads to the backend
// (see "proxy" in package.json). For a hosted build set REACT_APP_API_URL,
// e.g. https://api.example.co.uk/api and REACT_APP_ASSET_URL=https://api.example.co.uk
export const API_BASE   = process.env.REACT_APP_API_URL   || "/api";
export const ASSET_BASE = process.env.REACT_APP_ASSET_URL || "";

export const assetUrl = (path) => (path ? `${ASSET_BASE}${path}` : null);

export function getToken() {
  try { return localStorage.getItem("token"); } catch { return null; }
}

// Fired when the server says the session is no longer valid
export const SESSION_EXPIRED_EVENT = "findit:session-expired";

async function parse(res) {
  const text = await res.text();
  let body = {};
  try { body = text ? JSON.parse(text) : {}; } catch { body = { message: text }; }
  if (!res.ok) {
    if (res.status === 401 && getToken()) {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    }
    const err = new Error(body.message || `Something went wrong (${res.status}).`);
    err.status = res.status;
    throw err;
  }
  return body;
}

export async function apiFetch(path, opts = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...opts,
      headers: {
        ...(opts.body && !(opts.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...opts.headers,
      },
    });
  } catch {
    throw new Error("Can't reach FindIt right now. Please check your connection and try again.");
  }
  return parse(res);
}

export const apiGet  = (path) => apiFetch(path);
export const apiPost = (path, data) => apiFetch(path, { method: "POST", body: data instanceof FormData ? data : JSON.stringify(data ?? {}) });
export const apiPatch = (path, data) => apiFetch(path, { method: "PATCH", body: JSON.stringify(data ?? {}) });
export const apiDelete = (path) => apiFetch(path, { method: "DELETE" });
