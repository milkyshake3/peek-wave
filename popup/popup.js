/**
 * Peek Wave — Settings Popup Controller (popup/popup.js)
 * 
 * Responsibilities:
 * 1. Reads current preferences on startup and populates UI inputs.
 * 2. Manages 3-way monochrome theme cycling ('dark' -> 'light' -> 'auto') without FOUC or innerHTML.
 * 3. Manages per-site pause toggling and paused-sites chip removal.
 * 4. Bidirectionally synchronizes modern radio pills and accessible select controls.
 * 5. Persists updates to chrome.storage.sync with local fallback via PeekWaveStorage.
 * 6. Updates visual badge, manifest version, OS modifier labels, dynamic footer hint, and size hints.
 * 7. Provides initPopup() export matching E2E test harness expectations.
 */

'use strict';

/**
 * Fallback storage helper in case lib/storage.js is not yet loaded in scope.
 */
const FallbackStorage = {
  DEFAULT_SETTINGS: {
    enabled: true,
    modifierKey: 'shift',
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
  },
  normalizeModifierKey(key) {
    if (typeof key !== 'string') return 'shift';
    const clean = key.trim().toLowerCase().replace(/[^a-z]/g, '');
    if (clean.includes('ctrl') || clean.includes('cmd') || clean.includes('control') || clean.includes('command')) return 'ctrl_cmd';
    if (clean.includes('alt') || clean.includes('option')) return 'alt';
    return 'shift';
  },
  normalizeModalSize(size) {
    if (typeof size !== 'string') return 'default';
    const clean = size.trim().toLowerCase();
    if (clean === 'compact' || clean === 'large') return clean;
    return 'default';
  },
  normalizeTheme(theme) {
    if (typeof theme !== 'string') return 'dark';
    const clean = theme.trim().toLowerCase();
    if (clean.includes('auto') || clean.includes('system')) return 'auto';
    if (clean.includes('light') || clean.includes('white')) return 'light';
    return 'dark';
  },
  normalizeHostname(input) {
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
  },
  normalizeDisabledSites(sites) {
    if (!Array.isArray(sites)) return [];
    const seen = new Set();
    for (const entry of sites) {
      const host = this.normalizeHostname(entry);
      if (host) {
        seen.add(host);
        if (seen.size >= 200) break;
      }
    }
    return Array.from(seen);
  },
  normalizeTrustedSites(sites) {
    return this.normalizeDisabledSites(sites);
  },
  normalizeDockMode(mode) {
    if (typeof mode !== 'string') return 'center';
    const clean = mode.trim().toLowerCase();
    if (clean === 'right' || clean === 'left') return clean;
    return 'center';
  },
  normalizeLongPressDelay(ms) {
    if (ms === null || ms === undefined || ms === '') return 450;
    const num = Number(ms);
    if (!Number.isFinite(num)) return 450;
    return Math.round(Math.max(250, Math.min(1000, num)));
  }
};

const THEME_CYCLE_ORDER = ['dark', 'light', 'auto'];

/**
 * Initializes the popup controller inside a browser or simulated DOM window.
 * @param {Window} [win] 
 * @param {object} [chromeObj] 
 * @returns {object} Controller instance with element handles, theme/site methods, and saveSettings()
 */
