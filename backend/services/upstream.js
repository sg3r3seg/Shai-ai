'use strict';
class ApiError extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code; }
}

// Calls a provider and turns failures into safe error codes (provider bodies are only logged).
async function upstream(name, url, options, fetchImpl = fetch) {
  let res;
  try {
    res = await fetchImpl(url, { ...options, signal: AbortSignal.timeout(60000) });
  } catch (err) {
    console.error(`${name} unreachable:`, err.message);
    throw new ApiError(502, `${name}_unreachable`);
  }
  if (!res.ok) {
    console.error(`${name} ${res.status}:`, (await res.text().catch(() => '')).slice(0, 500));
    if (res.status === 401 || res.status === 403) throw new ApiError(502, `${name}_bad_key`);
    if (res.status === 429) throw new ApiError(429, `${name}_quota`);
    throw new ApiError(502, `${name}_error`);
  }
  return res;
}
module.exports = { upstream, ApiError };
