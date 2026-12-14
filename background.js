/**
 * Peek Wave — Background Service Worker (Manifest V3)
 * 
 * Responsibilities:
 * 1. Lifecycle initialization: Sets default storage settings on install without overwriting existing preferences.
 * 2. Message routing: Safely handles OPEN_TAB messages, validates URLs, and opens new tabs.
 * 3. DNR synchronization: Toggles declarative network ruleset when extension enabled state changes.
 */

'use strict';

/**
 * Default extension settings schema.
 */
const DEFAULT_SETTINGS = {
  enabled: true,
  modifierKey: 'Shift',
  modalSize: 'default',
  sizePreset: 'default',
  growAnimation: true,
  theme: 'dark',
  disabledSites: [],
  youtubeEmbedFallback: false,
  securityShieldEnabled: true,
  adBlockInPeek: true,
  trustedSites: [],
  triggerLongPress: true,
  longPressDelayMs: 450,
  triggerDragLink: true,
  triggerHoverModifier: false,
  contextMenuEnabled: true,
  defaultDockMode: 'center'
};

/**
 * Normalizes theme string to 'dark' | 'light' | 'auto'.
 * @param {string} theme
 * @returns {'dark'|'light'|'auto'}
 */
function normalizeTheme(theme) {
  if (typeof theme !== 'string') return 'dark';
  const clean = theme.trim().toLowerCase();
  if (clean.includes('auto') || clean.includes('system')) return 'auto';
  if (clean.includes('light') || clean.includes('white')) return 'light';
  return 'dark';
}

/**
 * Normalizes a URL or hostname into a canonical lowercase hostname without leading 'www.'.
 * Rejects non-http(s) URLs, whitespace, or paths.
 * @param {string} input
 * @returns {string}
 */
function normalizeHostname(input) {
  if (typeof input !== 'string') return '';
  const trimmed = input.trim();
  if (!trimmed) return '';

  let host = '';
  if (trimmed.includes('://')) {
    try {
      const parsed = new URL(trimmed);
      const proto = parsed.protocol.toLowerCase();
      if (proto !== 'http:' && proto !== 'https:') return '';
      host = parsed.hostname;
    } catch {
      return '';
    }
  } else {
    if (/\s|\/|:/.test(trimmed)) return '';
    host = trimmed;
  }

  const cleanHost = host.toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
  if (!cleanHost || !/^[a-z0-9.-]+$/.test(cleanHost)) return '';
  return cleanHost;
}

/**
 * Normalizes an array of disabled site hostnames/URLs (deduplicated, capped at 200).
 * @param {Array<string>} sites
 * @returns {string[]}
 */
function normalizeDisabledSites(sites) {
  if (!Array.isArray(sites)) return [];
  const seen = new Set();
  for (const entry of sites) {
    const host = normalizeHostname(entry);
    if (host) {
      seen.add(host);
      if (seen.size >= 200) break;
    }
  }
  return Array.from(seen);
}

/**
 * Normalizes an array of trusted site hostnames/URLs (deduplicated, capped at 200).
 * @param {Array<string>} sites
 * @returns {string[]}
 */
function normalizeTrustedSites(sites) {
  return normalizeDisabledSites(sites);
}

const VALID_DOCK_MODES = Object.freeze(['center', 'right', 'left']);

/**
 * Normalizes dock layout mode to 'center' | 'right' | 'left'.
 * @param {string} mode
 * @returns {'center'|'right'|'left'}
 */
function normalizeDockMode(mode) {
  if (typeof mode !== 'string') return 'center';
  const clean = mode.trim().toLowerCase();
  if (VALID_DOCK_MODES.includes(clean)) return clean;
  return 'center';
}

/**
 * Normalizes long-press trigger delay in ms, clamped between 250 and 1000ms.
 * @param {number|string} ms
 * @returns {number}
 */
function normalizeLongPressDelay(ms) {
  if (ms === null || ms === undefined || ms === '') return DEFAULT_SETTINGS.longPressDelayMs;
  const num = Number(ms);
  if (!Number.isFinite(num)) return DEFAULT_SETTINGS.longPressDelayMs;
  return Math.round(Math.max(250, Math.min(1000, num)));
}

/**
 * Resolves the primary storage area (chrome.storage.sync with fallback to chrome.storage.local).
 * @returns {chrome.storage.StorageArea|null}
 */
function getStorageArea() {
  if (typeof chrome !== 'undefined' && chrome.storage) {
    if (chrome.storage.sync) return chrome.storage.sync;
    if (chrome.storage.local) return chrome.storage.local;
  }
  return null;
}

/**
 * Safely reads settings keys from storage.
 * @param {string[]} keys 
 * @returns {Promise<Record<string, any>>}
 */
function readStorage(keys) {
  return new Promise((resolve) => {
    const primary = getStorageArea();
    if (!primary) return resolve({});

    primary.get(keys, (result) => {
      if (chrome.runtime?.lastError) {
        if (chrome.storage?.local && primary !== chrome.storage.local) {
          chrome.storage.local.get(keys, (localResult) => {
            resolve(localResult || {});
          });
        } else {
          resolve({});
        }
      } else {
        resolve(result || {});
      }
    });
  });
}

/**
 * Safely writes key-value pairs to storage.
 * @param {Record<string, any>} data 
 * @returns {Promise<void>}
 */
function writeStorage(data) {
  return new Promise((resolve) => {
    const primary = getStorageArea();
    if (!primary) return resolve();

    primary.set(data, () => {
      if (chrome.runtime?.lastError && chrome.storage?.local && primary !== chrome.storage.local) {
        chrome.storage.local.set(data, () => resolve());
      } else {
        resolve();
      }
    });
  });
}

/**
 * Initializes default settings on installation/update without overwriting existing user preferences.
 */
async function initializeStorageDefaults() {
  try {
    const keysToCheck = Object.keys(DEFAULT_SETTINGS);
    const existing = await readStorage(keysToCheck);

    const missingDefaults = {};
    for (const [key, defaultValue] of Object.entries(DEFAULT_SETTINGS)) {
      if (existing[key] === undefined || existing[key] === null) {
        missingDefaults[key] = defaultValue;
      }
    }

    if (Object.keys(missingDefaults).length > 0) {
      console.log('[Peek Wave] Initializing unset storage defaults:', missingDefaults);
      await writeStorage(missingDefaults);
    } else {
      console.log('[Peek Wave] Preserving existing user settings; no defaults overwritten.');
    }
  } catch (err) {
    console.error('[Peek Wave] Error initializing storage defaults:', err);
  }
}

