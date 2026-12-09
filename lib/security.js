/**
 * Peek Wave — Local Link Security & Universal Unshortener Engine (lib/security.js)
 *
 * 100% local, zero-latency (<1ms), zero-dependency security inspection:
 * - Zero external API calls, zero telemetry, zero browser history leakage.
 * - Synchronous 0ms query-parameter redirector unwrapping (Facebook, Instagram, Google, Reddit, Outlook, Proofpoint).
 * - Curated opaque shortener registry (explicitly exempting youtu.be).
 * - 8 deterministic heuristic detectors (IDN/homograph, userinfo @ spoofing, public raw IP,
 *   brand impersonation/typosquatting, dangerous payloads/double extensions, anchor-text mismatch,
 *   insecure HTTP + auth escalation, suspicious TLD/structure + open redirects).
 * - Dual-environment UMD support for content script, Node test harnesses, and popup.
 */

(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else {
    const exports = factory();
    root.PeekWaveSecurity = exports;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  /**
   * Opaque link shorteners requiring background hop resolution before previewing.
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
   * High-abuse TLDs used in risk scoring when paired with lure/auth signals or deep subdomains.
   */
  const HIGH_ABUSE_TLDS = new Set([
    'tk', 'ml', 'ga', 'cf', 'gq',
    'zip', 'mov', 'top', 'xyz', 'click',
    'loan', 'work', 'cam', 'rest', 'icu',
    'buzz', 'surf', 'cfd', 'sbs'
  ]);

  /**
   * Dangerous executable/script file extensions (rejected from silent iframe loading).
   */
  const DANGEROUS_EXTENSIONS = Object.freeze([
    '.exe', '.msi', '.bat', '.cmd', '.scr', '.vbs', '.vbe', '.ps1',
    '.hta', '.apk', '.dmg', '.iso', '.lnk', '.jar', '.pif', '.reg',
    '.msc', '.cpl', '.wsf', '.jse', '.com'
  ]);

  /**
   * Common multi-label public suffixes for accurate lightweight eTLD+1 extraction.
   */
  const MULTI_PART_SUFFIXES = new Set([
    'co.uk', 'org.uk', 'gov.uk', 'ac.uk', 'me.uk', 'net.uk',
    'com.au', 'net.au', 'org.au', 'edu.au',
    'co.jp', 'ne.jp', 'or.jp', 'ac.jp',
    'com.br', 'net.br', 'org.br',
    'co.in', 'net.in', 'org.in', 'firm.in',
    'com.mx', 'co.nz', 'com.sg', 'co.za', 'com.tr', 'com.cn',
    'com.tw', 'com.hk', 'co.kr', 'com.ar', 'com.co', 'com.pl',
    'github.io', 'gitlab.io', 'pages.dev', 'workers.dev', 'vercel.app', 'netlify.app'
  ]);

  /**
   * Top high-value phishing target brands mapped to official registrable domains.
   */
  const PROTECTED_BRANDS = Object.freeze({
    google: ['google.com', 'googleapis.com', 'gstatic.com', 'googleusercontent.com', 'youtube.com', 'gmail.com', 'withgoogle.com'],
    apple: ['apple.com', 'icloud.com', 'mzstatic.com'],
    icloud: ['icloud.com', 'apple.com'],
    microsoft: ['microsoft.com', 'live.com', 'outlook.com', 'office.com', 'office365.com', 'azure.com', 'msn.com', 'microsoftonline.com', 'xbox.com'],
    paypal: ['paypal.com', 'paypalobjects.com'],
    amazon: ['amazon.com', 'amazon.co.uk', 'amazon.de', 'amazon.ca', 'amazon.in', 'amazon.co.jp', 'amazon.fr', 'aws.amazon.com', 'media-amazon.com'],
    github: ['github.com', 'github.io', 'githubusercontent.com', 'githubassets.com'],
    stripe: ['stripe.com', 'stripe.network'],
    netflix: ['netflix.com', 'nflxext.com'],
    coinbase: ['coinbase.com'],
    binance: ['binance.com', 'binance.us'],
    metamask: ['metamask.io'],
    discord: ['discord.com', 'discordapp.com', 'discord.gg'],
    steam: ['steampowered.com', 'steamcommunity.com', 'steamstatic.com'],
    chase: ['chase.com', 'jpmorganchase.com'],
    bankofamerica: ['bankofamerica.com', 'bofa.com'],
    wellsfargo: ['wellsfargo.com'],
    dhl: ['dhl.com'],
    fedex: ['fedex.com'],
    usps: ['usps.com'],
    dropbox: ['dropbox.com', 'dropboxusercontent.com'],
    openai: ['openai.com', 'chatgpt.com'],
    anthropic: ['anthropic.com', 'claude.ai'],
    linkedin: ['linkedin.com', 'licdn.com'],
    instagram: ['instagram.com', 'cdninstagram.com'],
    facebook: ['facebook.com', 'fb.com', 'fbcdn.net', 'messenger.com'],
    whatsapp: ['whatsapp.com', 'whatsapp.net'],
    slack: ['slack.com', 'slack-edge.com'],
    notion: ['notion.so', 'notion.site', 'notion.com'],
    figma: ['figma.com'],
    cloudflare: ['cloudflare.com', 'cloudflareinsights.com'],
    adobe: ['adobe.com', 'adobe.io', 'behance.net'],
    spotify: ['spotify.com', 'scdn.co'],
    uber: ['uber.com'],
    airbnb: ['airbnb.com'],
    ebay: ['ebay.com', 'ebay.co.uk', 'ebay.de'],
    etsy: ['etsy.com'],
    shopify: ['shopify.com', 'myshopify.com'],
    okta: ['okta.com'],
    docusign: ['docusign.com', 'docusign.net'],
    intuit: ['intuit.com', 'turbotax.intuit.com', 'quickbooks.intuit.com'],
    reddit: ['reddit.com', 'redditmedia.com', 'redd.it'],
    twitter: ['twitter.com', 'x.com', 'twimg.com']
  });

  const LURE_TOKENS = [
    'login', 'log-in', 'signin', 'sign-in', 'verify', 'verification',
    'secure', 'security', 'account', 'update', 'billing', 'wallet',
    'confirm', 'unlock', 'recover', 'recovery', 'password', 'auth',
    'support', 'portal', 'alert', 'suspended', 'invoice', 'checkout', 'payment'
  ];

  const OPEN_REDIRECT_PARAMS = new Set([
    'redirect', 'redirect_uri', 'redirect_url', 'redir', 'next',
    'continue', 'url', 'dest', 'destination', 'target', 'goto', 'return', 'return_to', 'returnurl'
  ]);

  const NON_HOST_EXTENSIONS = new Set([
    'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'py', 'rb', 'go', 'rs',
    'css', 'scss', 'html', 'htm', 'json', 'xml', 'yaml', 'yml', 'md',
    'txt', 'csv', 'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg',
    'mp4', 'webm', 'mp3', 'wav', 'zip', 'tar', 'gz'
  ]);

  /**
   * Normalizes a URL or hostname into a canonical lowercase hostname without leading 'www.'.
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
   * Normalizes an array of trusted site hostnames/URLs (deduplicated, capped at 200).
   * @param {Array<string>} sites
   * @returns {string[]}
   */
  function normalizeTrustedSites(sites) {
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
   * Checks whether a given hostname or URL is present in trustedSites.
   * @param {string} hostnameOrUrl
   * @param {string[]} trustedSites
   * @returns {boolean}
   */
  function isTrustedSite(hostnameOrUrl, trustedSites) {
    const host = normalizeHostname(hostnameOrUrl);
    if (!host || !Array.isArray(trustedSites) || trustedSites.length === 0) {
      return false;
    }
    return trustedSites.some((s) => normalizeHostname(s) === host);
  }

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
   * Evaluates whether a URL points to a curated opaque link shortener.
   * @param {string} rawUrl
   * @returns {boolean}
   */
  function isShortenerUrl(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
    try {
      const parsed = new URL(rawUrl.trim());
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
      return isShortenerHostname(parsed.hostname);
    } catch {
      return false;
    }
  }

  /**
   * Checks whether a host is localhost, loopback, private LAN (RFC1918), or link-local.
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

    // IPv6 unique local (fc00::/7) or link-local (fe80::/10)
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

    if (a === 127) return true;
    if (a === 10) return true;
    if (a === 192 && b === 168) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 0) return true;

    return false;
  }

  /**
   * Detects whether a hostname is an explicit or obfuscated IP address (IPv4, IPv6, hex, octal, decimal).
   * @param {string} hostname
   * @returns {boolean}
   */
  function isIpAddressHost(hostname) {
    if (typeof hostname !== 'string' || !hostname.trim()) return false;
    const clean = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
    if (!clean) return false;

    if (clean.includes(':')) return true; // IPv6 literal
    if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(clean)) return true; // Standard IPv4
    if (/^0x[0-9a-f]+(?:\.0x[0-9a-f]+){0,3}$/i.test(clean)) return true; // Hex IP
    if (/^\d{8,12}$/.test(clean)) return true; // Single-integer DWORD IP (e.g. 2130706433)
    if (/^0\d+(?:\.0?\d+){3}$/.test(clean)) return true; // Octal IP notation
    return false;
  }

  /**
   * Lightweight eTLD+1 registrable domain extractor.
   * @param {string} hostname
   * @returns {string}
   */
  function getRegistrableDomain(hostname) {
    if (typeof hostname !== 'string' || !hostname.trim()) return '';
    const clean = hostname.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
    if (!clean) return '';
    if (isIpAddressHost(clean)) return clean;

    const parts = clean.split('.').filter(Boolean);
    if (parts.length <= 2) return clean;

    const lastTwo = parts.slice(-2).join('.');
    if (MULTI_PART_SUFFIXES.has(lastTwo) && parts.length >= 3) {
      return parts.slice(-3).join('.');
    }
    return lastTwo;
  }

  /**
   * Validates that a decoded URL string is strictly http: or https:.
   * @param {string} candidate
   * @returns {string|null}
   */
  function sanitizeHttpCandidate(candidate) {
    if (typeof candidate !== 'string' || !candidate.trim()) return null;
    try {
      const parsed = new URL(candidate.trim());
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.href;
      }
      return null;
    } catch {
      return null;
    }
  }

  /**
   * Decodes Proofpoint URLDefense v2/v3 encoded URL tokens safely.
   * @param {string} encoded
   * @returns {string|null}
   */
  function decodeProofpointUrl(encoded) {
    if (typeof encoded !== 'string' || !encoded.trim()) return null;
    let val = encoded.trim();
    // v3 format: __https://example.com/path__;!!...
    const v3Match = val.match(/^__(https?:\/\/.+?)__;!/i);
    if (v3Match && v3Match[1]) {
      return sanitizeHttpCandidate(v3Match[1]);
    }
    // v2 format replaces '/' with '_' and '%' with '-'
    try {
      val = val.replace(/_/g, '/').replace(/-/g, '%');
      const decoded = decodeURIComponent(val);
      return sanitizeHttpCandidate(decoded);
    } catch {
      return sanitizeHttpCandidate(val);
    }
  }

  /**
   * Synchronously unwraps known query-parameter redirect wrappers in 0ms.
   * Covers l.facebook.com, l.instagram.com, google.com/url, out.reddit.com,
   * Microsoft Outlook SafeLinks, and Proofpoint URLDefense.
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

    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (host === 'l.facebook.com' || host === 'lm.facebook.com' || host === 'l.instagram.com') {
      return sanitizeHttpCandidate(parsed.searchParams.get('u'));
    }

    if ((host === 'google.com' || host === 'www.google.com') && path === '/url') {
      return sanitizeHttpCandidate(parsed.searchParams.get('q') || parsed.searchParams.get('url'));
    }

    if (host === 'out.reddit.com') {
      return sanitizeHttpCandidate(parsed.searchParams.get('url'));
    }

    if (host === 'safelinks.protection.outlook.com' || host.endsWith('.safelinks.protection.outlook.com')) {
      return sanitizeHttpCandidate(parsed.searchParams.get('url'));
    }

    if (host === 'urldefense.proofpoint.com' || host === 'urldefense.com' || host.endsWith('.urldefense.com')) {
      const u = parsed.searchParams.get('u');
      if (u) return decodeProofpointUrl(u);
      const v3PathMatch = parsed.href.match(/\/v3\/__(https?:\/\/.+?)__;!/i);
      if (v3PathMatch && v3PathMatch[1]) {
        return sanitizeHttpCandidate(v3PathMatch[1]);
      }
      return null;
    }

    return null;
  }

  /**
   * Strips tracking and attribution parameters while returning metadata counts.
   * Strictly preserves functional YouTube parameters (v, t, list, index).
   * @param {string} rawUrl
   * @returns {{ url: string, removedCount: number, removedKeys: string[] }}
   */
  function stripTrackingParametersDetailed(rawUrl) {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return { url: rawUrl, removedCount: 0, removedKeys: [] };
    }

    try {
      const parsed = new URL(rawUrl);
      const host = parsed.hostname.toLowerCase();
      const isYouTube = host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
      const isTwitter = host === 'x.com' || host === 'twitter.com' || host.endsWith('.x.com') || host.endsWith('.twitter.com');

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
        if (universalTrackers.some((re) => re.test(key))) {
          keysToRemove.push(key);
          continue;
        }
        if (isTwitter && (key === 's' || key === 't')) {
          keysToRemove.push(key);
          continue;
        }
        if (!isYouTube && (key === 'ref' || key === 's')) {
          keysToRemove.push(key);
          continue;
        }
      }

      for (const key of keysToRemove) {
        parsed.searchParams.delete(key);
      }

      return {
        url: parsed.href,
        removedCount: keysToRemove.length,
        removedKeys: keysToRemove
      };
    } catch {
      return { url: rawUrl, removedCount: 0, removedKeys: [] };
    }
  }

  /**
   * Detects mixed scripts or Punycode IDN labels in host string.
   * @param {string} rawHost
   * @param {string} parsedHost
   * @returns {boolean}
   */
  function detectIdnOrHomograph(rawHost, parsedHost) {
    const lowerParsed = (parsedHost || '').toLowerCase();
    if (lowerParsed.split('.').some((label) => label.startsWith('xn--'))) {
      return true;
    }

    const hostCheck = rawHost || '';
    const hasNonAscii = /[^\x00-\x7F]/.test(hostCheck);
    if (!hasNonAscii) return false;

    const hasLatin = /[A-Za-z]/.test(hostCheck);
    const hasCyrillic = /[\u0400-\u04FF]/.test(hostCheck);
    const hasGreek = /[\u0370-\u03FF]/.test(hostCheck);
    if (hasLatin && (hasCyrillic || hasGreek)) {
      return true;
    }
    return hasCyrillic || hasGreek;
  }

  /**
   * Extracts raw host substring directly from URL before Punycode encoding.
   * @param {string} rawUrl
   * @returns {string}
   */
  function extractRawAuthorityHost(rawUrl) {
    if (typeof rawUrl !== 'string') return '';
    const match = rawUrl.trim().match(/^https?:\/\/([^/?#]+)/i);
    if (!match || !match[1]) return '';
    let authority = match[1];
    const atIdx = authority.lastIndexOf('@');
    if (atIdx !== -1) authority = authority.slice(atIdx + 1);
    if (authority.startsWith('[')) {
      const endBracket = authority.indexOf(']');
      return endBracket !== -1 ? authority.slice(0, endBracket + 1) : authority;
    }
    return authority.split(':')[0];
  }

  /**
   * Computes Levenshtein edit distance (bounded fast path for short strings).
   */
  function levenshtein(a, b) {
    if (a === b) return 0;
    const alen = a.length;
    const blen = b.length;
    if (Math.abs(alen - blen) > 2) return 99;
    const prev = new Array(blen + 1);
    const curr = new Array(blen + 1);
    for (let j = 0; j <= blen; j++) prev[j] = j;
    for (let i = 1; i <= alen; i++) {
      curr[0] = i;
      for (let j = 1; j <= blen; j++) {
        const cost = a[i - 1] === b[j - 1] ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= blen; j++) prev[j] = curr[j];
    }
    return prev[blen];
  }

  /**
   * Reduces homoglyph/leet substitutions into a canonical ASCII skeleton.
   */
  function toConfusableSkeleton(label) {
    return String(label || '')
      .toLowerCase()
      .replace(/rn/g, 'm')
      .replace(/vv/g, 'w')
      .replace(/cl/g, 'd')
      .replace(/0/g, 'o')
      .replace(/1/g, 'l')
      .replace(/3/g, 'e')
      .replace(/4/g, 'a')
      .replace(/5/g, 's')
      .replace(/7/g, 't')
      .replace(/8/g, 'b');
  }

  /**
   * Checks whether a hostname belongs to or is a subdomain of an official domain list.
   */
  function matchesOfficialDomains(hostname, officialList) {
    const clean = (hostname || '').toLowerCase().replace(/\.+$/, '');
    for (const official of officialList) {
      if (clean === official || clean.endsWith('.' + official)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Detects brand impersonation via subdomain spoofing, homoglyph typosquatting, or brand+lure hyphenation.
   */
  function detectBrandImpersonation(hostname, registrableDomain) {
    const regParts = registrableDomain.split('.');
    const sld = regParts[0] || '';
    const skeletonSld = toConfusableSkeleton(sld);
    const cleanHost = hostname.toLowerCase();
    const subdomainPrefix = cleanHost.length > registrableDomain.length
      ? cleanHost.slice(0, cleanHost.length - registrableDomain.length - 1)
      : '';

    const sldHasHyphen = sld.includes('-');
    const sldTokens = sld.split('-').filter(Boolean);
    const hasLureToken = sldTokens.some((tok) => LURE_TOKENS.includes(tok)) ||
      LURE_TOKENS.some((lure) => subdomainPrefix.includes(lure));

    for (const [brand, officialDomains] of Object.entries(PROTECTED_BRANDS)) {
      if (matchesOfficialDomains(cleanHost, officialDomains)) {
        continue;
      }

      // A. Subdomain contains an official domain (e.g. paypal.com.verify-user.xyz)
      for (const official of officialDomains) {
        if (subdomainPrefix === official || subdomainPrefix.endsWith('.' + official) || subdomainPrefix.includes(official + '.')) {
          return { brand, reason: `Subdomain impersonates ${official}` };
        }
      }

      // B. Brand name embedded inside subdomain with lure keywords (e.g. login-paypal.evil.top)
      if (brand.length >= 5 && subdomainPrefix && subdomainPrefix.includes(brand) && hasLureToken) {
        return { brand, reason: `Subdomain combines "${brand}" with account/security keywords` };
      }

      // C. Brand + lure hyphenation in SLD (e.g. apple-id-verify.net, paypal-account-update.com)
      if (brand.length >= 4 && sldHasHyphen && sldTokens.includes(brand) && hasLureToken) {
        return { brand, reason: `Domain combines "${brand}" with phishing keywords` };
      }

      // D. Homoglyph skeleton match (e.g. paypa1.com, g00gle.com, rnicrosoft.com, app1e.com)
      if (brand.length >= 5 && sld !== brand) {
        if (skeletonSld === brand) {
          return { brand, reason: `Lookalike typosquatting of "${brand}"` };
        }
      }

      // E. Single-character edit distance on high-length brands (length >= 6)
      if (brand.length >= 6 && sld !== brand && !sldHasHyphen) {
        if (levenshtein(sld, brand) === 1 || levenshtein(skeletonSld, brand) === 1) {
          return { brand, reason: `Close typosquatting of "${brand}"` };
        }
      }
    }

    return null;
  }

  /**
   * Detects deceptive anchor display text claiming an unrelated domain.
   */
  function detectAnchorTextMismatch(anchorText, targetHostname, targetRegistrable) {
    if (typeof anchorText !== 'string') return null;
    const text = anchorText.trim();
    if (!text || text.endsWith('…') || text.endsWith('...')) return null;
    if (isShortenerHostname(targetHostname)) return null;

    // Require explicit single-token URL or naked domain with path/slash or clear domain
    if (/\s/.test(text)) return null;

    let claimedUrl = null;
    if (/^https?:\/\//i.test(text)) {
      claimedUrl = text;
    } else if (/^[a-z0-9][-a-z0-9]*(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i.test(text)) {
      const hostOnly = text.split('/')[0].toLowerCase();
      const tld = hostOnly.split('.').pop();
      if (!tld || NON_HOST_EXTENSIONS.has(tld) || tld.length < 2) {
        return null;
      }
      claimedUrl = 'https://' + text;
    } else {
      return null;
    }

    try {
      const parsedClaimed = new URL(claimedUrl);
      const claimedHost = parsedClaimed.hostname.toLowerCase().replace(/^www\./, '');
      if (!claimedHost || isShortenerHostname(claimedHost)) return null;

      const claimedReg = getRegistrableDomain(claimedHost);
      const targetReg = targetRegistrable || getRegistrableDomain(targetHostname);
      if (claimedReg && targetReg && claimedReg !== targetReg) {
        return {
          claimedHost,
          targetHost: targetHostname.toLowerCase().replace(/^www\./, '')
        };
      }
    } catch {
      return null;
    }

    return null;
  }

  /**
   * Analyzes a URL locally using 8 deterministic security heuristics.
   * Zero external lookups, <1ms execution.
   *
   * @param {string} rawUrl
   * @param {object} [options]
   * @param {string} [options.anchorText]
   * @param {string[]} [options.trustedSites]
   * @param {string[]} [options.hops]
   * @returns {object} Security analysis report
   */
  function analyzeUrl(rawUrl, options = {}) {
    const opts = (options && typeof options === 'object') ? options : {};
    const flags = [];
    let score = 0;

    let parsed;
    try {
      parsed = new URL(String(rawUrl || '').trim());
    } catch {
      return {
        url: String(rawUrl || ''),
        hostname: '',
        registrableDomain: '',
        score: 0,
        level: 'safe',
        shouldGate: false,
        trusted: false,
        isShortener: false,
        unwrappedSyncUrl: null,
        hops: Array.isArray(opts.hops) ? opts.hops.slice() : [],
        flags: []
      };
    }

    const hostname = parsed.hostname.toLowerCase();
    const cleanHost = hostname.replace(/^www\./, '');
    const registrableDomain = getRegistrableDomain(cleanHost);
    const isLocal = isPrivateOrLocalHost(cleanHost);
    const isShortener = isShortenerHostname(cleanHost);
    const unwrappedSyncUrl = unwrapQueryRedirector(parsed.href);
    const trusted = isTrustedSite(cleanHost, opts.trustedSites);
    const rawAuthorityHost = extractRawAuthorityHost(String(rawUrl));
    const lowerPathAndQuery = (parsed.pathname + parsed.search).toLowerCase();

    // 1. Userinfo '@' authority spoofing (+80, critical)
    if (parsed.username || parsed.password) {
      score += 80;
      flags.push({
        id: 'userinfo_spoof',
        severity: 'critical',
        points: 80,
        label: 'Embedded credentials or "@" domain masking detected'
      });
    }

    // 2. IDN / Punycode / Mixed-script homograph (+70, critical)
    if (detectIdnOrHomograph(rawAuthorityHost, hostname)) {
      score += 70;
      flags.push({
        id: 'idn_homograph',
        severity: 'critical',
        points: 70,
        label: 'Internationalized (Punycode/homograph) lookalike domain'
      });
    }

    // 3. Public Raw / Obfuscated IP host (+60, critical; exempts localhost/LAN)
    if (!isLocal && (isIpAddressHost(cleanHost) || isIpAddressHost(rawAuthorityHost))) {
      score += 60;
      flags.push({
        id: 'raw_ip_host',
        severity: 'critical',
        points: 60,
        label: 'Direct public IP address instead of a verified domain name'
      });
    }

    // 4. Brand impersonation / typosquatting (+65, critical)
    if (!isLocal && !isIpAddressHost(cleanHost)) {
      const impersonation = detectBrandImpersonation(cleanHost, registrableDomain);
      if (impersonation) {
        score += 65;
        flags.push({
          id: 'brand_impersonation',
          severity: 'critical',
          points: 65,
          label: impersonation.reason
        });
      }
    }

    // 5. Dangerous executable / double-extension payload (+75, critical)
    const lowerPath = parsed.pathname.toLowerCase();
    const lastSeg = lowerPath.split('/').pop() || '';
    if (lastSeg && DANGEROUS_EXTENSIONS.some((ext) => lastSeg.endsWith(ext))) {
      const isDoubleExt = /\.[a-z0-9]{2,5}\.[a-z0-9]{2,4}$/i.test(lastSeg);
      score += 75;
      flags.push({
        id: 'dangerous_payload',
        severity: 'critical',
        points: 75,
        label: isDoubleExt
          ? `Deceptive double-extension executable (${lastSeg})`
          : `Direct executable or installer payload (${lastSeg})`
      });
    }

    // 6. Anchor-text vs. href domain mismatch (+65, critical)
    const mismatch = detectAnchorTextMismatch(opts.anchorText, cleanHost, registrableDomain);
    if (mismatch) {
      score += 65;
      flags.push({
        id: 'anchor_text_mismatch',
        severity: 'critical',
        points: 65,
        label: `Link text shows "${mismatch.claimedHost}" but points to "${mismatch.targetHost}"`
      });
    }

    // 7. Insecure HTTP transport (+30 warn, +50 with auth/payment path; exempts localhost/LAN)
    if (parsed.protocol === 'http:' && !isLocal) {
      const authPathMatch = /(?:login|signin|sign-in|auth|account|checkout|bank|wallet|password|verify|billing|card)/.test(lowerPathAndQuery);
      const pts = authPathMatch ? 50 : 30;
      score += pts;
      flags.push({
        id: 'insecure_http',
        severity: 'warn',
        points: pts,
        label: authPathMatch
          ? 'Unencrypted HTTP page requesting sensitive login or payment info'
          : 'Unencrypted HTTP connection (no HTTPS)'
      });
    }

    // 8. Suspicious TLD paired with lure/deep subdomains, or untrusted open-redirect parameter (+25..+40 warn)
    const tld = cleanHost.split('.').pop() || '';
    const labelCount = cleanHost.split('.').filter(Boolean).length;
    const hasLureInUrl = LURE_TOKENS.some((tok) => cleanHost.includes(tok) || lowerPath.includes(tok));
    if (HIGH_ABUSE_TLDS.has(tld) && (hasLureInUrl || labelCount >= 4)) {
      const pts = labelCount >= 4 ? 35 : 25;
      score += pts;
      flags.push({
        id: 'suspicious_tld_or_structure',
        severity: 'warn',
        points: pts,
        label: `High-abuse ".${tld}" domain with suspicious structure or lure keywords`
      });
    } else {
      // Check untrusted open redirect parameters pointing to external domains
      for (const [paramKey, paramVal] of parsed.searchParams.entries()) {
        if (OPEN_REDIRECT_PARAMS.has(paramKey.toLowerCase()) && /^https?:\/\//i.test(paramVal)) {
          try {
            const redirHost = new URL(paramVal).hostname.toLowerCase().replace(/^www\./, '');
            const redirReg = getRegistrableDomain(redirHost);
            if (redirReg && registrableDomain && redirReg !== registrableDomain && !unwrapQueryRedirector(parsed.href)) {
              score += 25;
              flags.push({
                id: 'suspicious_tld_or_structure',
                severity: 'warn',
                points: 25,
                label: `Open redirect parameter "${paramKey}" forwards to "${redirHost}"`
              });
              break;
            }
          } catch {}
        }
      }
    }

    const finalScore = Math.min(100, score);
    let level = 'safe';
    if (finalScore >= 60) {
      level = 'danger';
    } else if (finalScore >= 25) {
      level = 'caution';
    }

    const shouldGate = Boolean(level === 'danger' && !trusted);

    return {
      url: parsed.href,
      hostname: cleanHost,
      registrableDomain,
      score: finalScore,
      level,
      shouldGate,
      trusted,
      isShortener,
      unwrappedSyncUrl,
      hops: Array.isArray(opts.hops) ? opts.hops.slice() : [],
      flags
    };
  }

  return {
    OPAQUE_SHORTENER_DOMAINS,
    PROTECTED_BRANDS,
    DANGEROUS_EXTENSIONS,
    normalizeHostname,
    normalizeTrustedSites,
    isTrustedSite,
    isShortenerHostname,
    isShortenerUrl,
    isPrivateOrLocalHost,
    isIpAddressHost,
    getRegistrableDomain,
    unwrapQueryRedirector,
    stripTrackingParametersDetailed,
    analyzeUrl
  };
});
