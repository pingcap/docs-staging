/**
 * Helpers that keep credentials out of logs.
 *
 * AxiosError objects carry the full request config (including the
 * `Authorization` header) and the underlying ClientRequest (whose raw
 * `_header` string also contains it). Printing them with signale/console,
 * or letting them surface as unhandled rejections, renders the token via
 * util.inspect. Everything here reduces errors to a small, token-free shape.
 */

const SENSITIVE_KEY = /token|secret|password|passwd|auth|credential|cookie/i;
const REDACTED = "***";

function getSecrets() {
  return [process.env.GITHUB_AUTHORIZATION_TOKEN, process.env.GH_TOKEN].filter(
    (s) => typeof s === "string" && s.length >= 4
  );
}

/**
 * Remove known secret values and common credential patterns from a string.
 * @param {unknown} value
 * @returns {string}
 */
export function redactString(value) {
  let str = String(value);
  for (const secret of getSecrets()) {
    str = str.split(secret).join(REDACTED);
  }
  return str
    .replace(/(authorization["']?\s*[:=]\s*["']?)[^"'\r\n,}]+/gi, `$1${REDACTED}`)
    .replace(/\b(token|bearer|basic)\s+[A-Za-z0-9_\-.=+/]{8,}/gi, `$1 ${REDACTED}`)
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b/g, REDACTED)
    .replace(/(\/\/)[^/@\s:]+(:[^/@\s]*)?@/g, `$1${REDACTED}@`);
}

/**
 * Strip a URL down to origin + path (drops userinfo and query string).
 * @param {string} [url]
 * @param {string} [baseURL]
 */
function safeUrl(url, baseURL) {
  if (!url) return "";
  try {
    const u = new URL(url, baseURL || undefined);
    return `${u.origin}${u.pathname}`;
  } catch {
    return redactString(String(url).split("?")[0]);
  }
}

function isAxiosLike(err) {
  return !!err && typeof err === "object" && (err.isAxiosError || err.config);
}

/**
 * Mutate an AxiosError in place so that it no longer references request
 * headers, the raw request, or the config. Safe to call multiple times.
 * @template T
 * @param {T} err
 * @returns {T}
 */
export function sanitizeAxiosError(err) {
  if (!isAxiosLike(err)) return err;

  const { config = {}, response } = err;
  const safeConfig = {
    method: config.method ? String(config.method).toUpperCase() : undefined,
    url: safeUrl(config.url, config.baseURL),
  };

  try {
    err.config = safeConfig;
    err.request = undefined;
    if (response && typeof response === "object") {
      err.response = {
        status: response.status,
        statusText: response.statusText,
      };
    }
    if (typeof err.message === "string") err.message = redactString(err.message);
    if (typeof err.stack === "string") err.stack = redactString(err.stack);
  } catch {
    // Frozen/odd error object: fall through, formatError still only
    // extracts whitelisted fields.
  }
  return err;
}

/**
 * Render any thrown value as a single token-free line (plus stack when
 * `withStack` is set). Only whitelisted fields are read.
 * @param {unknown} err
 * @param {{ withStack?: boolean }} [opts]
 * @returns {string}
 */
export function formatError(err, { withStack = false } = {}) {
  if (err === null || err === undefined) return String(err);
  if (typeof err !== "object") return redactString(err);

  const parts = [`${err.name || "Error"}: ${err.message || ""}`];
  if (err.code) parts.push(`code=${err.code}`);

  if (isAxiosLike(err)) {
    const status = err.response && err.response.status;
    if (status) parts.push(`status=${status}`);
    const cfg = err.config || {};
    const url = safeUrl(cfg.url, cfg.baseURL);
    if (url) {
      parts.push(`${cfg.method ? String(cfg.method).toUpperCase() + " " : ""}${url}`);
    }
  }

  let out = parts.join(" ");
  if (withStack && typeof err.stack === "string") {
    // Drop the first stack line (it repeats name/message).
    const frames = err.stack.split("\n").slice(1).join("\n");
    if (frames) out += `\n${frames}`;
  }
  return redactString(out);
}

/**
 * Shallow-copy an object, masking values whose key looks sensitive and
 * redacting string values. Intended for debug-printing argv.
 * @param {Record<string, unknown>} obj
 */
export function redactObject(obj) {
  const out = {};
  for (const [key, value] of Object.entries(obj || {})) {
    if (SENSITIVE_KEY.test(key)) {
      out[key] = REDACTED;
    } else if (typeof value === "string") {
      out[key] = redactString(value);
    } else if (Array.isArray(value)) {
      out[key] = value.map((v) => (typeof v === "string" ? redactString(v) : v));
    } else {
      out[key] = value;
    }
  }
  return out;
}

/**
 * Attach a response interceptor that sanitizes every rejected request.
 * @param {import("axios").AxiosInstance} instance
 */
export function installErrorSanitizer(instance) {
  instance.interceptors.response.use(undefined, (err) =>
    Promise.reject(sanitizeAxiosError(err))
  );
  return instance;
}