/**
 * Validates that a URL is a valid string with a permitted web protocol (http: or https:).
 * Prevents execution of dangerous protocols (javascript:, file:, chrome:).
 * @param {string} rawUrl 
 * @param {chrome.runtime.MessageSender} [sender]
 * @returns {string} Sanitized absolute URL
 */
function validateAndSanitizeUrl(rawUrl, sender) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    throw new Error('URL parameter must be a non-empty string');
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    const baseUrl = sender?.tab?.url || sender?.url;
    if (baseUrl) {
      try {
        parsed = new URL(rawUrl, baseUrl);
      } catch {
        throw new Error(`Malformed URL: ${rawUrl}`);
      }
    } else {
      throw new Error(`Malformed URL: ${rawUrl}`);
    }
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new Error(`Disallowed URL protocol: "${protocol}". Only http: and https: URLs are permitted.`);
  }

  return parsed.href;
}

/**
 * Creates a tab defensively, compatible with both Promise and callback mock environments.
 * @param {chrome.tabs.CreateProperties} createProperties 
 * @returns {Promise<chrome.tabs.Tab>}
 */
function createTab(createProperties) {
  return new Promise((resolve, reject) => {
    if (!chrome?.tabs?.create) {
      return reject(new Error('chrome.tabs.create API is not available'));
    }

    try {
      const res = chrome.tabs.create(createProperties, (tab) => {
        if (chrome.runtime?.lastError) {
          return reject(new Error(chrome.runtime.lastError.message));
        }
        resolve(tab);
      });
      if (res && typeof res.then === 'function') {
        res.then(resolve).catch(reject);
      }
    } catch (err) {
      reject(err);
    }
  });
}

/**
 * Handles the OPEN_TAB action.
 * @param {object} message 
 * @param {chrome.runtime.MessageSender} sender 
 * @returns {Promise<{ success: boolean, tabId?: number, error?: string }>}
 */
async function handleOpenTab(message, sender) {
  const sanitizedUrl = validateAndSanitizeUrl(message.url, sender);

  const createProps = {
    url: sanitizedUrl,
    active: true
  };

  // Position tab adjacent to sender tab if available
  if (sender?.tab) {
    if (typeof sender.tab.id === 'number') {
      createProps.openerTabId = sender.tab.id;
    }
    if (typeof sender.tab.index === 'number') {
      createProps.index = sender.tab.index + 1;
    }
  }

  try {
    const tab = await createTab(createProps);
    if (typeof sender?.tab?.id === 'number' && sender.tab.id >= 0) {
      clearPeekSessionRules(sender.tab.id).catch(() => {});
    }
    return { success: true, tabId: tab?.id };
  } catch (err) {
    // If failed with openerTabId (e.g. cross-window issues), fall back to basic creation
    if (createProps.openerTabId || createProps.index !== undefined) {
      const basicTab = await createTab({ url: sanitizedUrl, active: true });
      if (typeof sender?.tab?.id === 'number' && sender.tab.id >= 0) {
        clearPeekSessionRules(sender.tab.id).catch(() => {});
      }
      return { success: true, tabId: basicTab?.id };
    }
    throw err;
  }
}

/**
 * Evicts active Service Workers and CacheStorage for framing-heavy origins (x.com, twitter.com).
 * Prevents locally cached responses with X-Frame-Options: deny from bypassing DeclarativeNetRequest.
 * @returns {Promise<void>}
 */
function clearFramingCaches() {
  return new Promise((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.browsingData?.remove) {
      try {
        const res = chrome.browsingData.remove(
          { origins: ['https://x.com', 'https://twitter.com'] },
          { serviceWorkers: true, cacheStorage: true },
          () => {
            resolve();
          }
        );
        if (res && typeof res.then === 'function') {
          res.then(resolve).catch(() => resolve());
        }
      } catch (err) {
        console.warn('[Peek Wave] browsingData.remove error:', err);
        resolve();
      }
    } else {
      resolve();
    }
  });
}

/**
 * Strips tracking and attribution parameters from a URL while strictly preserving
 * functional parameters (such as YouTube timestamps, video IDs, search queries, pagination).
 * @param {string} rawUrl 
 * @returns {string} Clean URL
 */
function stripTrackingParameters(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return rawUrl;

  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
    const isTwitter = host === 'x.com' || host === 'twitter.com' || host.endsWith('.x.com') || host.endsWith('.twitter.com');

    // Universal tracking parameter patterns safe to remove on all websites
    const universalTrackers = [
      /^utm_[a-z0-9_]+$/i,
      /^fbclid$/i,
      /^gclid$/i,
      /^gclsrc$/i,
      /^dclid$/i,
      /^msclkid$/i,
      /^twclid$/i,
      /^ref_src$/i,
      /^ref_url$/i,
      /^twsrc$/i,
      /^mc_eid$/i,
      /^mc_cid$/i,
      /^igshid$/i,
      /^_hsenc$/i,
      /^_hsmi$/i
    ];

    const keysToRemove = [];

    for (const key of parsed.searchParams.keys()) {
      // 1. Universal tracking parameters
      if (universalTrackers.some((re) => re.test(key))) {
        keysToRemove.push(key);
        continue;
      }

      // 2. Twitter-specific tracking parameters (s, t) on Twitter/X domains
      if (isTwitter && (key === 's' || key === 't')) {
        keysToRemove.push(key);
        continue;
      }

      // 3. Twitter share parameters on non-YouTube target URLs
      if (!isYouTube && (key === 'ref' || key === 's')) {
        keysToRemove.push(key);
        continue;
      }
    }

    for (const key of keysToRemove) {
      parsed.searchParams.delete(key);
    }

    return parsed.href;
  } catch {
    return rawUrl;
  }
}

/**
 * Opaque shorteners requiring background hop resolution before previewing.
 * Explicitly excludes youtu.be so official YouTube links load immediately.
 */
