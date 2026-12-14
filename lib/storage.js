/**
 * Peek Wave — Shared Storage Utility (lib/storage.js)
 * 
 * Provides unified, resilient access to extension preferences:
 * - Normalizes schema keys and aliases ('modalSize' <-> 'sizePreset').
 * - Primary storage on chrome.storage.sync with automatic chrome.storage.local fallback.
 * - Handles both Promise rejections and callback runtime.lastError.
 * - Immediate execution without debounce timers for microtask assertions.
 * - Dual-environment UMD support for browser popup, background, and Node test runner.
 */

(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else {
    const exports = factory();
    root.PeekWaveStorage = exports;
    if (root === globalThis || (typeof window !== 'undefined' && root === window)) {
      root.DEFAULT_SETTINGS = exports.DEFAULT_SETTINGS;
      root.readSettings = exports.readSettings;
      root.saveSettings = exports.saveSettings;
      root.normalizeModifierKey = exports.normalizeModifierKey;
      root.normalizeModalSize = exports.normalizeModalSize;
      root.resolveModalSize = exports.resolveModalSize;
      root.normalizeTheme = exports.normalizeTheme;
      root.normalizeHostname = exports.normalizeHostname;
      root.normalizeDisabledSites = exports.normalizeDisabledSites;
      root.isSiteDisabled = exports.isSiteDisabled;
      root.normalizeTrustedSites = exports.normalizeTrustedSites;
      root.isSiteTrusted = exports.isSiteTrusted;
      root.normalizeDockMode = exports.normalizeDockMode;
      root.normalizeLongPressDelay = exports.normalizeLongPressDelay;
      root.broadcastSettings = exports.broadcastSettings;
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  /**
   * Default extension settings schema.
   */
  const DEFAULT_SETTINGS = Object.freeze({
    enabled: true,
    modifierKey: 'Shift',
    modalSize: 'default',
    sizePreset: 'default',
    growAnimation: true,
    theme: 'dark',
    disabledSites: Object.freeze([]),
    youtubeEmbedFallback: false,
    securityShieldEnabled: true,
    adBlockInPeek: true,
    trustedSites: Object.freeze([]),
    triggerLongPress: true,
    longPressDelayMs: 450,
    triggerDragLink: true,
    triggerHoverModifier: false,
    contextMenuEnabled: true,
    defaultDockMode: 'center'
  });

  /**
   * Normalizes modifier key string to canonical representation: 'shift' | 'alt' | 'ctrl_cmd'.
   * @param {string} key 
   * @returns {'shift'|'alt'|'ctrl_cmd'}
   */
  function normalizeModifierKey(key) {
    if (typeof key !== 'string') return 'shift';
    const clean = key.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (clean.includes('ctrl') || clean.includes('cmd') || clean.includes('control') || clean.includes('command')) {
      return 'ctrl_cmd';
    }
    if (clean.includes('alt') || clean.includes('option')) {
      return 'alt';
    }
    if (clean.includes('shift')) {
      return 'shift';
    }
    return 'shift';
  }

  /**
   * Valid modal size presets.
   */
  const VALID_MODAL_SIZES = Object.freeze(['compact', 'default', 'large']);

  /**
   * Normalizes modal size string to valid preset: 'compact' | 'default' | 'large'.
   * @param {string} size 
   * @returns {'compact'|'default'|'large'}
   */
  function normalizeModalSize(size) {
    if (typeof size !== 'string') return 'default';
    const clean = size.trim().toLowerCase();
    if (VALID_MODAL_SIZES.includes(clean)) return clean;
    return 'default';
  }

  /**
   * Resolves modal size from an object checking both 'modalSize' and 'sizePreset' in order.
   * Ensures dual-key lockstep and graceful fallback to DEFAULT_SETTINGS.modalSize.
   * @param {object} obj 
   * @returns {'compact'|'default'|'large'}
   */
  function resolveModalSize(obj) {
    if (obj && typeof obj === 'object') {
      if (typeof obj.modalSize === 'string') {
        const clean = obj.modalSize.trim().toLowerCase();
        if (VALID_MODAL_SIZES.includes(clean)) return clean;
      }
      if (typeof obj.sizePreset === 'string') {
        const clean = obj.sizePreset.trim().toLowerCase();
        if (VALID_MODAL_SIZES.includes(clean)) return clean;
      }
    }
    return DEFAULT_SETTINGS.modalSize;
  }

  /**
   * Normalizes theme string to 'dark' | 'light' | 'auto'.
   * @param {string} theme 
   * @returns {'light'|'dark'|'auto'}
   */
  function normalizeTheme(theme) {
    if (typeof theme !== 'string') return 'dark';
    const clean = theme.trim().toLowerCase();
    if (clean.includes('auto') || clean.includes('system')) {
      return 'auto';
    }
    if (clean.includes('light') || clean.includes('white')) {
      return 'light';
    }
    return 'dark';
  }

  /**
   * Normalizes a URL or hostname into a canonical lowercase hostname without leading 'www.'.
   * Rejects non-http(s) protocols, whitespace, or paths.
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
   * Normalizes an array of disabled site hostnames/URLs (deduplicated, max 200).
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
   * Checks whether a given hostname or URL is present in the disabledSites list.
   * @param {string} hostnameOrUrl
   * @param {string[]} disabledSites
   * @returns {boolean}
   */
  function isSiteDisabled(hostnameOrUrl, disabledSites) {
    const host = normalizeHostname(hostnameOrUrl);
    if (!host || !Array.isArray(disabledSites) || disabledSites.length === 0) {
      return false;
    }
    return disabledSites.some((s) => normalizeHostname(s) === host);
  }

  /**
   * Normalizes an array of trusted site hostnames/URLs (deduplicated, max 200).
   * @param {Array<string>} sites
   * @returns {string[]}
   */
  function normalizeTrustedSites(sites) {
    return normalizeDisabledSites(sites);
  }

  /**
   * Checks whether a given hostname or URL is present in the trustedSites list.
   * @param {string} hostnameOrUrl
   * @param {string[]} trustedSites
   * @returns {boolean}
   */
  function isSiteTrusted(hostnameOrUrl, trustedSites) {
    return isSiteDisabled(hostnameOrUrl, trustedSites);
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
   * Normalizes long-press delay in milliseconds, clamped between 250ms and 1000ms.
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
   * Resolves available Chrome API instance.
   * @param {object} [customChrome] 
   * @returns {object|null}
   */
  function resolveChrome(customChrome) {
    if (customChrome && typeof customChrome === 'object') return customChrome;
    if (typeof chrome !== 'undefined' && chrome) return chrome;
    if (typeof window !== 'undefined' && window.chrome) return window.chrome;
    return null;
  }

  /**
   * Checks if an object contains any known settings keys.
   * @param {object} obj 
   * @returns {boolean}
   */
  function hasSettings(obj) {
    if (!obj || typeof obj !== 'object') return false;
    return (
      obj.enabled !== undefined ||
      obj.modifierKey !== undefined ||
      obj.modalSize !== undefined ||
      obj.sizePreset !== undefined ||
      obj.growAnimation !== undefined ||
      obj.theme !== undefined ||
      obj.disabledSites !== undefined ||
      obj.youtubeEmbedFallback !== undefined ||
      obj.securityShieldEnabled !== undefined ||
      obj.adBlockInPeek !== undefined ||
      obj.trustedSites !== undefined ||
      obj.triggerLongPress !== undefined ||
      obj.longPressDelayMs !== undefined ||
      obj.triggerDragLink !== undefined ||
      obj.triggerHoverModifier !== undefined ||
      obj.contextMenuEnabled !== undefined ||
      obj.defaultDockMode !== undefined
    );
  }

  /**
   * Resilient microtask scheduler supporting standard queueMicrotask and Promise fallbacks.
   */
  const deferMicrotask = (typeof queueMicrotask === 'function')
    ? queueMicrotask
    : (typeof Promise !== 'undefined' ? (fn) => Promise.resolve().then(fn) : (fn) => setTimeout(fn, 0));

  /**
   * Safely reads from a single chrome.storage.StorageArea.
   * Handles both Promise and callback resolutions.
   * @param {chrome.storage.StorageArea} area 
   * @param {string[]} keys 
   * @param {object} chromeObj 
   * @returns {Promise<Record<string, any>>}
   */
  function readFromArea(area, keys, chromeObj) {
    return new Promise((resolve, reject) => {
      if (!area || typeof area.get !== 'function') {
        return reject(new Error('Storage area is unavailable'));
      }
      let settled = false;
      try {
        let p;
        const cb = (res) => {
          if (chromeObj?.runtime?.lastError) {
            if (!settled) {
              settled = true;
              const err = new Error(chromeObj.runtime.lastError.message || String(chromeObj.runtime.lastError));
              try { chromeObj.runtime.lastError = null; } catch {}
              reject(err);
            }
            return;
          }
          // Defer callback resolution to microtask so Promise assignment can complete
          deferMicrotask(() => {
            if (!p || typeof p.then !== 'function') {
              if (!settled) {
                settled = true;
                resolve(res || {});
              }
            }
          });
        };

        p = area.get(keys, cb);

        if (p && typeof p.then === 'function') {
          p.then(
            (res) => {
              if (!settled) {
                settled = true;
                resolve(res || {});
              }
            },
            (err) => {
              if (!settled) {
                settled = true;
                reject(err);
              }
            }
          );
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    });
  }

  /**
   * Safely writes to a single chrome.storage.StorageArea.
   * Prioritizes Promise rejection and uses queueMicrotask to avoid synchronous callback race conditions.
   * @param {chrome.storage.StorageArea} area 
   * @param {Record<string, any>} data 
   * @param {object} chromeObj 
   * @returns {Promise<void>}
   */
  function writeToArea(area, data, chromeObj) {
    return new Promise((resolve, reject) => {
      if (!area || typeof area.set !== 'function') {
        return reject(new Error('Storage area is unavailable'));
      }
      let settled = false;
      try {
        let p;
        const cb = () => {
          if (chromeObj?.runtime?.lastError) {
            if (!settled) {
              settled = true;
              const err = new Error(chromeObj.runtime.lastError.message || String(chromeObj.runtime.lastError));
              try { chromeObj.runtime.lastError = null; } catch {}
              reject(err);
            }
            return;
          }
          // Defer callback resolution to microtask so Promise assignment can complete
          deferMicrotask(() => {
            if (!p || typeof p.then !== 'function') {
              if (!settled) {
                settled = true;
                resolve();
              }
            }
          });
        };

        p = area.set(data, cb);

        if (p && typeof p.then === 'function') {
          p.then(
            () => {
              if (!settled) {
                settled = true;
                resolve();
              }
            },
            (err) => {
              if (!settled) {
                settled = true;
                reject(err);
              }
            }
          );
        }
      } catch (err) {
        if (!settled) {
          settled = true;
          reject(err);
        }
      }
    });
  }

  /**
   * Reads settings from primary storage (sync) with automatic local storage fallback.
   * If sync returns empty ({}), queries local storage before falling back to DEFAULT_SETTINGS.
   * Resolves 'modalSize' and 'sizePreset' in lockstep.
   * @param {object} [customChrome] 
   * @returns {Promise<{ enabled: boolean, modifierKey: string, modalSize: string, sizePreset: string, growAnimation: boolean, theme: string, disabledSites: string[] }>}
   */
  async function readSettings(customChrome) {
    const chromeObj = resolveChrome(customChrome);
    if (!chromeObj?.storage) {
      return {
        enabled: DEFAULT_SETTINGS.enabled,
        modifierKey: normalizeModifierKey(DEFAULT_SETTINGS.modifierKey),
        modalSize: DEFAULT_SETTINGS.modalSize,
        sizePreset: DEFAULT_SETTINGS.sizePreset,
        growAnimation: DEFAULT_SETTINGS.growAnimation,
        theme: normalizeTheme(DEFAULT_SETTINGS.theme),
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
        defaultDockMode: DEFAULT_SETTINGS.defaultDockMode
      };
    }

    const keys = [
      'enabled', 'modifierKey', 'modalSize', 'sizePreset', 'growAnimation',
      'theme', 'disabledSites', 'youtubeEmbedFallback',
      'securityShieldEnabled', 'adBlockInPeek', 'trustedSites',
      'triggerLongPress', 'longPressDelayMs', 'triggerDragLink',
      'triggerHoverModifier', 'contextMenuEnabled', 'defaultDockMode'
    ];
    const syncArea = chromeObj.storage.sync;
    const localArea = chromeObj.storage.local;

    let items = null;

    if (syncArea) {
      try {
        items = await readFromArea(syncArea, keys, chromeObj);
        // If sync storage succeeds but contains no settings (e.g. previous writes fell back
        // to local due to sync quota error), query localArea before defaulting.
        if (!hasSettings(items) && localArea) {
          if (chromeObj?.runtime?.lastError) {
            try { chromeObj.runtime.lastError = null; } catch {}
          }
          try {
            const localItems = await readFromArea(localArea, keys, chromeObj);
            if (hasSettings(localItems)) {
              items = localItems;
            }
          } catch {}
        }
      } catch {
        // Fallback to local storage on sync error or rejection
        if (localArea) {
          if (chromeObj?.runtime?.lastError) {
            try { chromeObj.runtime.lastError = null; } catch {}
          }
          try {
            items = await readFromArea(localArea, keys, chromeObj);
          } catch {}
        }
      }
    } else if (localArea) {
      try {
        items = await readFromArea(localArea, keys, chromeObj);
      } catch {}
    }

    const raw = items || {};
    const normalizedSize = resolveModalSize(raw);

    return {
      enabled: raw.enabled !== undefined ? Boolean(raw.enabled) : DEFAULT_SETTINGS.enabled,
      modifierKey: normalizeModifierKey(raw.modifierKey || DEFAULT_SETTINGS.modifierKey),
      modalSize: normalizedSize,
      sizePreset: normalizedSize,
      growAnimation: raw.growAnimation !== undefined ? Boolean(raw.growAnimation) : DEFAULT_SETTINGS.growAnimation,
      theme: normalizeTheme(raw.theme !== undefined ? raw.theme : DEFAULT_SETTINGS.theme),
      disabledSites: normalizeDisabledSites(raw.disabledSites),
      youtubeEmbedFallback: raw.youtubeEmbedFallback !== undefined ? Boolean(raw.youtubeEmbedFallback) : DEFAULT_SETTINGS.youtubeEmbedFallback,
      securityShieldEnabled: raw.securityShieldEnabled !== undefined ? Boolean(raw.securityShieldEnabled) : DEFAULT_SETTINGS.securityShieldEnabled,
      adBlockInPeek: raw.adBlockInPeek !== undefined ? Boolean(raw.adBlockInPeek) : DEFAULT_SETTINGS.adBlockInPeek,
      trustedSites: normalizeTrustedSites(raw.trustedSites),
      triggerLongPress: raw.triggerLongPress !== undefined ? Boolean(raw.triggerLongPress) : DEFAULT_SETTINGS.triggerLongPress,
      longPressDelayMs: normalizeLongPressDelay(raw.longPressDelayMs),
      triggerDragLink: raw.triggerDragLink !== undefined ? Boolean(raw.triggerDragLink) : DEFAULT_SETTINGS.triggerDragLink,
      triggerHoverModifier: raw.triggerHoverModifier !== undefined ? Boolean(raw.triggerHoverModifier) : DEFAULT_SETTINGS.triggerHoverModifier,
      contextMenuEnabled: raw.contextMenuEnabled !== undefined ? Boolean(raw.contextMenuEnabled) : DEFAULT_SETTINGS.contextMenuEnabled,
      defaultDockMode: normalizeDockMode(raw.defaultDockMode !== undefined ? raw.defaultDockMode : DEFAULT_SETTINGS.defaultDockMode)
    };
  }

  /**
   * Writes settings to primary storage (sync) with automatic local storage fallback on error/quota.
   * Ensures 'modalSize' and 'sizePreset' remain in lockstep.
   * Clears lingering runtime.lastError before local fallback write.
   * Executes immediately without debounce timers to maintain microtask assertion compatibility.
   * @param {object} settings 
   * @param {object} [customChrome] 
   * @returns {Promise<{ enabled: boolean, modifierKey: string, modalSize: string, sizePreset: string, growAnimation: boolean, theme: string, disabledSites: string[] }>}
   */
  async function saveSettings(settings, customChrome) {
    const chromeObj = resolveChrome(customChrome);
    const normalizedSize = resolveModalSize(settings);
    const normalizedMod = normalizeModifierKey(settings?.modifierKey || DEFAULT_SETTINGS.modifierKey);
    const isEnabled = settings?.enabled !== undefined ? Boolean(settings.enabled) : DEFAULT_SETTINGS.enabled;
    const isGrow = settings?.growAnimation !== undefined ? Boolean(settings.growAnimation) : DEFAULT_SETTINGS.growAnimation;
    const normalizedTheme = normalizeTheme(settings?.theme !== undefined ? settings.theme : DEFAULT_SETTINGS.theme);
    const normalizedSites = normalizeDisabledSites(settings?.disabledSites);
    const isYoutubeEmbed = settings?.youtubeEmbedFallback !== undefined
      ? Boolean(settings.youtubeEmbedFallback)
      : DEFAULT_SETTINGS.youtubeEmbedFallback;
    const isSecurityShield = settings?.securityShieldEnabled !== undefined
      ? Boolean(settings.securityShieldEnabled)
      : DEFAULT_SETTINGS.securityShieldEnabled;
    const isAdBlockInPeek = settings?.adBlockInPeek !== undefined
      ? Boolean(settings.adBlockInPeek)
      : DEFAULT_SETTINGS.adBlockInPeek;
    const normalizedTrusted = normalizeTrustedSites(settings?.trustedSites);
    const isTriggerLongPress = settings?.triggerLongPress !== undefined
      ? Boolean(settings.triggerLongPress)
      : DEFAULT_SETTINGS.triggerLongPress;
    const normalizedLongPressDelay = normalizeLongPressDelay(settings?.longPressDelayMs);
    const isTriggerDragLink = settings?.triggerDragLink !== undefined
      ? Boolean(settings.triggerDragLink)
      : DEFAULT_SETTINGS.triggerDragLink;
    const isTriggerHoverModifier = settings?.triggerHoverModifier !== undefined
      ? Boolean(settings.triggerHoverModifier)
      : DEFAULT_SETTINGS.triggerHoverModifier;
    const isContextMenuEnabled = settings?.contextMenuEnabled !== undefined
      ? Boolean(settings.contextMenuEnabled)
      : DEFAULT_SETTINGS.contextMenuEnabled;
    const normalizedDockMode = normalizeDockMode(settings?.defaultDockMode !== undefined ? settings.defaultDockMode : DEFAULT_SETTINGS.defaultDockMode);

    const payload = {
      enabled: isEnabled,
      modifierKey: normalizedMod,
      modalSize: normalizedSize,
      sizePreset: normalizedSize,
      growAnimation: isGrow,
      theme: normalizedTheme,
      disabledSites: normalizedSites,
      youtubeEmbedFallback: isYoutubeEmbed,
      securityShieldEnabled: isSecurityShield,
      adBlockInPeek: isAdBlockInPeek,
      trustedSites: normalizedTrusted,
      triggerLongPress: isTriggerLongPress,
      longPressDelayMs: normalizedLongPressDelay,
      triggerDragLink: isTriggerDragLink,
      triggerHoverModifier: isTriggerHoverModifier,
      contextMenuEnabled: isContextMenuEnabled,
      defaultDockMode: normalizedDockMode
    };

    if (!chromeObj?.storage) {
      return payload;
    }

    const syncArea = chromeObj.storage.sync;
    const localArea = chromeObj.storage.local;

    if (syncArea) {
      try {
        await writeToArea(syncArea, payload, chromeObj);
        return payload;
      } catch (err) {
        // Fallback to local storage on sync quota error or rejection
        if (localArea) {
          // Clear any lingering runtime.lastError from sync failure before attempting local fallback
          if (chromeObj?.runtime?.lastError) {
            try { chromeObj.runtime.lastError = null; } catch {}
          }
          await writeToArea(localArea, payload, chromeObj);
          return payload;
        }
        throw err;
      }
    } else if (localArea) {
      await writeToArea(localArea, payload, chromeObj);
      return payload;
    }

    return payload;
  }

  /**
   * Defensive broadcast of updated settings to active browser tabs.
   * @param {object} settings 
   * @param {object} [customChrome] 
   */
  function broadcastSettings(settings, customChrome) {
    const chromeObj = resolveChrome(customChrome);
    if (!chromeObj?.tabs?.query || !chromeObj?.tabs?.sendMessage) return;

    const payload = settings && typeof settings === 'object' ? {
      ...settings,
      theme: normalizeTheme(settings.theme !== undefined ? settings.theme : DEFAULT_SETTINGS.theme),
      disabledSites: normalizeDisabledSites(settings.disabledSites),
      youtubeEmbedFallback: settings.youtubeEmbedFallback !== undefined
        ? Boolean(settings.youtubeEmbedFallback)
        : DEFAULT_SETTINGS.youtubeEmbedFallback,
      securityShieldEnabled: settings.securityShieldEnabled !== undefined
        ? Boolean(settings.securityShieldEnabled)
        : DEFAULT_SETTINGS.securityShieldEnabled,
      adBlockInPeek: settings.adBlockInPeek !== undefined
        ? Boolean(settings.adBlockInPeek)
        : DEFAULT_SETTINGS.adBlockInPeek,
      trustedSites: normalizeTrustedSites(settings.trustedSites),
      triggerLongPress: settings.triggerLongPress !== undefined
        ? Boolean(settings.triggerLongPress)
        : DEFAULT_SETTINGS.triggerLongPress,
      longPressDelayMs: normalizeLongPressDelay(settings.longPressDelayMs),
      triggerDragLink: settings.triggerDragLink !== undefined
        ? Boolean(settings.triggerDragLink)
        : DEFAULT_SETTINGS.triggerDragLink,
      triggerHoverModifier: settings.triggerHoverModifier !== undefined
        ? Boolean(settings.triggerHoverModifier)
        : DEFAULT_SETTINGS.triggerHoverModifier,
      contextMenuEnabled: settings.contextMenuEnabled !== undefined
        ? Boolean(settings.contextMenuEnabled)
        : DEFAULT_SETTINGS.contextMenuEnabled,
      defaultDockMode: normalizeDockMode(settings.defaultDockMode !== undefined ? settings.defaultDockMode : DEFAULT_SETTINGS.defaultDockMode)
    } : { ...DEFAULT_SETTINGS, disabledSites: [], trustedSites: [] };

    try {
      chromeObj.tabs.query({}, (tabs) => {
        if (chromeObj.runtime?.lastError || !Array.isArray(tabs)) return;
        for (const tab of tabs) {
          if (tab?.id) {
            try {
              chromeObj.tabs.sendMessage(tab.id, { action: 'SETTINGS_CHANGED', settings: payload }, () => {
                void chromeObj.runtime?.lastError;
              });
            } catch {}
          }
        }
      });
    } catch {}
  }

  return {
    DEFAULT_SETTINGS,
    normalizeModifierKey,
    normalizeModalSize,
    resolveModalSize,
    normalizeTheme,
    normalizeHostname,
    normalizeDisabledSites,
    isSiteDisabled,
    normalizeTrustedSites,
    isSiteTrusted,
    VALID_DOCK_MODES,
    normalizeDockMode,
    normalizeLongPressDelay,
    readSettings,
    saveSettings,
    broadcastSettings
  };
});