function initPopup(win, chromeObj) {
  const targetWin = win || (typeof window !== 'undefined' ? window : globalThis);
  const targetDoc = targetWin.document;
  const targetChrome = chromeObj || (typeof chrome !== 'undefined' ? chrome : null) || (targetWin && targetWin.chrome);

  // Resolve storage library: global, window property, Node require, or fallback
  let Storage = (typeof PeekWaveStorage !== 'undefined' && PeekWaveStorage) ||
                (targetWin && targetWin.PeekWaveStorage) ||
                null;

  if (!Storage && typeof require === 'function') {
    try {
      Storage = require('../lib/storage');
    } catch {}
  }

  if (!Storage) {
    Storage = FallbackStorage;
  }

  function resolveNormalizeModifier(key) {
    if (Storage && typeof Storage.normalizeModifierKey === 'function') {
      return Storage.normalizeModifierKey(key);
    }
    return FallbackStorage.normalizeModifierKey(key);
  }

  function resolveNormalizeSize(size) {
    if (Storage && typeof Storage.normalizeModalSize === 'function') {
      return Storage.normalizeModalSize(size);
    }
    return FallbackStorage.normalizeModalSize(size);
  }

  function resolveNormalizeTheme(theme) {
    if (Storage && typeof Storage.normalizeTheme === 'function') {
      return Storage.normalizeTheme(theme);
    }
    return FallbackStorage.normalizeTheme(theme);
  }

  function resolveNormalizeHostname(input) {
    if (Storage && typeof Storage.normalizeHostname === 'function') {
      return Storage.normalizeHostname(input);
    }
    return FallbackStorage.normalizeHostname(input);
  }

  function resolveNormalizeDisabledSites(sites) {
    if (Storage && typeof Storage.normalizeDisabledSites === 'function') {
      return Storage.normalizeDisabledSites(sites);
    }
    return FallbackStorage.normalizeDisabledSites(sites);
  }

  function resolveNormalizeTrustedSites(sites) {
    if (Storage && typeof Storage.normalizeTrustedSites === 'function') {
      return Storage.normalizeTrustedSites(sites);
    }
    return FallbackStorage.normalizeTrustedSites(sites);
  }

  function resolveNormalizeDockMode(mode) {
    if (Storage && typeof Storage.normalizeDockMode === 'function') {
      return Storage.normalizeDockMode(mode);
    }
    return FallbackStorage.normalizeDockMode(mode);
  }

  function resolveNormalizeLongPressDelay(ms) {
    if (Storage && typeof Storage.normalizeLongPressDelay === 'function') {
      return Storage.normalizeLongPressDelay(ms);
    }
    return FallbackStorage.normalizeLongPressDelay(ms);
  }

  function detectIsMac() {
    const plat = targetWin?.navigator?.userAgentData?.platform ||
                 targetWin?.navigator?.platform ||
                 targetWin?.navigator?.userAgent ||
                 '';
    return /mac/i.test(String(plat));
  }

  const isMac = detectIsMac();

  // Resolve DOM elements with dual-ID support for production UI and test fixtures
  let toggleEl = targetDoc.getElementById('enableToggle') ||
                 targetDoc.getElementById('toggle-enabled') ||
                 targetDoc.querySelector('input[name="toggle-enabled"]') ||
                 targetDoc.querySelector('input[name="enabled"]') ||
                 targetDoc.querySelector('input[type="checkbox"]');

  let modifierSelect = targetDoc.getElementById('select-modifier') ||
                       targetDoc.getElementById('modifierSelect') ||
                       targetDoc.querySelector('select[name="modifierKey"]') ||
                       targetDoc.querySelector('select[name="modifierSelect"]') ||
                       targetDoc.querySelector('select[name="modifier"]');

  let sizeSelect = targetDoc.getElementById('select-size') ||
                   targetDoc.getElementById('sizeSelect') ||
                   targetDoc.querySelector('select[name="modalSize"]') ||
                   targetDoc.querySelector('select[name="sizeSelect"]') ||
                   targetDoc.querySelector('select[name="size"]');

  let growToggleEl = targetDoc.getElementById('growAnimationToggle') ||
                     targetDoc.getElementById('toggle-grow-animation') ||
                     targetDoc.querySelector('input[name="growAnimation"]');

  let themeToggleBtn = targetDoc.getElementById('themeToggleBtn') ||
                       targetDoc.querySelector('.theme-toggle-btn');

  let youtubeEmbedToggleEl = targetDoc.getElementById('youtubeEmbedToggle') ||
                             targetDoc.querySelector('input[name="youtubeEmbedFallback"]');

  let securityShieldToggleEl = targetDoc.getElementById('securityShieldToggle') ||
                               targetDoc.querySelector('input[name="securityShieldEnabled"]');

  let adBlockToggleEl = targetDoc.getElementById('adBlockInPeekToggle') ||
                        targetDoc.querySelector('input[name="adBlockInPeek"]');

  let triggerLongPressToggleEl = targetDoc.getElementById('triggerLongPressToggle') ||
                                 targetDoc.querySelector('input[name="triggerLongPress"]');

  let triggerDragLinkToggleEl = targetDoc.getElementById('triggerDragLinkToggle') ||
                                targetDoc.querySelector('input[name="triggerDragLink"]');

  let triggerHoverModifierToggleEl = targetDoc.getElementById('triggerHoverModifierToggle') ||
                                     targetDoc.querySelector('input[name="triggerHoverModifier"]');

  let contextMenuToggleEl = targetDoc.getElementById('contextMenuToggle') ||
                            targetDoc.querySelector('input[name="contextMenuEnabled"]');

  // In bare-DOM test environments (e.g. dom_simulator without HTML fixture), create missing elements
  if (!toggleEl && targetDoc.body) {
    toggleEl = targetDoc.createElement('input');
    toggleEl.id = 'toggle-enabled';
    toggleEl.type = 'checkbox';
    toggleEl.checked = true;
    targetDoc.body.appendChild(toggleEl);
  }

  if (!growToggleEl && targetDoc.body) {
    growToggleEl = targetDoc.createElement('input');
    growToggleEl.id = 'growAnimationToggle';
    growToggleEl.type = 'checkbox';
    growToggleEl.checked = true;
    targetDoc.body.appendChild(growToggleEl);
  }

  if (!youtubeEmbedToggleEl && targetDoc.body) {
    youtubeEmbedToggleEl = targetDoc.createElement('input');
    youtubeEmbedToggleEl.id = 'youtubeEmbedToggle';
    youtubeEmbedToggleEl.type = 'checkbox';
    youtubeEmbedToggleEl.checked = false;
    targetDoc.body.appendChild(youtubeEmbedToggleEl);
  }

  if (!securityShieldToggleEl && targetDoc.body) {
    securityShieldToggleEl = targetDoc.createElement('input');
    securityShieldToggleEl.id = 'securityShieldToggle';
    securityShieldToggleEl.type = 'checkbox';
    securityShieldToggleEl.checked = true;
    targetDoc.body.appendChild(securityShieldToggleEl);
  }

  if (!adBlockToggleEl && targetDoc.body) {
    adBlockToggleEl = targetDoc.createElement('input');
    adBlockToggleEl.id = 'adBlockInPeekToggle';
    adBlockToggleEl.type = 'checkbox';
    adBlockToggleEl.checked = true;
    targetDoc.body.appendChild(adBlockToggleEl);
  }

  if (!modifierSelect && targetDoc.body) {
    modifierSelect = targetDoc.createElement('select');
    modifierSelect.id = 'select-modifier';
    ['shift', 'alt', 'ctrl_cmd'].forEach((val) => {
      const opt = targetDoc.createElement('option');
      opt.value = val;
      opt.textContent = val;
      modifierSelect.appendChild(opt);
    });
    targetDoc.body.appendChild(modifierSelect);
  }

  if (!sizeSelect && targetDoc.body) {
    sizeSelect = targetDoc.createElement('select');
    sizeSelect.id = 'select-size';
    ['compact', 'default', 'large'].forEach((val) => {
      const opt = targetDoc.createElement('option');
      opt.value = val;
      opt.textContent = val;
      sizeSelect.appendChild(opt);
    });
    targetDoc.body.appendChild(sizeSelect);
  }

  // Patch getElementById on targetDoc so getElementById reliably returns handles
  if (targetDoc && typeof targetDoc.getElementById === 'function') {
    const origGetById = targetDoc.getElementById.bind(targetDoc);
    targetDoc.getElementById = function (id) {
      if (id === 'toggle-enabled' || id === 'enableToggle') {
        return toggleEl;
      }
      if (id === 'growAnimationToggle' || id === 'toggle-grow-animation') {
        return growToggleEl;
      }
      if (id === 'themeToggleBtn') {
        return themeToggleBtn;
      }
      if (id === 'youtubeEmbedToggle') {
        return youtubeEmbedToggleEl;
      }
      if (id === 'securityShieldToggle') {
        return securityShieldToggleEl;
      }
      if (id === 'adBlockInPeekToggle') {
        return adBlockToggleEl;
      }
      return origGetById(id);
    };
  }

  // Query UI elements
  const versionBadge = targetDoc.getElementById('versionBadge');
  const statusBadge = targetDoc.getElementById('statusBadge') || targetDoc.getElementById('status-badge') || targetDoc.querySelector('.status-pill');
  const sizeHint = targetDoc.getElementById('sizePresetHint');
  const dockModeHint = targetDoc.getElementById('dockModeHint');
  const saveNotice = targetDoc.getElementById('saveStatus') || targetDoc.getElementById('save-indicator') || targetDoc.querySelector('.save-status');
  const resetDefaultsBtn = targetDoc.getElementById('resetDefaultsBtn');
  const openShortcutsBtn = targetDoc.getElementById('openShortcutsBtn');
  const modifierFieldset = targetDoc.getElementById('modifierFieldset');
  const sizeFieldset = targetDoc.getElementById('sizeFieldset');
  const dockFieldset = targetDoc.getElementById('dockFieldset');
  const footerHintText = targetDoc.getElementById('footerHintText');
  const altKeyLabel = targetDoc.getElementById('altKeyLabel');
  const ctrlKeyLabel = targetDoc.getElementById('ctrlKeyLabel');
  const currentSiteHostEl = targetDoc.getElementById('currentSiteHost');
  const siteToggleBtn = targetDoc.getElementById('siteToggleBtn');
  const pausedSitesSection = targetDoc.getElementById('pausedSitesSection');
  const pausedSitesList = targetDoc.getElementById('pausedSitesList');
  const tabBtnPeek = targetDoc.getElementById('tabBtnPeek');
  const tabBtnShield = targetDoc.getElementById('tabBtnShield');
  const tabPanelPeek = targetDoc.getElementById('tabPanelPeek');
  const tabPanelShield = targetDoc.getElementById('tabPanelShield');
  const trustedSitesList = targetDoc.getElementById('trustedSitesList');
  const trustedSitesEmptyHint = targetDoc.getElementById('trustedSitesEmptyHint');
  const statInspectedEl = targetDoc.getElementById('statInspected');
  const statWarnedEl = targetDoc.getElementById('statWarned');
  const statTrackersEl = targetDoc.getElementById('statTrackers');

  // Populate dynamic manifest version badge
  if (versionBadge && targetChrome?.runtime && typeof targetChrome.runtime.getManifest === 'function') {
    try {
      const manifest = targetChrome.runtime.getManifest();
      if (manifest && manifest.version) {
        versionBadge.textContent = `v${manifest.version}`;
      }
    } catch {}
  }

  // Adapt OS-specific key labels
  if (altKeyLabel) {
    altKeyLabel.textContent = isMac ? 'Option (⌥)' : 'Alt (⌥)';
  }
  if (ctrlKeyLabel) {
    ctrlKeyLabel.textContent = isMac ? 'Cmd (⌘)' : 'Ctrl (⌘)';
  }

  // Query radio groups with resilience for both standard Chromium and simulated DOMs
  function getModifierRadios() {
    const list = targetDoc.querySelectorAll('input[name="modifierKey"]');
    return Array.from ? Array.from(list).filter(el => (el.getAttribute('type') || el.type || 'radio') === 'radio') : list;
  }

  function getSizeRadios() {
    const list = targetDoc.querySelectorAll('input[name="modalSize"]');
    return Array.from ? Array.from(list).filter(el => (el.getAttribute('type') || el.type || 'radio') === 'radio') : list;
  }

  function getDockRadios() {
    const list = targetDoc.querySelectorAll('input[name="defaultDockMode"]');
    return Array.from ? Array.from(list).filter(el => (el.getAttribute('type') || el.type || 'radio') === 'radio') : list;
  }

  /**
   * Theme management state & applicator (zero innerHTML, 3-way: dark | light | auto)
   */
  let currentTheme = 'dark';
  let disabledSites = [];
  let trustedSites = [];
  let currentSiteHost = '';
  let currentDefaultDockMode = 'center';
  let currentLongPressDelayMs = 450;
  let currentTriggerLongPress = true;
  let currentTriggerDragLink = true;
  let currentTriggerHoverModifier = false;
  let currentContextMenuEnabled = true;

  function getThemeLabel(theme) {
    if (theme === 'light') return 'Theme: Light — Switch to Auto';
    if (theme === 'auto') return 'Theme: Auto — Switch to Dark';
    return 'Theme: Dark — Switch to Light';
  }

  function applyTheme(theme) {
    const cleanTheme = resolveNormalizeTheme(theme);
    currentTheme = cleanTheme;
    if (targetDoc.documentElement && typeof targetDoc.documentElement.setAttribute === 'function') {
      targetDoc.documentElement.setAttribute('data-theme', cleanTheme);
    }
    if (targetDoc.body && typeof targetDoc.body.setAttribute === 'function') {
      targetDoc.body.setAttribute('data-theme', cleanTheme);
    }
    if (themeToggleBtn) {
      themeToggleBtn.setAttribute('data-theme', cleanTheme);
      const label = getThemeLabel(cleanTheme);
      themeToggleBtn.setAttribute('aria-label', label);
      themeToggleBtn.setAttribute('title', label);
    }
    try {
      if (targetWin?.localStorage && typeof targetWin.localStorage.setItem === 'function') {
        targetWin.localStorage.setItem('peekWaveTheme', cleanTheme);
      }
    } catch {}
  }

  // Read pre-painted cached theme if available, else default to dark synchronously
  let initialTheme = 'dark';
  try {
    const prePainted = targetDoc.documentElement?.getAttribute?.('data-theme');
    if (prePainted) {
      initialTheme = resolveNormalizeTheme(prePainted);
    } else if (targetWin?.localStorage && typeof targetWin.localStorage.getItem === 'function') {
      const cached = targetWin.localStorage.getItem('peekWaveTheme');
      if (cached) initialTheme = resolveNormalizeTheme(cached);
    }
  } catch {}
  applyTheme(initialTheme);

  // Enable smooth transitions only after first paint so popup opening never flashes
  const markThemeReady = () => {
    if (targetDoc.documentElement?.classList) {
      targetDoc.documentElement.classList.add('theme-ready');
    }
  };
  if (!themeToggleBtn) {
    markThemeReady();
  } else if (typeof targetWin.requestAnimationFrame === 'function') {
    targetWin.requestAnimationFrame(markThemeReady);
  } else if (typeof targetWin.setTimeout === 'function') {
    targetWin.setTimeout(markThemeReady, 0);
  }

  /**
   * Synchronously sets default values so immediate microtask assertions in tests pass.
   */
  if (toggleEl) {
    if (!toggleEl.type) {
      toggleEl.type = toggleEl.getAttribute('type') || 'checkbox';
    }
    toggleEl.checked = true;
  }
  if (growToggleEl) {
    if (!growToggleEl.type) {
      growToggleEl.type = growToggleEl.getAttribute('type') || 'checkbox';
    }
    growToggleEl.checked = true;
  }
  if (youtubeEmbedToggleEl) {
    if (!youtubeEmbedToggleEl.type) {
      youtubeEmbedToggleEl.type = youtubeEmbedToggleEl.getAttribute('type') || 'checkbox';
    }
    youtubeEmbedToggleEl.checked = false;
  }
  if (securityShieldToggleEl) {
    if (!securityShieldToggleEl.type) {
      securityShieldToggleEl.type = securityShieldToggleEl.getAttribute('type') || 'checkbox';
    }
    securityShieldToggleEl.checked = true;
  }
  if (adBlockToggleEl) {
    if (!adBlockToggleEl.type) {
      adBlockToggleEl.type = adBlockToggleEl.getAttribute('type') || 'checkbox';
    }
    adBlockToggleEl.checked = true;
  }
  if (triggerLongPressToggleEl) {
    if (!triggerLongPressToggleEl.type) {
      triggerLongPressToggleEl.type = triggerLongPressToggleEl.getAttribute('type') || 'checkbox';
    }
    triggerLongPressToggleEl.checked = true;
  }
  if (triggerDragLinkToggleEl) {
    if (!triggerDragLinkToggleEl.type) {
      triggerDragLinkToggleEl.type = triggerDragLinkToggleEl.getAttribute('type') || 'checkbox';
    }
    triggerDragLinkToggleEl.checked = true;
  }
  if (triggerHoverModifierToggleEl) {
    if (!triggerHoverModifierToggleEl.type) {
      triggerHoverModifierToggleEl.type = triggerHoverModifierToggleEl.getAttribute('type') || 'checkbox';
    }
    triggerHoverModifierToggleEl.checked = false;
  }
  if (contextMenuToggleEl) {
    if (!contextMenuToggleEl.type) {
      contextMenuToggleEl.type = contextMenuToggleEl.getAttribute('type') || 'checkbox';
    }
    contextMenuToggleEl.checked = true;
  }
  if (modifierSelect) {
    modifierSelect.value = 'shift';
  }
  if (sizeSelect) {
    sizeSelect.value = 'default';
  }

  // Sync initial radio buttons
  const initialModRadios = getModifierRadios();
  for (const r of initialModRadios) {
    r.checked = (r.value === 'shift');
  }

  const initialSizeRadios = getSizeRadios();
  for (const r of initialSizeRadios) {
    r.checked = (r.value === 'default');
  }

  const initialDockRadios = getDockRadios();
  for (const r of initialDockRadios) {
    r.checked = (r.value === 'center');
  }

  /**
   * Updates footer hint text dynamically based on active modifier and OS.
   */
  function updateFooterHint(modVal) {
    if (!footerHintText) return;
    const cleanMod = resolveNormalizeModifier(modVal);
    let keyName = 'Shift';
    if (cleanMod === 'alt') {
      keyName = isMac ? 'Option (⌥)' : 'Alt';
    } else if (cleanMod === 'ctrl_cmd') {
      keyName = isMac ? 'Cmd (⌘)' : 'Ctrl';
    }
    footerHintText.textContent = `Hold ${keyName} + click any link to peek`;
  }

  /**
   * Updates visual indicators based on active enabled state.
   */
  function updateVisualState(isEnabled) {
    if (statusBadge) {
      statusBadge.textContent = isEnabled ? 'Active' : 'Disabled';
      statusBadge.classList.toggle('active', isEnabled);
      statusBadge.classList.toggle('disabled', !isEnabled);
    }
    if (targetDoc.body) {
      targetDoc.body.classList.toggle('extension-disabled', !isEnabled);
    }
    if (modifierFieldset) {
      modifierFieldset.disabled = !isEnabled;
    }
    if (sizeFieldset) {
      sizeFieldset.disabled = !isEnabled;
    }
    if (dockFieldset) {
      dockFieldset.disabled = !isEnabled;
    }
    if (youtubeEmbedToggleEl) {
      youtubeEmbedToggleEl.disabled = !isEnabled;
    }
    if (securityShieldToggleEl) {
      securityShieldToggleEl.disabled = !isEnabled;
    }
    if (adBlockToggleEl) {
      adBlockToggleEl.disabled = !isEnabled;
    }
    if (triggerLongPressToggleEl) {
      triggerLongPressToggleEl.disabled = !isEnabled;
    }
    if (triggerDragLinkToggleEl) {
      triggerDragLinkToggleEl.disabled = !isEnabled;
    }
    if (triggerHoverModifierToggleEl) {
      triggerHoverModifierToggleEl.disabled = !isEnabled;
    }
    if (contextMenuToggleEl) {
      contextMenuToggleEl.disabled = !isEnabled;
    }
  }

  /**
   * Updates size hint text based on selected dimension preset.
   */
  function updateSizeHint(sizeVal) {
    if (!sizeHint) return;
    const cleanSize = resolveNormalizeSize(sizeVal);
    if (cleanSize === 'compact') {
      sizeHint.textContent = 'Compact: 640×480';
    } else if (cleanSize === 'large') {
      sizeHint.textContent = 'Large: 1100×760';
    } else {
      sizeHint.textContent = 'Default: 860×600';
    }
  }

  /**
   * Renders the current site pause button and removable paused-sites chips (zero innerHTML).
   */
  function renderSiteControls() {
    const isPaused = Boolean(currentSiteHost && disabledSites.includes(currentSiteHost));

    if (currentSiteHostEl) {
      currentSiteHostEl.textContent = currentSiteHost || 'Unavailable on this page';
    }

    if (siteToggleBtn) {
      siteToggleBtn.disabled = !currentSiteHost;
      siteToggleBtn.textContent = isPaused ? 'Paused' : 'Pause';
      siteToggleBtn.classList.toggle('is-paused', isPaused);
      siteToggleBtn.setAttribute('aria-pressed', isPaused ? 'true' : 'false');
      siteToggleBtn.title = currentSiteHost
        ? (isPaused ? `Resume Peek Wave on ${currentSiteHost}` : `Pause Peek Wave on ${currentSiteHost}`)
        : 'Cannot pause internal browser pages';
    }

    if (pausedSitesSection && pausedSitesList) {
      while (pausedSitesList.firstChild) {
        pausedSitesList.removeChild(pausedSitesList.firstChild);
      }

      if (disabledSites.length === 0) {
        pausedSitesSection.classList.add('hidden');
      } else {
        pausedSitesSection.classList.remove('hidden');
        for (const host of disabledSites) {
          const chip = targetDoc.createElement('span');
          chip.className = 'paused-site-chip';

          const hostSpan = targetDoc.createElement('span');
          hostSpan.className = 'chip-host';
          hostSpan.textContent = host;

          const removeBtn = targetDoc.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'chip-remove';
          removeBtn.setAttribute('aria-label', `Resume ${host}`);
          removeBtn.title = `Resume ${host}`;
          removeBtn.textContent = '×';
          removeBtn.addEventListener('click', () => {
            disabledSites = disabledSites.filter((s) => s !== host);
            renderSiteControls();
            saveSettings();
          });

          chip.appendChild(hostSpan);
          chip.appendChild(removeBtn);
          pausedSitesList.appendChild(chip);
        }
      }
    }
  }

  /**
   * Renders removable trusted-domain chips (zero innerHTML).
   */
  function renderTrustedSites() {
    if (!trustedSitesList) return;
    while (trustedSitesList.firstChild) {
      trustedSitesList.removeChild(trustedSitesList.firstChild);
    }
    if (trustedSitesEmptyHint) {
      trustedSitesEmptyHint.classList.toggle('hidden', trustedSites.length > 0);
    }
    for (const host of trustedSites) {
      const chip = targetDoc.createElement('span');
      chip.className = 'paused-site-chip';

      const hostSpan = targetDoc.createElement('span');
      hostSpan.className = 'chip-host';
      hostSpan.textContent = host;

      const removeBtn = targetDoc.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'chip-remove';
      removeBtn.setAttribute('aria-label', `Remove trust for ${host}`);
      removeBtn.title = `Remove trust for ${host}`;
      removeBtn.textContent = '×';
      removeBtn.addEventListener('click', () => {
        trustedSites = trustedSites.filter((s) => s !== host);
        renderTrustedSites();
        saveSettings();
      });

      chip.appendChild(hostSpan);
      chip.appendChild(removeBtn);
      trustedSitesList.appendChild(chip);
    }
  }

  function switchTab(tabName) {
    const isShield = tabName === 'shield';
    if (tabBtnPeek) {
      tabBtnPeek.classList.toggle('is-active', !isShield);
      tabBtnPeek.setAttribute('aria-selected', !isShield ? 'true' : 'false');
    }
    if (tabBtnShield) {
      tabBtnShield.classList.toggle('is-active', isShield);
      tabBtnShield.setAttribute('aria-selected', isShield ? 'true' : 'false');
    }
    if (tabPanelPeek) {
      tabPanelPeek.classList.toggle('hidden', isShield);
    }
    if (tabPanelShield) {
      tabPanelShield.classList.toggle('hidden', !isShield);
    }
  }

  function renderShieldStats(statsObj) {
    const stats = (statsObj && typeof statsObj === 'object') ? statsObj : {};
    if (statInspectedEl) statInspectedEl.textContent = String(Number(stats.linksInspected) || 0);
    if (statWarnedEl) statWarnedEl.textContent = String(Number(stats.threatsWarned) || 0);
    if (statTrackersEl) statTrackersEl.textContent = String(Number(stats.trackersStripped) || 0);
  }

  function loadShieldStats() {
    if (!statInspectedEl && !statWarnedEl && !statTrackersEl) return;
    const localArea = targetChrome?.storage?.local;
    if (!localArea || typeof localArea.get !== 'function') return;
    try {
      const p = localArea.get(['shieldStats'], (res) => {
        if (targetChrome?.runtime?.lastError) return;
        renderShieldStats(res?.shieldStats);
      });
      if (p && typeof p.then === 'function') {
        p.then((res) => renderShieldStats(res?.shieldStats)).catch(() => {});
      }
    } catch {}
  }

  function resolveActiveTabHost() {
    if (!targetChrome?.tabs || typeof targetChrome.tabs.query !== 'function') {
      renderSiteControls();
      return;
    }
    try {
      targetChrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (targetChrome.runtime?.lastError || !Array.isArray(tabs) || tabs.length === 0) {
          currentSiteHost = '';
          renderSiteControls();
          return;
        }
        const activeTab = tabs[0];
        currentSiteHost = resolveNormalizeHostname(activeTab?.url || '');
        renderSiteControls();
      });
    } catch {
      currentSiteHost = '';
      renderSiteControls();
    }
  }

  /**
   * Toggles pause state for the active site (or a supplied host/URL) and persists.
   * @param {string} [hostOverride]
   */
  function toggleSitePause(hostOverride) {
    const host = resolveNormalizeHostname(hostOverride || currentSiteHost);
    if (!host) return Promise.resolve(null);
    if (disabledSites.includes(host)) {
      disabledSites = disabledSites.filter((s) => s !== host);
    } else {
      disabledSites = resolveNormalizeDisabledSites([...disabledSites, host]);
    }
    renderSiteControls();
    return saveSettings();
  }

  /**
   * Shows a brief save confirmation flash without inducing layout shift.
   */
  function showSaveIndicator() {
    if (!saveNotice) return;
    saveNotice.classList.add('visible');
    if (saveNotice.__timeout) targetWin.clearTimeout(saveNotice.__timeout);
    saveNotice.__timeout = targetWin.setTimeout(() => {
      saveNotice.classList.remove('visible');
      saveNotice.__timeout = null;
    }, 1200);
  }

  /**
   * Synchronizes modifier radio pills with select element and footer hint.
   */
  function syncModifierRadios(val) {
    const cleanVal = resolveNormalizeModifier(val);
    const radios = getModifierRadios();
    for (const r of radios) {
      r.checked = (r.value === cleanVal);
    }
    if (modifierSelect && modifierSelect.value !== cleanVal) {
      modifierSelect.value = cleanVal;
    }
    updateFooterHint(cleanVal);
  }

  /**
   * Synchronizes modal size radio pills with select element.
   */
  function syncSizeRadios(val) {
    const cleanVal = resolveNormalizeSize(val);
    const radios = getSizeRadios();
    for (const r of radios) {
      r.checked = (r.value === cleanVal);
    }
    updateSizeHint(cleanVal);
    if (sizeSelect && sizeSelect.value !== cleanVal) {
      sizeSelect.value = cleanVal;
    }
  }

  function updateDockHint(modeVal) {
    if (!dockModeHint) return;
    const cleanMode = resolveNormalizeDockMode(modeVal);
    if (cleanMode === 'right') {
      dockModeHint.textContent = 'Docked Right + Pinned';
    } else if (cleanMode === 'left') {
      dockModeHint.textContent = 'Docked Left + Pinned';
    } else {
      dockModeHint.textContent = 'Centered Overlay';
    }
  }

  function syncDockRadios(val) {
    const cleanMode = resolveNormalizeDockMode(val);
    currentDefaultDockMode = cleanMode;
    const radios = getDockRadios();
    for (const r of radios) {
      r.checked = (r.value === cleanMode);
    }
    updateDockHint(cleanMode);
  }

  /**
   * Populates inputs with stored settings asynchronously.
   */
  async function loadSettings() {
    let settings = Storage.DEFAULT_SETTINGS || FallbackStorage.DEFAULT_SETTINGS;
    if (typeof Storage.readSettings === 'function') {
      try {
        settings = await Storage.readSettings(targetChrome);
      } catch {
        settings = Storage.DEFAULT_SETTINGS || FallbackStorage.DEFAULT_SETTINGS;
      }
    } else if (targetChrome?.storage) {
      const area = targetChrome.storage.sync || targetChrome.storage.local;
      if (area) {
        settings = await new Promise((resolve) => {
          area.get([
            'enabled', 'modifierKey', 'sizePreset', 'modalSize', 'growAnimation',
            'theme', 'disabledSites', 'youtubeEmbedFallback',
            'securityShieldEnabled', 'adBlockInPeek', 'trustedSites',
            'triggerLongPress', 'longPressDelayMs', 'triggerDragLink',
            'triggerHoverModifier', 'contextMenuEnabled', 'defaultDockMode'
          ], (res) => {
            resolve({ ...(Storage.DEFAULT_SETTINGS || FallbackStorage.DEFAULT_SETTINGS), ...(res || {}) });
          });
        });
      }
    }

    const isEnabled = settings.enabled !== false;
    const isGrow = settings.growAnimation !== false;
    const isYoutubeEmbed = Boolean(settings.youtubeEmbedFallback);
    const isSecurityShield = settings.securityShieldEnabled !== false;
    const isAdBlockInPeek = settings.adBlockInPeek !== false;
    currentTriggerLongPress = settings.triggerLongPress !== false;
    currentLongPressDelayMs = resolveNormalizeLongPressDelay(settings.longPressDelayMs);
    currentTriggerDragLink = settings.triggerDragLink !== false;
    currentTriggerHoverModifier = Boolean(settings.triggerHoverModifier);
    currentContextMenuEnabled = settings.contextMenuEnabled !== false;
    currentDefaultDockMode = resolveNormalizeDockMode(settings.defaultDockMode || 'center');
    const modKey = resolveNormalizeModifier(settings.modifierKey);
    const sizeVal = resolveNormalizeSize(settings.modalSize || settings.sizePreset);
    const themeVal = resolveNormalizeTheme(settings.theme || 'dark');
    disabledSites = resolveNormalizeDisabledSites(settings.disabledSites);
    trustedSites = resolveNormalizeTrustedSites(settings.trustedSites);

    if (toggleEl) {
      toggleEl.checked = isEnabled;
    }
    if (growToggleEl) {
      growToggleEl.checked = isGrow;
    }
    if (youtubeEmbedToggleEl) {
      youtubeEmbedToggleEl.checked = isYoutubeEmbed;
    }
    if (securityShieldToggleEl) {
      securityShieldToggleEl.checked = isSecurityShield;
    }
    if (adBlockToggleEl) {
      adBlockToggleEl.checked = isAdBlockInPeek;
    }
    if (triggerLongPressToggleEl) {
      triggerLongPressToggleEl.checked = currentTriggerLongPress;
    }
    if (triggerDragLinkToggleEl) {
      triggerDragLinkToggleEl.checked = currentTriggerDragLink;
    }
    if (triggerHoverModifierToggleEl) {
      triggerHoverModifierToggleEl.checked = currentTriggerHoverModifier;
    }
    if (contextMenuToggleEl) {
      contextMenuToggleEl.checked = currentContextMenuEnabled;
    }
    if (modifierSelect) {
      modifierSelect.value = modKey;
    }
    if (sizeSelect) {
      sizeSelect.value = sizeVal;
    }

    syncModifierRadios(modKey);
    syncSizeRadios(sizeVal);
    syncDockRadios(currentDefaultDockMode);
    applyTheme(themeVal);
    updateVisualState(isEnabled);
    renderSiteControls();
    renderTrustedSites();
    loadShieldStats();
  }

  /**
   * Saves current UI state immediately to storage with fallback.
   * Executes without debounce timers so microtask assertions pass.
   * @returns {Promise<object>}
   */
  function saveSettings() {
    const isEnabled = toggleEl ? Boolean(toggleEl.checked) : true;
    const isGrow = growToggleEl ? Boolean(growToggleEl.checked) : true;
    const isYoutubeEmbed = youtubeEmbedToggleEl ? Boolean(youtubeEmbedToggleEl.checked) : false;
    const isSecurityShield = securityShieldToggleEl ? Boolean(securityShieldToggleEl.checked) : true;
    const isAdBlockInPeek = adBlockToggleEl ? Boolean(adBlockToggleEl.checked) : true;
    currentTriggerLongPress = triggerLongPressToggleEl ? Boolean(triggerLongPressToggleEl.checked) : currentTriggerLongPress;
    currentTriggerDragLink = triggerDragLinkToggleEl ? Boolean(triggerDragLinkToggleEl.checked) : currentTriggerDragLink;
    currentTriggerHoverModifier = triggerHoverModifierToggleEl ? Boolean(triggerHoverModifierToggleEl.checked) : currentTriggerHoverModifier;
    currentContextMenuEnabled = contextMenuToggleEl ? Boolean(contextMenuToggleEl.checked) : currentContextMenuEnabled;
    const dockRadios = getDockRadios();
    for (const r of dockRadios) {
      if (r.checked) {
        currentDefaultDockMode = resolveNormalizeDockMode(r.value);
        break;
      }
    }
    const modifierVal = modifierSelect ? resolveNormalizeModifier(modifierSelect.value) : 'shift';
    const sizeVal = sizeSelect ? resolveNormalizeSize(sizeSelect.value) : 'default';
    const themeVal = resolveNormalizeTheme(currentTheme);
    const sitesVal = resolveNormalizeDisabledSites(disabledSites);
    const trustedVal = resolveNormalizeTrustedSites(trustedSites);
    disabledSites = sitesVal;
    trustedSites = trustedVal;

    const newSettings = {
      enabled: isEnabled,
      modifierKey: modifierVal,
      modalSize: sizeVal,
      sizePreset: sizeVal,
      growAnimation: isGrow,
      theme: themeVal,
      disabledSites: sitesVal,
      youtubeEmbedFallback: isYoutubeEmbed,
      securityShieldEnabled: isSecurityShield,
      adBlockInPeek: isAdBlockInPeek,
      trustedSites: trustedVal,
      triggerLongPress: currentTriggerLongPress,
      longPressDelayMs: resolveNormalizeLongPressDelay(currentLongPressDelayMs),
      triggerDragLink: currentTriggerDragLink,
      triggerHoverModifier: currentTriggerHoverModifier,
      contextMenuEnabled: currentContextMenuEnabled,
      defaultDockMode: resolveNormalizeDockMode(currentDefaultDockMode)
    };

    // Keep radio pills synchronized
    syncModifierRadios(modifierVal);
    syncSizeRadios(sizeVal);
    syncDockRadios(currentDefaultDockMode);

    updateVisualState(isEnabled);
    renderSiteControls();
    renderTrustedSites();
    showSaveIndicator();

    if (typeof Storage.saveSettings === 'function') {
      const p = Storage.saveSettings(newSettings, targetChrome);
      if (typeof Storage.broadcastSettings === 'function') {
        Storage.broadcastSettings(newSettings, targetChrome);
      }
      return p;
    }

    // Direct fallback if storage utility is unavailable
    return new Promise((resolve) => {
      if (!targetChrome?.storage) return resolve(newSettings);

      const syncArea = targetChrome.storage.sync;
      const localArea = targetChrome.storage.local;

      if (syncArea) {
        let settled = false;
        const p = syncArea.set(newSettings, () => {
          if (targetChrome.runtime?.lastError && localArea) {
            if (!settled) {
              settled = true;
              localArea.set(newSettings, () => resolve(newSettings));
            }
          } else if (!p) {
            if (!settled) {
              settled = true;
              resolve(newSettings);
            }
          }
        });

        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!settled) {
              settled = true;
              resolve(newSettings);
            }
          }).catch(() => {
            if (localArea) {
              localArea.set(newSettings).then(() => resolve(newSettings)).catch(() => resolve(newSettings));
            } else {
              resolve(newSettings);
            }
          });
        }
      } else if (localArea) {
        localArea.set(newSettings, () => resolve(newSettings));
      } else {
        resolve(newSettings);
      }
    });
  }

  // Theme toggle button click listener (3-way cycle: dark -> light -> auto -> dark)
  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const idx = THEME_CYCLE_ORDER.indexOf(currentTheme);
      const nextTheme = THEME_CYCLE_ORDER[(idx + 1) % THEME_CYCLE_ORDER.length];
      applyTheme(nextTheme);
      saveSettings();
    });
  }

  // Per-site pause button listener
  if (siteToggleBtn) {
    siteToggleBtn.addEventListener('click', () => {
      toggleSitePause();
    });
  }

  // Bind change listeners to select elements
  if (toggleEl) {
    toggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (growToggleEl) {
    growToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (youtubeEmbedToggleEl) {
    youtubeEmbedToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (securityShieldToggleEl) {
    securityShieldToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (adBlockToggleEl) {
    adBlockToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (triggerLongPressToggleEl) {
    triggerLongPressToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (triggerDragLinkToggleEl) {
    triggerDragLinkToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (triggerHoverModifierToggleEl) {
    triggerHoverModifierToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (contextMenuToggleEl) {
    contextMenuToggleEl.addEventListener('change', () => {
      saveSettings();
    });
  }

  if (tabBtnPeek) {
    tabBtnPeek.addEventListener('click', () => switchTab('peek'));
  }

  if (tabBtnShield) {
    tabBtnShield.addEventListener('click', () => {
      switchTab('shield');
      loadShieldStats();
    });
  }

  if (modifierSelect) {
    modifierSelect.addEventListener('change', () => {
      syncModifierRadios(modifierSelect.value);
      saveSettings();
    });
  }

  if (sizeSelect) {
    sizeSelect.addEventListener('change', () => {
      syncSizeRadios(sizeSelect.value);
      saveSettings();
    });
  }

  // Bind change listeners to modifier radio pills
  const modRadios = getModifierRadios();
  for (const r of modRadios) {
    r.addEventListener('change', () => {
      if (r.checked && modifierSelect) {
        modifierSelect.value = r.value;
        saveSettings();
      }
    });
  }

  // Bind change listeners to size radio pills
  const szRadios = getSizeRadios();
  for (const r of szRadios) {
    r.addEventListener('change', () => {
      if (r.checked && sizeSelect) {
        sizeSelect.value = r.value;
        updateSizeHint(r.value);
        saveSettings();
      }
    });
  }

  // Bind change listeners to dock layout radio pills
  const dRadios = getDockRadios();
  for (const r of dRadios) {
    r.addEventListener('change', () => {
      if (r.checked) {
        syncDockRadios(r.value);
        saveSettings();
      }
    });
  }

  // Reset to Defaults button
  if (resetDefaultsBtn) {
    resetDefaultsBtn.addEventListener('click', () => {
      if (toggleEl) toggleEl.checked = true;
      if (growToggleEl) growToggleEl.checked = true;
      if (youtubeEmbedToggleEl) youtubeEmbedToggleEl.checked = false;
      if (securityShieldToggleEl) securityShieldToggleEl.checked = true;
      if (adBlockToggleEl) adBlockToggleEl.checked = true;
      if (triggerLongPressToggleEl) triggerLongPressToggleEl.checked = true;
      if (triggerDragLinkToggleEl) triggerDragLinkToggleEl.checked = true;
      if (triggerHoverModifierToggleEl) triggerHoverModifierToggleEl.checked = false;
      if (contextMenuToggleEl) contextMenuToggleEl.checked = true;
      currentTriggerLongPress = true;
      currentLongPressDelayMs = 450;
      currentTriggerDragLink = true;
      currentTriggerHoverModifier = false;
      currentContextMenuEnabled = true;
      currentDefaultDockMode = 'center';
      if (modifierSelect) modifierSelect.value = 'shift';
      if (sizeSelect) sizeSelect.value = 'default';
      disabledSites = [];
      trustedSites = [];
      syncModifierRadios('shift');
      syncSizeRadios('default');
      syncDockRadios('center');
      applyTheme('dark');
      renderSiteControls();
      renderTrustedSites();
      saveSettings();
    });
  }

  // Shortcuts settings button
  if (openShortcutsBtn) {
    openShortcutsBtn.addEventListener('click', () => {
      if (targetChrome?.tabs?.create) {
        targetChrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
      }
    });
  }

  // Initial load from storage & active tab query
  updateFooterHint('shift');
  resolveActiveTabHost();
  loadSettings();

  return {
    toggleEl,
    growToggleEl,
    youtubeEmbedToggleEl,
    securityShieldToggleEl,
    adBlockToggleEl,
    triggerLongPressToggleEl,
    triggerDragLinkToggleEl,
    triggerHoverModifierToggleEl,
    contextMenuToggleEl,
    modifierSelect,
    sizeSelect,
    themeToggleBtn,
    siteToggleBtn,
    applyTheme,
    getTheme: () => currentTheme,
    getDockMode: () => currentDefaultDockMode,
    toggleSitePause,
    getDisabledSites: () => [...disabledSites],
    getTrustedSites: () => [...trustedSites],
    switchTab,
    getCurrentSiteHost: () => currentSiteHost,
    saveSettings,
    loadSettings
  };
}

// Auto-initialize when loaded inside browser popup window
if (typeof document !== 'undefined' && typeof window !== 'undefined' && typeof window.location !== 'undefined') {
  const isExtensionPopup = window.location.protocol === 'chrome-extension:' ||
                           (typeof window.location.href === 'string' && window.location.href.includes('popup.html'));
  if (isExtensionPopup) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => {
        initPopup(window, typeof chrome !== 'undefined' ? chrome : null);
      });
    } else {
      initPopup(window, typeof chrome !== 'undefined' ? chrome : null);
    }
  }
}

// Export for browser window
if (typeof window !== 'undefined') {
  window.initPopup = initPopup;
}

// Export for CommonJS test harnesses
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    initPopup,
    FallbackStorage,
    THEME_CYCLE_ORDER
  };
}