const OPAQUE_SHORTENER_DOMAINS = Object.freeze([
  't.co',
  'bit.ly',
  'bitly.com',
  'tinyurl.com',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'v.gd',
  'buff.ly',
  'rebrand.ly',
  'rb.gy',
  'shorturl.at',
  'cutt.ly',
  'lnkd.in',
  'amzn.to',
  'a.co',
  'fb.me',
  'instagr.am',
  'redd.it',
  't.ly',
  's.id',
  'tiny.cc',
  'bl.ink',
  'clck.ru',
  'short.io',
  'dub.sh',
  'dub.co',
  'qr.ae'
]);

const SHORTENER_SET = new Set(OPAQUE_SHORTENER_DOMAINS);

/**
 * Checks whether a hostname matches a curated opaque link shortener.
 * @param {string} hostname
 * @returns {boolean}
 */
function isShortenerHostname(hostname) {
  if (typeof hostname !== 'string' || !hostname.trim()) return false;
  const clean = hostname.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
  if (!clean) return false;
  if (SHORTENER_SET.has(clean)) return true;
  for (const domain of OPAQUE_SHORTENER_DOMAINS) {
    if (clean.endsWith('.' + domain)) return true;
  }
  return false;
}

/**
 * Checks whether a hostname is localhost, loopback, private LAN (RFC1918), or link-local.
 * Used to block SSRF redirects from public shorteners into private networks.
 * @param {string} hostname
 * @returns {boolean}
 */
function isPrivateOrLocalHost(hostname) {
  if (typeof hostname !== 'string' || !hostname.trim()) return false;
  const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!clean) return false;

  if (clean === 'localhost' || clean.endsWith('.localhost') || clean === '0.0.0.0' || clean === '::1') {
    return true;
  }

  if (clean.includes(':')) {
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(clean) || /^fe[89ab][0-9a-f]:/i.test(clean) || clean === '::') {
      return true;
    }
    const v4Mapped = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (v4Mapped) {
      return isPrivateOrLocalHost(v4Mapped[1]);
    }
    return false;
  }

  const ipv4Match = clean.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4Match) return false;
  const a = Number(ipv4Match[1]);
  const b = Number(ipv4Match[2]);
  const c = Number(ipv4Match[3]);
  const d = Number(ipv4Match[4]);
  if ([a, b, c, d].some((n) => n < 0 || n > 255)) return false;

  return a === 127 || a === 10 || (a === 192 && b === 168) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || a === 0;
}

/**
 * Unwraps synchronous query-parameter redirect wrappers.
 * @param {string} rawUrl
 * @returns {string|null}
 */
function unwrapQueryRedirector(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') return null;

  const sanitize = (cand) => {
    if (typeof cand !== 'string' || !cand.trim()) return null;
    try {
      const p = new URL(cand.trim());
      return (p.protocol === 'http:' || p.protocol === 'https:') ? p.href : null;
    } catch {
      return null;
    }
  };

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.toLowerCase();

  if (host === 'l.facebook.com' || host === 'lm.facebook.com' || host === 'l.instagram.com') {
    return sanitize(parsed.searchParams.get('u'));
  }
  if ((host === 'google.com' || host === 'www.google.com') && pathname === '/url') {
    return sanitize(parsed.searchParams.get('q') || parsed.searchParams.get('url'));
  }
  if (host === 'out.reddit.com') {
    return sanitize(parsed.searchParams.get('url'));
  }
  if (host === 'safelinks.protection.outlook.com' || host.endsWith('.safelinks.protection.outlook.com')) {
    return sanitize(parsed.searchParams.get('url'));
  }
  if (host === 'urldefense.proofpoint.com' || host === 'urldefense.com' || host.endsWith('.urldefense.com')) {
    const u = parsed.searchParams.get('u');
    if (u) {
      const v3Match = u.trim().match(/^__(https?:\/\/.+?)__;!/i);
      if (v3Match && v3Match[1]) return sanitize(v3Match[1]);
      try {
        return sanitize(decodeURIComponent(u.trim().replace(/_/g, '/').replace(/-/g, '%')));
      } catch {
        return sanitize(u.trim().replace(/_/g, '/').replace(/-/g, '%'));
      }
    }
    const v3PathMatch = parsed.href.match(/\/v3\/__(https?:\/\/.+?)__;!/i);
    if (v3PathMatch && v3PathMatch[1]) return sanitize(v3PathMatch[1]);
    return null;
  }
  return null;
}

/**
 * Resolves a shortened or forwarder URL to its canonical destination while tracing hops.
 * Enforces a bounded 5-hop cap, 2.5s timeout, strict http/https validation, and SSRF protection.
 * @param {string} rawUrl
 * @param {chrome.runtime.MessageSender} [sender]
 * @returns {Promise<{ resolvedUrl: string, hops: string[], wasUnwrapped: boolean, blockedSsrf: boolean }>}
 */
async function resolveRedirectUrlDetailed(rawUrl, sender) {
  const sanitized = validateAndSanitizeUrl(rawUrl, sender);
  let current = sanitized;
  const hops = [sanitized];
  let wasUnwrapped = false;
  let blockedSsrf = false;

  // 1. Synchronous query-parameter unwrapper check
  const syncUnwrapped = unwrapQueryRedirector(current);
  if (syncUnwrapped) {
    try {
      const curHost = new URL(current).hostname;
      const nextValidated = validateAndSanitizeUrl(syncUnwrapped, { url: current });
      const nextHost = new URL(nextValidated).hostname;
      if (!isPrivateOrLocalHost(curHost) && isPrivateOrLocalHost(nextHost)) {
        blockedSsrf = true;
        return {
          resolvedUrl: stripTrackingParameters(current),
          hops,
          wasUnwrapped,
          blockedSsrf
        };
      }
      if (nextValidated !== current) {
        current = nextValidated;
        hops.push(current);
        wasUnwrapped = true;
      }
    } catch {}
  }

  // 2. If current host is not an opaque shortener, return cleaned URL directly
  try {
    const parsed = new URL(current);
    if (!isShortenerHostname(parsed.hostname)) {
      return {
        resolvedUrl: stripTrackingParameters(current),
        hops,
        wasUnwrapped,
        blockedSsrf
      };
    }
  } catch {
    return {
      resolvedUrl: stripTrackingParameters(current),
      hops,
      wasUnwrapped,
      blockedSsrf
    };
  }

  if (typeof fetch !== 'function') {
    return {
      resolvedUrl: stripTrackingParameters(current),
      hops,
      wasUnwrapped,
      blockedSsrf
    };
  }

  let controller = null;
  let timer = null;
  let signal = undefined;
  if (typeof AbortController === 'function') {
    controller = new AbortController();
    signal = controller.signal;
    timer = setTimeout(() => {
      try { controller.abort(); } catch {}
    }, 2500);
  }

  const MAX_HOPS = 5;
  const seenUrls = new Set([current]);

  const tryAcceptNextHop = (candidateUrl) => {
    const validated = validateAndSanitizeUrl(candidateUrl, { url: current });
    const currentHost = new URL(current).hostname;
    const nextHost = new URL(validated).hostname;
    if (!isPrivateOrLocalHost(currentHost) && isPrivateOrLocalHost(nextHost)) {
      blockedSsrf = true;
      return { ok: false, ssrf: true };
    }
    return { ok: true, url: validated, nextHost, currentHost };
  };

  try {
    for (let step = 0; step < MAX_HOPS; step++) {
      const response = await fetch(current, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        },
        signal
      });

      const status = typeof response.status === 'number' ? response.status : 200;

      // A. Explicit 3xx Location header
      if (status >= 300 && status < 400 && response.headers && typeof response.headers.get === 'function') {
        const loc = response.headers.get('location');
        if (loc && loc.trim()) {
          try {
            const hopRes = tryAcceptNextHop(loc.trim());
            if (hopRes.ssrf) break;
            if (hopRes.ok && !seenUrls.has(hopRes.url)) {
              seenUrls.add(hopRes.url);
              current = hopRes.url;
              hops.push(current);
              wasUnwrapped = true;
              if (!isShortenerHostname(hopRes.nextHost)) {
                break;
              }
              continue;
            }
          } catch {
            break;
          }
        }
        break;
      }

      // B. Auto-followed or mocked response.url leaving current URL
      if (response.url && response.url !== current) {
        try {
          const hopRes = tryAcceptNextHop(response.url);
          if (hopRes.ssrf) break;
          if (hopRes.ok && hopRes.nextHost.toLowerCase() !== hopRes.currentHost.toLowerCase()) {
            if (!seenUrls.has(hopRes.url)) {
              seenUrls.add(hopRes.url);
              current = hopRes.url;
              hops.push(current);
              wasUnwrapped = true;
            }
            if (!isShortenerHostname(hopRes.nextHost)) {
              break;
            }
            continue;
          }
        } catch {}
      }

      // C. HTML meta-refresh or location.replace / location.href
      if (typeof response.text === 'function') {
        const rawBody = await response.text();
        const body = typeof rawBody === 'string' ? rawBody.slice(0, 65536) : '';

        let extracted = null;
        const metaMatch = body.match(/<meta[^>]*http-equiv=["']?refresh["']?[^>]*content=["']?[0-9]*;\s*URL=([^"'>\s]+)["']?/i);
        if (metaMatch && metaMatch[1]) {
          extracted = metaMatch[1].trim().replace(/\\(['"/])/g, '$1');
        } else {
          const jsMatch = body.match(/location\.(?:replace|href)\s*\(?\s*["']([^"']+)["']\s*\)?/i);
          if (jsMatch && jsMatch[1]) {
            extracted = jsMatch[1].trim().replace(/\\(['"/])/g, '$1');
          }
        }

        if (extracted) {
          try {
            const hopRes = tryAcceptNextHop(extracted);
            if (hopRes.ssrf) break;
            if (hopRes.ok && !seenUrls.has(hopRes.url)) {
              seenUrls.add(hopRes.url);
              current = hopRes.url;
              hops.push(current);
              wasUnwrapped = true;
              if (!isShortenerHostname(hopRes.nextHost)) {
                break;
              }
              continue;
            }
          } catch {
            break;
          }
        }
      }

      break;
    }
  } catch {
    // Graceful fallback to last validated URL
  } finally {
    if (timer) clearTimeout(timer);
  }

  return {
    resolvedUrl: stripTrackingParameters(current),
    hops,
    wasUnwrapped,
    blockedSsrf
  };
}

/**
 * Resolves a redirect or forwarder URL (such as t.co, bit.ly, tinyurl.com) to its canonical destination string.
 * @param {string} rawUrl
 * @param {chrome.runtime.MessageSender} [sender]
 * @returns {Promise<string>}
 */
async function resolveRedirectUrl(rawUrl, sender) {
  const detail = await resolveRedirectUrlDetailed(rawUrl, sender);
  return detail.resolvedUrl;
}

/* ==========================================================================
   Peek-Scoped MV3 DeclarativeNetRequest Session Ad & Tracker Shield
   ========================================================================== */

const SESSION_RULE_ID_BASE = 10000;
const SESSION_RULES_PER_TAB = 4;

const AD_NETWORK_DOMAINS = Object.freeze([
  'doubleclick.net', 'googlesyndication.com', 'googleadservices.com', 'googletagservices.com',
  'adnxs.com', 'taboola.com', 'outbrain.com', 'criteo.com', 'criteo.net', 'pubmatic.com',
  'rubiconproject.com', 'openx.net', 'casalemedia.com', 'amazon-adsystem.com', 'adsrvr.org',
  'adform.net', 'media.net', 'mgid.com', 'revcontent.com', 'zemanta.com', 'sharethrough.com',
  'triplelift.com', 'indexww.com', '33across.com', 'bidswitch.net', 'moatads.com',
  'doubleverify.com', 'adsafeprotected.com', 'advertising.com', 'adroll.com', 'adcolony.com',
  'applovin.com', 'yieldmo.com', 'teads.tv', 'smartadserver.com', 'sovrn.com', 'lijit.com',
  'gumgum.com', 'kargo.com', 'nativo.com', 'spotxchange.com', 'springserve.com', 'turn.com',
  'tapad.com', 'mathtag.com', 'agkn.com', 'rfihub.com', 'flashtalking.com', 'serving-sys.com',
  '2mdn.net', 'admob.com', 'buysellads.com', 'carbonads.com', 'ethicalads.io', 'infolinks.com',
  'kontera.com', 'mediavine.com', 'adthrive.com', 'raptive.com', 'ezoic.net', 'ezojs.com',
  'nitro-ads.com', 'freestar.com', 'snigelweb.com', 'playwire.com', 'venatusmedia.com',
  'primis.tech', 'connatix.com', 'jwpltx.com', 'adition.com', 'adzerk.net', 'appnexus.com',
  'betweendigital.com', 'bluecava.com', 'contextweb.com', 'conversantmedia.com', 'districtm.io',
  'emxdgt.com', 'e-planning.net', 'fastclick.net', 'fyber.com', 'innovid.com', 'lkqd.net',
  'loopme.com', 'mobileadtrading.com', 'onetag-sys.com', 'playground.xyz', 'rhythmone.com',
  'richaudience.com', 'seedtag.com', 'simpli.fi', 'sonobi.com', 'stickyadstv.com',
  'tremorhub.com', 'tribalfusion.com', 'undertone.com', 'unrulymedia.com', 'videoamp.com',
  'vungle.com', 'yahoo.net', 'yldbt.com', 'zedo.com'
]);

const TRACKER_ANALYTICS_DOMAINS = Object.freeze([
  'google-analytics.com', 'googletagmanager.com', 'scorecardresearch.com', 'quantserve.com',
  'hotjar.com', 'hotjar.io', 'fullstory.com', 'mixpanel.com', 'segment.io', 'segment.com',
  'amplitude.com', 'clarity.ms', 'connect.facebook.net', 'pixel.facebook.com', 'ads-twitter.com',
  'analytics.twitter.com', 'analytics.tiktok.com', 'chartbeat.com', 'chartbeat.net',
  'newrelic.com', 'nr-data.net', 'mouseflow.com', 'crazyegg.com', 'luckyorange.com',
  'heapanalytics.com', 'omtrdc.net', 'demdex.net', 'krxd.net', 'bluekai.com', 'rlcdn.com',
  'branch.io', 'appsflyer.com', 'adjust.com', 'kochava.com', 'singular.net', 'bugsnag.com',
  'logrocket.io', 'logrocket.com', 'pendo.io', 'intercom.io', 'drift.com', 'hs-analytics.net',
  'hs-scripts.com', 'hsforms.net', 'js.hs-banner.com', 'marketo.net', 'mktoresp.com',
  'pardot.com', 'kissmetrics.com', 'optimizely.com', 'vwo.com', 'visualwebsiteoptimizer.com',
  'bat.bing.com', 'snap.licdn.com', 'px.ads.linkedin.com', 'ct.pinterest.com', 'sc-static.net',
  'tr.snapchat.com', 'alb.reddit.com', 'events.redditmedia.com', 'parsely.com', 'permutive.com',
  'permutive.app', 'piano.io', 'tinypass.com', 'sail-horizon.com', 'bounceexchange.com',
  'bouncex.net', 'attn.tv', 'klaviyo.com', 'braze.com', 'onesignal.com', 'pushwoosh.com',
  'addthis.com', 'sharethis.com', 'bizographics.com', 'clicktale.net', 'contentsquare.net',
  'cpx.to', 'crwdcntrl.net', 'dotomi.com', 'everesttech.net', 'exelator.com', 'eyeota.net',
  'footprintdns.com', 'imrworldwide.com', 'intentiq.com', 'liadm.com', 'lotame.com', 'mxpnl.com',
  'narrativ.com', 'outbrainimg.com', 'quantcount.com'
]);

const POPUNDER_AND_NAG_DOMAINS = Object.freeze([
  'popads.net', 'popcash.net', 'propellerads.com', 'exoclick.com', 'juicyads.com', 'adcash.com',
  'hilltopads.net', 'clickadu.com', 'onclickalgo.com', 'trafficjunky.net', 'trafficstars.com',
  'ero-advertising.com', 'plugrush.com', 'popunderjs.com', 'pushame.com', 'notifpush.com',
  'cookielaw.org', 'cdn.cookielaw.org', 'onetrust.com', 'cookiebot.com', 'consent.cookiebot.com',
  'consensu.org', 'quantcast.mgr.consensu.org', 'trustarc.com', 'consent.trustarc.com',
  'didomi.io', 'sdk.privacy-center.org', 'osano.com', 'cmp.osano.com', 'sourcepoint.com',
  'sp-prod.net', 'usercentrics.eu', 'app.usercentrics.eu', 'termly.io', 'iubenda.com',
  'cdn.iubenda.com', 'cookieyes.com', 'cdn-cookieyes.com', 'complianz.io', 'evidon.com',
  'betrad.com', 'transcend.io', 'civicuk.com', 'axeptio.eu', 'ketch.com', 'admiral.com',
  'getadmiral.com', 'blockthrough.com'
]);

const YOUTUBE_MEDIA_PROTECTED_DOMAINS = Object.freeze([
  'youtube.com', 'youtube-nocookie.com', 'youtu.be',
  'googlevideo.com', 'ytimg.com', 'accounts.google.com'
]);

function getTabSessionRuleIds(tabId) {
  if (typeof tabId !== 'number' || !Number.isFinite(tabId) || tabId < 0) return [];
  const slot = Math.abs(Math.floor(tabId)) % 1000;
  const base = SESSION_RULE_ID_BASE + (slot * SESSION_RULES_PER_TAB);
  return [base, base + 1, base + 2, base + 3];
}

function buildPeekSessionRules(tabId, previewDomain) {
  if (typeof tabId !== 'number' || !Number.isFinite(tabId) || tabId < 0) return [];
  if (typeof previewDomain !== 'string' || !previewDomain.trim()) return [];
  const cleanDomain = previewDomain.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
  if (!cleanDomain || !/^[a-z0-9.-]+$/.test(cleanDomain)) return [];

  const ruleIds = getTabSessionRuleIds(tabId);
  const isYt = cleanDomain === 'youtube.com' || cleanDomain.endsWith('.youtube.com') ||
    cleanDomain === 'youtu.be' || cleanDomain === 'youtube-nocookie.com';

  const filterList = (list) => list.filter((d) => {
    if (d === cleanDomain || cleanDomain.endsWith('.' + d)) return false;
    if (isYt && YOUTUBE_MEDIA_PROTECTED_DOMAINS.includes(d)) return false;
    return true;
  });

  const ads = filterList(AD_NETWORK_DOMAINS);
  const trackers = filterList(TRACKER_ANALYTICS_DOMAINS);
  const popNags = filterList(POPUNDER_AND_NAG_DOMAINS);

  const rules = [];
  if (ads.length > 0) {
    rules.push({
      id: ruleIds[0],
      priority: 10,
      action: { type: 'block' },
      condition: {
        tabIds: [tabId],
        initiatorDomains: [cleanDomain],
        requestDomains: ads,
        domainType: 'thirdParty',
        resourceTypes: ['script', 'image', 'sub_frame', 'xmlhttprequest', 'ping', 'media', 'font', 'stylesheet', 'other']
      }
    });
  }
  if (trackers.length > 0) {
    rules.push({
      id: ruleIds[1],
      priority: 10,
      action: { type: 'block' },
      condition: {
        tabIds: [tabId],
        initiatorDomains: [cleanDomain],
        requestDomains: trackers,
        domainType: 'thirdParty',
        resourceTypes: ['script', 'image', 'xmlhttprequest', 'ping', 'sub_frame', 'other']
      }
    });
  }
  if (popNags.length > 0) {
    rules.push({
      id: ruleIds[2],
      priority: 10,
      action: { type: 'block' },
      condition: {
        tabIds: [tabId],
        initiatorDomains: [cleanDomain],
        requestDomains: popNags,
        domainType: 'thirdParty',
        resourceTypes: ['script', 'sub_frame', 'xmlhttprequest', 'stylesheet', 'other']
      }
    });
  }
  return rules;
}

/**
 * Installs ephemeral peek-scoped DNR session rules for a given tab and preview domain.
 * @param {number} tabId
 * @param {string} previewDomain
 * @returns {Promise<{ ruleCount: number, ruleIds: number[] }>}
 */
async function applyPeekSessionRules(tabId, previewDomain) {
  const removeRuleIds = getTabSessionRuleIds(tabId);
  const addRules = buildPeekSessionRules(tabId, previewDomain);
  if (removeRuleIds.length === 0) return { ruleCount: 0, ruleIds: [] };

  if (typeof chrome !== 'undefined' && chrome.declarativeNetRequest?.updateSessionRules) {
    try {
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules });
    } catch (err) {
      console.warn('[Peek Wave] updateSessionRules error:', err);
      return { ruleCount: 0, ruleIds: [] };
    }
  }
  return { ruleCount: addRules.length, ruleIds: addRules.map((r) => r.id) };
}

/**
 * Removes all ephemeral peek-scoped DNR session rules owned by a tabId.
 * @param {number} tabId
 * @returns {Promise<void>}
 */
async function clearPeekSessionRules(tabId) {
  const removeRuleIds = getTabSessionRuleIds(tabId);
  if (removeRuleIds.length === 0) return;

  if (typeof chrome !== 'undefined' && chrome.declarativeNetRequest?.updateSessionRules) {
    try {
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules: [] });
    } catch {}
  }
}

/**
 * Sweeps all Peek Wave session rules across all tabs (used on startup/install/disable).
 * @returns {Promise<void>}
 */
async function clearAllPeekSessionRules() {
  if (typeof chrome === 'undefined' || !chrome.declarativeNetRequest?.updateSessionRules) return;
  try {
    let removeRuleIds = [];
    if (typeof chrome.declarativeNetRequest.getSessionRules === 'function') {
      const existing = await chrome.declarativeNetRequest.getSessionRules();
      if (Array.isArray(existing)) {
        removeRuleIds = existing
          .map((r) => r?.id)
          .filter((id) => typeof id === 'number' && id >= SESSION_RULE_ID_BASE && id < SESSION_RULE_ID_BASE + (1000 * SESSION_RULES_PER_TAB));
      }
    }
    if (removeRuleIds.length > 0) {
      await chrome.declarativeNetRequest.updateSessionRules({ removeRuleIds, addRules: [] });
    }
  } catch {}
}

// Proactively clear framing caches on background initialization
clearFramingCaches().catch(() => {});

/* ==========================================================================
   Context Menu Integration (Right-Click "Peek link with Peek Wave")
   ========================================================================== */

const CONTEXT_MENU_ID = 'peek-wave-preview-link';

/**
 * Clears existing extension context menu items defensively across callback/Promise runtimes.
 * @returns {Promise<void>}
 */
function clearContextMenus() {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.contextMenus?.removeAll) {
      return resolve();
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      void chrome.runtime?.lastError;
      resolve();
    };
    try {
      const res = chrome.contextMenus.removeAll(finish);
      if (res && typeof res.then === 'function') {
        res.then(finish).catch(finish);
      }
    } catch {
      finish();
    }
  });
}

/**
 * Synchronizes the "Peek link with Peek Wave" link context menu item with user preferences.
 * @returns {Promise<{ registered: boolean }>}
 */
async function syncContextMenu() {
  if (typeof chrome === 'undefined' || !chrome.contextMenus) {
    return { registered: false };
  }

  const settings = await readStorage(['enabled', 'contextMenuEnabled']);
  const isEnabled = settings.enabled !== false;
  const isMenuEnabled = settings.contextMenuEnabled !== false;

  await clearContextMenus();

  if (!isEnabled || !isMenuEnabled || typeof chrome.contextMenus.create !== 'function') {
    return { registered: false };
  }

  try {
    chrome.contextMenus.create(
      {
        id: CONTEXT_MENU_ID,
        title: 'Peek link with Peek Wave',
        contexts: ['link']
      },
      () => {
        void chrome.runtime?.lastError;
      }
    );
    return { registered: true };
  } catch {
    return { registered: false };
  }
}

/**
 * Handles clicks on the Peek Wave link context menu item and dispatches PEEK_FROM_CONTEXT_MENU
 * to the active tab after strict http/https URL validation.
 * @param {object} info
 * @param {object} tab
 * @returns {{ dispatched: boolean, tabId?: number, url?: string, error?: string }}
 */
function handleContextMenuClick(info, tab) {
  if (!info || info.menuItemId !== CONTEXT_MENU_ID || typeof info.linkUrl !== 'string') {
    return { dispatched: false };
  }
  if (!tab || typeof tab.id !== 'number' || tab.id < 0) {
    return { dispatched: false };
  }

  let sanitizedUrl;
  try {
    sanitizedUrl = validateAndSanitizeUrl(info.linkUrl, { tab });
  } catch (err) {
    return { dispatched: false, error: err.message || String(err) };
  }

  if (typeof chrome !== 'undefined' && chrome.tabs && typeof chrome.tabs.sendMessage === 'function') {
    try {
      const res = chrome.tabs.sendMessage(
        tab.id,
        { action: 'PEEK_FROM_CONTEXT_MENU', url: sanitizedUrl },
        () => {
          void chrome.runtime?.lastError;
        }
      );
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
      return { dispatched: true, tabId: tab.id, url: sanitizedUrl };
    } catch (err) {
      return { dispatched: false, error: err.message || String(err) };
    }
  }

  return { dispatched: false };
}

/* ==========================================================================
   Top-Level Synchronous Event Listeners
   ========================================================================== */

if (typeof chrome !== 'undefined' && chrome.runtime?.onInstalled) {
  /**
   * Service Worker Installation / Update lifecycle listener.
   */
  chrome.runtime.onInstalled.addListener(async (details) => {
    console.log(`[Peek Wave] Service Worker installed/updated. Reason: ${details?.reason}`);
    await initializeStorageDefaults();
    await clearFramingCaches();
    await clearAllPeekSessionRules();
    await syncContextMenu();
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onStartup) {
  /**
   * Browser Startup lifecycle listener to clear SW caches before preview framing.
   */
  chrome.runtime.onStartup.addListener(async () => {
    await clearFramingCaches();
    await clearAllPeekSessionRules();
    await syncContextMenu();
  });
}

if (typeof chrome !== 'undefined' && chrome.contextMenus?.onClicked?.addListener) {
  chrome.contextMenus.onClicked.addListener((info, tab) => {
    handleContextMenuClick(info, tab);
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onMessage) {
  /**
   * Runtime Message Routing listener.
   */
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || typeof message !== 'object') {
      return false;
    }

    const action = message.action || message.type;

    // Handle OPEN_TAB action
    if (action === 'OPEN_TAB' || action === 'openTab') {
      handleOpenTab(message, sender)
        .then((result) => {
          sendResponse(result);
        })
        .catch((error) => {
          sendResponse({
            success: false,
            error: error.message || String(error)
          });
        });
      return true; // Keep message channel open for asynchronous sendResponse
    }

    // Handle health check PING
    if (action === 'PING' || action === 'ping') {
      sendResponse({
        success: true,
        status: 'PONG',
        timestamp: Date.now()
      });
      return false;
    }

    // Handle GET_SETTINGS request
    if (action === 'GET_SETTINGS' || action === 'getSettings') {
      readStorage([
        'enabled', 'modifierKey', 'modalSize', 'sizePreset', 'growAnimation',
        'theme', 'disabledSites', 'youtubeEmbedFallback',
        'securityShieldEnabled', 'adBlockInPeek', 'trustedSites',
        'triggerLongPress', 'longPressDelayMs', 'triggerDragLink',
        'triggerHoverModifier', 'contextMenuEnabled', 'defaultDockMode'
      ])
        .then((settings) => {
          const resolvedSettings = {
            theme: DEFAULT_SETTINGS.theme,
            disabledSites: [],
            youtubeEmbedFallback: DEFAULT_SETTINGS.youtubeEmbedFallback,
            securityShieldEnabled: DEFAULT_SETTINGS.securityShieldEnabled,
            adBlockInPeek: DEFAULT_SETTINGS.adBlockInPeek,
            trustedSites: [],
            triggerLongPress: DEFAULT_SETTINGS.triggerLongPress,
            longPressDelayMs: DEFAULT_SETTINGS.longPressDelayMs,
            triggerDragLink: DEFAULT_SETTINGS.triggerDragLink,
            triggerHoverModifier: DEFAULT_SETTINGS.triggerHoverModifier,
            contextMenuEnabled: DEFAULT_SETTINGS.contextMenuEnabled,
            defaultDockMode: DEFAULT_SETTINGS.defaultDockMode,
            ...settings
          };
          resolvedSettings.theme = normalizeTheme(resolvedSettings.theme || DEFAULT_SETTINGS.theme);
          resolvedSettings.disabledSites = normalizeDisabledSites(resolvedSettings.disabledSites);
          resolvedSettings.youtubeEmbedFallback = Boolean(resolvedSettings.youtubeEmbedFallback);
          resolvedSettings.securityShieldEnabled = resolvedSettings.securityShieldEnabled !== false;
          resolvedSettings.adBlockInPeek = resolvedSettings.adBlockInPeek !== false;
          resolvedSettings.trustedSites = normalizeTrustedSites(resolvedSettings.trustedSites);
          resolvedSettings.triggerLongPress = resolvedSettings.triggerLongPress !== false;
          resolvedSettings.longPressDelayMs = normalizeLongPressDelay(resolvedSettings.longPressDelayMs);
          resolvedSettings.triggerDragLink = resolvedSettings.triggerDragLink !== false;
          resolvedSettings.triggerHoverModifier = Boolean(resolvedSettings.triggerHoverModifier);
          resolvedSettings.contextMenuEnabled = resolvedSettings.contextMenuEnabled !== false;
          resolvedSettings.defaultDockMode = normalizeDockMode(resolvedSettings.defaultDockMode || DEFAULT_SETTINGS.defaultDockMode);
          sendResponse({ success: true, settings: resolvedSettings });
        })
        .catch((err) => {
          sendResponse({ success: false, error: err.message || String(err) });
        });
      return true;
    }

    // Handle CLEAR_PREVIEW_CACHE / PREPARE_PREVIEW action
    if (action === 'CLEAR_PREVIEW_CACHE' || action === 'PREPARE_PREVIEW' || action === 'clearPreviewCache') {
      clearFramingCaches()
        .then(() => {
          sendResponse({ success: true });
        })
        .catch((err) => {
          sendResponse({ success: false, error: err.message || String(err) });
        });
      return true;
    }

    // Handle RESOLVE_URL / resolveUrl / UNWRAP_URL action
    if (action === 'RESOLVE_URL' || action === 'resolveUrl' || action === 'UNWRAP_URL') {
      resolveRedirectUrlDetailed(message.url, sender)
        .then((detail) => {
          sendResponse({
            success: true,
            resolvedUrl: detail.resolvedUrl,
            hops: detail.hops,
            wasUnwrapped: detail.wasUnwrapped,
            blockedSsrf: detail.blockedSsrf
          });
        })
        .catch((err) => {
          sendResponse({ success: false, error: err.message || String(err), fallbackUrl: message.url });
        });
      return true;
    }

    // Handle PEEK_SHIELD_START / PEEK_SHIELD_STOP direct message fallback
    if (action === 'PEEK_SHIELD_START') {
      const tabId = typeof message.tabId === 'number' ? message.tabId : sender?.tab?.id;
      if (typeof tabId !== 'number' || tabId < 0) {
        sendResponse({ success: false, armed: false });
        return false;
      }
      readStorage(['enabled', 'adBlockInPeek'])
        .then(async (settings) => {
          const isEnabled = settings.enabled !== false;
          const isAdBlock = message.force ? true : (settings.adBlockInPeek !== false);
          if (!isEnabled || !isAdBlock) {
            await clearPeekSessionRules(tabId);
            sendResponse({ success: true, armed: false, ruleCount: 0 });
            return;
          }
          const result = await applyPeekSessionRules(tabId, message.previewDomain);
          sendResponse({ success: true, armed: result.ruleCount > 0, ...result });
        })
        .catch((err) => {
          sendResponse({ success: false, armed: false, error: err.message || String(err) });
        });
      return true;
    }

    if (action === 'PEEK_SHIELD_STOP') {
      const tabId = typeof message.tabId === 'number' ? message.tabId : sender?.tab?.id;
      if (typeof tabId === 'number' && tabId >= 0) {
        clearPeekSessionRules(tabId)
          .then(() => sendResponse({ success: true }))
          .catch((err) => sendResponse({ success: false, error: err.message || String(err) }));
        return true;
      }
      sendResponse({ success: true });
      return false;
    }

    return false;
  });
}

if (typeof chrome !== 'undefined' && chrome.runtime?.onConnect?.addListener) {
  /**
   * Dedicated Peek Shield port listener for atomic peek-scoped ad-block session lifecycle.
   */
  chrome.runtime.onConnect.addListener((port) => {
    if (!port || port.name !== 'peek-wave-shield') return;
    const portTabId = typeof port.sender?.tab?.id === 'number' ? port.sender.tab.id : null;

    if (port.onMessage && typeof port.onMessage.addListener === 'function') {
      port.onMessage.addListener(async (msg) => {
        if (!msg || typeof msg !== 'object') return;
        const tabId = typeof msg.tabId === 'number' ? msg.tabId : portTabId;
        if (msg.action === 'PEEK_SHIELD_START') {
          if (typeof tabId !== 'number' || tabId < 0) {
            try { port.postMessage({ success: false, armed: false }); } catch {}
            return;
          }
          try {
            const settings = await readStorage(['enabled', 'adBlockInPeek']);
            const isEnabled = settings.enabled !== false;
            const isAdBlock = msg.force ? true : (settings.adBlockInPeek !== false);
            if (!isEnabled || !isAdBlock) {
              await clearPeekSessionRules(tabId);
              try { port.postMessage({ success: true, armed: false, ruleCount: 0 }); } catch {}
              return;
            }
            const result = await applyPeekSessionRules(tabId, msg.previewDomain);
            try { port.postMessage({ success: true, armed: result.ruleCount > 0, ...result }); } catch {}
          } catch {
            try { port.postMessage({ success: false, armed: false }); } catch {}
          }
        } else if (msg.action === 'PEEK_SHIELD_STOP') {
          if (typeof tabId === 'number' && tabId >= 0) {
            await clearPeekSessionRules(tabId);
          }
        }
      });
    }

    if (port.onDisconnect && typeof port.onDisconnect.addListener === 'function') {
      port.onDisconnect.addListener(() => {
        if (typeof portTabId === 'number' && portTabId >= 0) {
          clearPeekSessionRules(portTabId).catch(() => {});
        }
      });
    }
  });
}

if (typeof chrome !== 'undefined' && chrome.tabs?.onRemoved?.addListener) {
  chrome.tabs.onRemoved.addListener((tabId) => {
    clearPeekSessionRules(tabId).catch(() => {});
  });
}

if (typeof chrome !== 'undefined' && chrome.tabs?.onUpdated?.addListener) {
  chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo && changeInfo.url) {
      clearPeekSessionRules(tabId).catch(() => {});
    }
  });
}

if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
  /**
   * Storage change listener to synchronize DeclarativeNetRequest ruleset when enabled toggle changes.
   */
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.enabled && chrome.declarativeNetRequest?.updateEnabledRulesets) {
      const isEnabled = Boolean(changes.enabled.newValue);
      const rulesetId = 'subframe_headers';

      chrome.declarativeNetRequest.updateEnabledRulesets({
        enableRulesetIds: isEnabled ? [rulesetId] : [],
        disableRulesetIds: isEnabled ? [] : [rulesetId]
      }).catch((err) => {
        console.warn('[Peek Wave] Failed to update declarative ruleset state:', err);
      });
      if (!isEnabled) {
        clearAllPeekSessionRules().catch(() => {});
      }
    }
    if (changes.adBlockInPeek && changes.adBlockInPeek.newValue === false) {
      clearAllPeekSessionRules().catch(() => {});
    }
    if (changes.enabled || changes.contextMenuEnabled) {
      syncContextMenu().catch(() => {});
    }
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_SETTINGS,
    CONTEXT_MENU_ID,
    VALID_DOCK_MODES,
    OPAQUE_SHORTENER_DOMAINS,
    AD_NETWORK_DOMAINS,
    TRACKER_ANALYTICS_DOMAINS,
    POPUNDER_AND_NAG_DOMAINS,
    YOUTUBE_MEDIA_PROTECTED_DOMAINS,
    normalizeTheme,
    normalizeHostname,
    normalizeDisabledSites,
    normalizeTrustedSites,
    normalizeDockMode,
    normalizeLongPressDelay,
    isShortenerHostname,
    isPrivateOrLocalHost,
    unwrapQueryRedirector,
    getStorageArea,
    readStorage,
    writeStorage,
    initializeStorageDefaults,
    validateAndSanitizeUrl,
    createTab,
    handleOpenTab,
    clearFramingCaches,
    resolveRedirectUrlDetailed,
    resolveRedirectUrl,
    stripTrackingParameters,
    getTabSessionRuleIds,
    buildPeekSessionRules,
    applyPeekSessionRules,
    clearPeekSessionRules,
    clearAllPeekSessionRules,
    syncContextMenu,
    handleContextMenuClick
  };
}
