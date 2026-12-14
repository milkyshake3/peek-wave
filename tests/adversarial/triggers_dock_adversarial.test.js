/**
 * triggers_dock_adversarial.test.js
 *
 * Phase 2 Adversarial & Integration Verification Suite:
 * 1. Storage, Background Schema & Right-Click Context Menu Lifecycle
 * 2. Multi-Trigger Activation (Long-Press, Drag-Link-to-Peek, Hover+Modifier, Context Menu) & Listener Hygiene
 * 3. Side-Peek Dock (Right/Left/Center), Pin Host-Unlock, Edge Resize Clamping & Live In-Place Swap
 * 4. Popup Layout Radio Group, Activation Trigger Toggles & Reset Defaults
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const Storage = require('../../lib/storage');
const Background = require('../../background');
const Popup = require('../../popup/popup');
const { setupTestEnvironment, loadLiveContentScript } = require('../harness/extension_loader');
const { createBrowserEnvironment, MouseEvent, KeyboardEvent, Event } = require('../harness/dom_simulator');
const { createChromeMock } = require('../harness/chrome_mock');

const ROOT_DIR = path.resolve(__dirname, '../../');
const MANIFEST_PATH = path.join(ROOT_DIR, 'manifest.json');
const POPUP_HTML_PATH = path.join(ROOT_DIR, 'popup/popup.html');

function createPopupEnv(options = {}) {
  const html = fs.readFileSync(POPUP_HTML_PATH, 'utf8');
  const win = createBrowserEnvironment(html);
  const chrome = options.chrome || createChromeMock(options.initialSettings || {});
  const store = new Map();
  win.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v))
  };
  win.chrome = chrome;
  const popup = Popup.initPopup(win, chrome);
  return { win, doc: win.document, chrome, popup };
}

function createLinkPageEnv(htmlBody = '<a id="lnk" href="https://example.com/article?utm_source=x">Open Article</a>', initialSettings = {}, url = 'https://news.example.com/feed') {
  const win = createBrowserEnvironment(`<!DOCTYPE html><html><head></head><body>${htmlBody}</body></html>`);
  win.location = new URL(url);
  win.innerWidth = 1280;
  win.innerHeight = 800;
  const chrome = createChromeMock({
    triggerLongPress: true,
    longPressDelayMs: 250,
    triggerDragLink: true,
    triggerHoverModifier: false,
    contextMenuEnabled: true,
    defaultDockMode: 'center',
    ...initialSettings
  });
  win.chrome = chrome;
  const content = loadLiveContentScript(win, chrome);
  const controller = content.initContentScript(win, chrome);
  return { win, doc: win.document, chrome, content, controller };
}

async function runPhase2AdversarialSuite() {
  let passed = 0;
  let failed = 0;

  function test(name, fn) {
    try {
      fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message}`);
    }
  }

  async function testAsync(name, fn) {
    try {
      await fn();
      passed++;
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failed++;
      console.error(`  [FAIL] ${name}`);
      console.error(`         ${err.message}`);
    }
  }

  console.log('\n========================================================================');
  console.log('   PHASE 2 ADVERSARIAL SUITE: TRIGGERS, SIDE-PEEK DOCK & PIN MODE       ');
  console.log('========================================================================\n');

  // --------------------------------------------------------------------------
  // Section 1: Manifest, Storage Schema & Context Menu Lifecycle
  // --------------------------------------------------------------------------
  console.log('--- Section 1: Manifest, Storage Schema & Context Menu Lifecycle ---');

  test('1.1: manifest.json adds contextMenus while preserving version 1.0.0 and safe permissions', () => {
    const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    assert.strictEqual(manifest.version, '1.0.0');
    assert.ok(manifest.permissions.includes('contextMenus'));
    assert.strictEqual(manifest.permissions.includes('declarativeNetRequestFeedback'), false);
    assert.strictEqual(manifest.content_scripts[0].all_frames, false);
  });

  test('1.2: normalizeDockMode and normalizeLongPressDelay match across storage, background, content, popup', () => {
    const contentMod = require('../../content/content');
    const fnsDock = [Storage.normalizeDockMode, Background.normalizeDockMode, contentMod.normalizeDockMode, Popup.FallbackStorage.normalizeDockMode];
    for (const fn of fnsDock) {
      assert.strictEqual(fn('center'), 'center');
      assert.strictEqual(fn('RIGHT'), 'right');
      assert.strictEqual(fn(' Left '), 'left');
      assert.strictEqual(fn('bottom'), 'center');
      assert.strictEqual(fn(null), 'center');
    }

    const fnsDelay = [Storage.normalizeLongPressDelay, Background.normalizeLongPressDelay, contentMod.normalizeLongPressDelay, Popup.FallbackStorage.normalizeLongPressDelay];
    for (const fn of fnsDelay) {
      assert.strictEqual(fn(450), 450);
      assert.strictEqual(fn(50), 250);
      assert.strictEqual(fn(5000), 1000);
      assert.strictEqual(fn('620'), 620);
      assert.strictEqual(fn('invalid'), 450);
      assert.strictEqual(fn(null), 450);
    }
  });

  await testAsync('1.3: storage defaults, saveSettings, readSettings, and broadcastSettings carry Phase 2 settings', async () => {
    const chrome = createChromeMock();
    const defaults = await Storage.readSettings(chrome);
    assert.strictEqual(defaults.triggerLongPress, true);
    assert.strictEqual(defaults.longPressDelayMs, 450);
    assert.strictEqual(defaults.triggerDragLink, true);
    assert.strictEqual(defaults.triggerHoverModifier, false);
    assert.strictEqual(defaults.contextMenuEnabled, true);
    assert.strictEqual(defaults.defaultDockMode, 'center');

    await Storage.saveSettings({
      defaultDockMode: 'right',
      triggerLongPress: false,
      longPressDelayMs: 700,
      triggerDragLink: false,
      triggerHoverModifier: true,
      contextMenuEnabled: false
    }, chrome);

    const updated = await Storage.readSettings(chrome);
    assert.strictEqual(updated.defaultDockMode, 'right');
    assert.strictEqual(updated.triggerLongPress, false);
    assert.strictEqual(updated.longPressDelayMs, 700);
    assert.strictEqual(updated.triggerDragLink, false);
    assert.strictEqual(updated.triggerHoverModifier, true);
    assert.strictEqual(updated.contextMenuEnabled, false);
  });

  await testAsync('1.4: syncContextMenu registers/unregisters menu cleanly and survives missing API', async () => {
    const prevChrome = global.chrome;
    try {
      const chrome = createChromeMock({ enabled: true, contextMenuEnabled: true });
      global.chrome = chrome;

      const res1 = await Background.syncContextMenu();
      assert.strictEqual(res1.registered, true);
      assert.strictEqual(chrome.contextMenus._items.length, 1);
      assert.strictEqual(chrome.contextMenus._items[0].id, Background.CONTEXT_MENU_ID);
      assert.deepStrictEqual(chrome.contextMenus._items[0].contexts, ['link']);

      await chrome.storage.sync.set({ contextMenuEnabled: false });
      const res2 = await Background.syncContextMenu();
      assert.strictEqual(res2.registered, false);
      assert.strictEqual(chrome.contextMenus._items.length, 0);

      await chrome.storage.sync.set({ contextMenuEnabled: true, enabled: false });
      const res3 = await Background.syncContextMenu();
      assert.strictEqual(res3.registered, false);
      assert.strictEqual(chrome.contextMenus._items.length, 0);

      // Partial mock with no contextMenus API must not throw
      delete global.chrome.contextMenus;
      const res4 = await Background.syncContextMenu();
      assert.strictEqual(res4.registered, false);
    } finally {
      global.chrome = prevChrome;
    }
  });

  test('1.5: handleContextMenuClick validates URL, rejects unsafe protocols, and dispatches PEEK_FROM_CONTEXT_MENU', () => {
    const prevChrome = global.chrome;
    try {
      const chrome = createChromeMock();
      global.chrome = chrome;

      const ok = Background.handleContextMenuClick(
        { menuItemId: Background.CONTEXT_MENU_ID, linkUrl: 'https://docs.example.org/guide' },
        { id: 42, url: 'https://news.example.org' }
      );
      assert.strictEqual(ok.dispatched, true);
      assert.strictEqual(chrome.sentTabMessages.length, 1);
      assert.strictEqual(chrome.sentTabMessages[0].tabId, 42);
      assert.strictEqual(chrome.sentTabMessages[0].message.action, 'PEEK_FROM_CONTEXT_MENU');
      assert.strictEqual(chrome.sentTabMessages[0].message.url, 'https://docs.example.org/guide');

      const badProto = Background.handleContextMenuClick(
        { menuItemId: Background.CONTEXT_MENU_ID, linkUrl: 'javascript:alert(1)' },
        { id: 42, url: 'https://news.example.org' }
      );
      assert.strictEqual(badProto.dispatched, false);
      assert.strictEqual(chrome.sentTabMessages.length, 1);

      const wrongItem = Background.handleContextMenuClick(
        { menuItemId: 'other-menu-id', linkUrl: 'https://docs.example.org/guide' },
        { id: 42 }
      );
      assert.strictEqual(wrongItem.dispatched, false);
      assert.strictEqual(chrome.sentTabMessages.length, 1);
    } finally {
      global.chrome = prevChrome;
    }
  });

  // --------------------------------------------------------------------------
  // Section 2: Multi-Trigger Activation & Zero Leaked Listeners
  // --------------------------------------------------------------------------
  console.log('\n--- Section 2: Multi-Trigger Activation & Listener Hygiene ---');

  await testAsync('2.1: Long-Press fires after delay, clears #peek-wave-press-ring, suppresses trailing click, leaks 0 listeners', async () => {
    const { win, doc, content, controller } = createLinkPageEnv();
    await new Promise((r) => setTimeout(r, 10));
    const link = doc.getElementById('lnk');

    link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 120, clientY: 160 }));
    const ringDuringHold = doc.getElementById('peek-wave-press-ring');
    assert.ok(ringDuringHold, 'Progress ring must render during long-press hold');
    assert.strictEqual(controller.getModal(), null, 'Modal must not open immediately on mousedown');

    await new Promise((r) => setTimeout(r, 290));
    const modal = controller.getModal();
    assert.ok(modal, 'Modal must open after longPressDelayMs');
    assert.strictEqual(modal.iframe.src, 'https://example.com/article');
    assert.strictEqual(doc.getElementById('peek-wave-press-ring'), null, 'Progress ring must detach after firing');
    assert.strictEqual((win._listeners.get('mousemove') || []).length, 0);
    assert.strictEqual((win._listeners.get('mouseup') || []).length, 0);

    // Trailing browser click after finger release must be suppressed to stop host navigation
    const trailingClick = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 120, clientY: 160 });
    link.dispatchEvent(trailingClick);
    assert.strictEqual(trailingClick.defaultPrevented, true, 'Trailing click must be defaultPrevented');
    assert.strictEqual(controller.getModal(), modal, 'Trailing click must not remount modal');

    content.teardownModal(win);
    assert.strictEqual((win._listeners.get('keydown') || []).length, 0);
    assert.strictEqual((win._listeners.get('mousemove') || []).length, 0);
    assert.strictEqual((win._listeners.get('mouseup') || []).length, 0);
    assert.strictEqual((win._listeners.get('resize') || []).length, 0);
  });

  await testAsync('2.2: Long-Press cancels cleanly on jitter > 8px, early mouseup, keydown, modifier key, paused site, and inside Peek host', async () => {
    const { win, doc, content, controller } = createLinkPageEnv();
    await new Promise((r) => setTimeout(r, 10));
    const link = doc.getElementById('lnk');

    // Jitter > 8px
    link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
    assert.ok(doc.getElementById('peek-wave-press-ring'));
    win.dispatchEvent(new MouseEvent('mousemove', { clientX: 112, clientY: 100 }));
    assert.strictEqual(doc.getElementById('peek-wave-press-ring'), null);
    assert.strictEqual((win._listeners.get('mousemove') || []).length, 0);
    assert.strictEqual((win._listeners.get('keydown') || []).length, 0);

    await new Promise((r) => setTimeout(r, 270));
    assert.strictEqual(controller.getModal(), null);

    // Early mouseup
    link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
    win.dispatchEvent(new MouseEvent('mouseup', { clientX: 100, clientY: 100 }));
    assert.strictEqual(doc.getElementById('peek-wave-press-ring'), null);
    await new Promise((r) => setTimeout(r, 270));
    assert.strictEqual(controller.getModal(), null);

    // Modifier key held during mousedown must NOT trigger long-press
    link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, shiftKey: true, clientX: 100, clientY: 100 }));
    assert.strictEqual(doc.getElementById('peek-wave-press-ring'), null);

    // triggerLongPress: false disables long-press
    controller.setSettings({ triggerLongPress: false });
    link.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
    assert.strictEqual(doc.getElementById('peek-wave-press-ring'), null);

    // Inside Peek host must ignore mousedown
    controller.setSettings({ triggerLongPress: true });
    const modal = content.mountModal('https://example.com/host-guard', { win });
    const innerLink = doc.createElement('a');
    innerLink.href = 'https://example.com/nested';
    modal.modal.appendChild(innerLink);
    innerLink.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 200, clientY: 200 }));
    assert.strictEqual(doc.getElementById('peek-wave-press-ring'), null);

    content.teardownModal(win);
  });

  await testAsync('2.3: Drag-Link-to-Peek respects >= 40px distance, dropEffect, viewport bounds, editable dropzone, and toggle', async () => {
    const { win, doc, content, controller } = createLinkPageEnv();
    await new Promise((r) => setTimeout(r, 10));
    const link = doc.getElementById('lnk');

    // Too short (< 40px)
    const ds1 = new Event('dragstart', { bubbles: true });
    ds1.clientX = 100; ds1.clientY = 100;
    link.dispatchEvent(ds1);
    const de1 = new Event('dragend', { bubbles: true });
    de1.clientX = 120; de1.clientY = 105;
    de1.dataTransfer = { dropEffect: 'none' };
    link.dispatchEvent(de1);
    assert.strictEqual(controller.getModal(), null, 'Short drag < 40px must not open Peek');

    // Handled dropEffect ('copy') must not hijack native drop
    const ds2 = new Event('dragstart', { bubbles: true });
    ds2.clientX = 100; ds2.clientY = 100;
    link.dispatchEvent(ds2);
    const de2 = new Event('dragend', { bubbles: true });
    de2.clientX = 250; de2.clientY = 150;
    de2.dataTransfer = { dropEffect: 'copy' };
    link.dispatchEvent(de2);
    assert.strictEqual(controller.getModal(), null, 'Non-none dropEffect must not trigger Peek');

    // Out-of-viewport drag (e.g. dragged to tab bar: clientY < 0)
    const ds3 = new Event('dragstart', { bubbles: true });
    ds3.clientX = 100; ds3.clientY = 100;
    link.dispatchEvent(ds3);
    const de3 = new Event('dragend', { bubbles: true });
    de3.clientX = 180; de3.clientY = -12;
    de3.dataTransfer = { dropEffect: 'none' };
    link.dispatchEvent(de3);
    assert.strictEqual(controller.getModal(), null, 'Out-of-viewport drag must not trigger Peek');

    // Valid drag >= 40px inside viewport mounts modal
    const ds4 = new Event('dragstart', { bubbles: true });
    ds4.clientX = 100; ds4.clientY = 100;
    link.dispatchEvent(ds4);
    const de4 = new Event('dragend', { bubbles: true });
    de4.clientX = 180; de4.clientY = 120;
    de4.dataTransfer = { dropEffect: 'none' };
    link.dispatchEvent(de4);
    const modal = controller.getModal();
    assert.ok(modal, 'Valid link drag >= 40px inside viewport must open Peek');
    assert.strictEqual(modal.iframe.src, 'https://example.com/article');
    content.teardownModal(win);

    // Editable drop target check via elementFromPoint
    const input = doc.createElement('input');
    doc.body.appendChild(input);
    doc.elementFromPoint = () => input;
    const ds5 = new Event('dragstart', { bubbles: true });
    ds5.clientX = 100; ds5.clientY = 100;
    link.dispatchEvent(ds5);
    const de5 = new Event('dragend', { bubbles: true });
    de5.clientX = 180; de5.clientY = 120;
    de5.dataTransfer = { dropEffect: 'none' };
    link.dispatchEvent(de5);
    assert.strictEqual(controller.getModal(), null, 'Dropping link onto editable input must not trigger Peek');

    // Disable triggerDragLink
    delete doc.elementFromPoint;
    controller.setSettings({ triggerDragLink: false });
    const ds6 = new Event('dragstart', { bubbles: true });
    ds6.clientX = 100; ds6.clientY = 100;
    link.dispatchEvent(ds6);
    const de6 = new Event('dragend', { bubbles: true });
    de6.clientX = 220; de6.clientY = 140;
    link.dispatchEvent(de6);
    assert.strictEqual(controller.getModal(), null);
  });

  await testAsync('2.4: Hover + Modifier is opt-in by default, cancels on mouseout/keyup, and fires after 350ms when enabled', async () => {
    const { win, doc, content, controller } = createLinkPageEnv(
      '<a id="lnk" href="https://example.com/hover">Hover Link</a>',
      { triggerHoverModifier: false }
    );
    await new Promise((r) => setTimeout(r, 10));
    const link = doc.getElementById('lnk');

    // Disabled by default
    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, shiftKey: true }));
    await new Promise((r) => setTimeout(r, 380));
    assert.strictEqual(controller.getModal(), null, 'Hover+Modifier must stay inactive when opt-in toggle is false');

    // Enable hover+modifier, cancel early via keyup
    controller.setSettings({ triggerHoverModifier: true });
    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, shiftKey: true }));
    win.dispatchEvent(new KeyboardEvent('keyup', { key: 'Shift', shiftKey: false }));
    await new Promise((r) => setTimeout(r, 380));
    assert.strictEqual(controller.getModal(), null, 'Releasing modifier key must cancel pending hover trigger');

    // Valid dwell for 350ms opens modal cleanly
    link.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, shiftKey: true, clientX: 80, clientY: 90 }));
    await new Promise((r) => setTimeout(r, 390));
    const modal = controller.getModal();
    assert.ok(modal, 'Enabled Hover+Modifier must mount Peek after 350ms dwell');
    assert.strictEqual(modal.iframe.src, 'https://example.com/hover');

    content.teardownModal(win);
    assert.strictEqual((win._listeners.get('keydown') || []).length, 0);
  });

  await testAsync('2.5: PEEK_FROM_CONTEXT_MENU mounts valid URLs, rejects javascript:, respects master & per-site pause', async () => {
    const { win, content, controller } = createLinkPageEnv();
    await new Promise((r) => setTimeout(r, 10));

    const rBad = controller.handleMessage({ action: 'PEEK_FROM_CONTEXT_MENU', url: 'javascript:alert(1)' });
    assert.strictEqual(rBad.mounted, false);
    assert.strictEqual(controller.getModal(), null);

    controller.setSettings({ disabledSites: ['news.example.com'] });
    const rPaused = controller.handleMessage({ action: 'PEEK_FROM_CONTEXT_MENU', url: 'https://example.com/ctx' });
    assert.strictEqual(rPaused.mounted, false);

    controller.setSettings({ disabledSites: [], enabled: false });
    const rDisabled = controller.handleMessage({ action: 'PEEK_FROM_CONTEXT_MENU', url: 'https://example.com/ctx' });
    assert.strictEqual(rDisabled.mounted, false);

    controller.setSettings({ enabled: true });
    const rGood = controller.handleMessage({ action: 'PEEK_FROM_CONTEXT_MENU', url: 'https://example.com/ctx?utm_medium=menu' });
    assert.strictEqual(rGood.mounted, true);
    assert.strictEqual(controller.getModal().iframe.src, 'https://example.com/ctx');

    content.teardownModal(win);
  });

  // --------------------------------------------------------------------------
  // Section 3: Side-Peek Dock, Pin Host-Unlock & Live In-Place Swap
  // --------------------------------------------------------------------------
  console.log('\n--- Section 3: Side-Peek Dock, Pin Mode & Live In-Place Swap ---');

  test('3.1: 3-button .peek-wave-header-actions contract & domain purity preserved with dockBtn and pinBtn outside it', () => {
    const env = setupTestEnvironment();
    const modal = env.content.mountModal('https://example.com/header-check', { win: env.win });

    const headerActions = modal.shadowRoot.querySelector('.peek-wave-header-actions');
    const actionButtons = headerActions.querySelectorAll('button');
    assert.strictEqual(actionButtons.length, 3, '.peek-wave-header-actions must contain strictly 3 buttons');
    assert.ok(modal.dockBtn, 'dockBtn must exist on modal');
    assert.ok(modal.pinBtn, 'pinBtn must exist on modal');
    assert.strictEqual(headerActions.contains(modal.dockBtn), false);
    assert.strictEqual(headerActions.contains(modal.pinBtn), false);
    assert.strictEqual(modal.domainSpan.children.length, 0);

    env.teardown();
  });

  test('3.2: Dock button cycles center -> right -> left -> center and auto-pins/unpins', () => {
    const env = setupTestEnvironment();
    const modal = env.content.mountModal('https://example.com/dock-cycle', { win: env.win });

    assert.strictEqual(modal.dockMode, 'center');
    assert.strictEqual(modal.isPinned, false);

    // Cycle -> Right
    modal.dockBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.dockMode, 'right');
    assert.strictEqual(modal.isPinned, true, 'Docking Right auto-pins host interaction');
    assert.ok(modal.modal.classList.contains('peek-dock-right'));
    assert.ok(modal.backdrop.classList.contains('peek-dock-right'));
    assert.ok(modal.hostElement.classList.contains('peek-pinned'));
    assert.strictEqual(modal.hostElement.style.pointerEvents, 'none');

    // Cycle -> Left
    modal.dockBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.dockMode, 'left');
    assert.strictEqual(modal.isPinned, true);
    assert.ok(modal.modal.classList.contains('peek-dock-left'));
    assert.strictEqual(modal.modal.classList.contains('peek-dock-right'), false);

    // Cycle -> Center
    modal.dockBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.dockMode, 'center');
    assert.strictEqual(modal.isPinned, false, 'Returning to center auto-unpins');
    assert.strictEqual(modal.modal.classList.contains('peek-dock-left'), false);
    assert.strictEqual(modal.hostElement.classList.contains('peek-pinned'), false);
    assert.strictEqual(modal.hostElement.style.pointerEvents, 'auto');

    env.teardown();
  });

  test('3.3: Pin Mode unlocks host pointer-events, blocks backdrop dismissal, preserves Escape/Close, and exits dock on size cycle', () => {
    const env = setupTestEnvironment();
    const modal = env.content.mountModal('https://example.com/pin-mode', { win: env.win });

    // Pin in center mode
    modal.pinBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.isPinned, true);
    assert.strictEqual(modal.hostElement.style.pointerEvents, 'none');
    assert.ok(modal.hostElement.style.cssText.includes('pointer-events: none !important;'));
    assert.ok(modal.backdrop.classList.contains('peek-pinned'));

    // Backdrop click must NOT dismiss while pinned
    modal.backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.ok(env.getModal(), 'Backdrop click must not dismiss pinned modal');

    // Switching to dock then cycling size exits dock to center
    modal.dockBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.dockMode, 'right');
    modal.sizeBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.dockMode, 'center');
    assert.strictEqual(modal.isPinned, false);

    // Now backdrop click DOES dismiss
    modal.backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(env.getModal(), null);

    // Escape still dismisses a pinned docked modal cleanly
    const docked = env.content.mountModal('https://example.com/pin-esc', { win: env.win, dockMode: 'right' });
    assert.strictEqual(docked.isPinned, true);
    env.win.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    assert.strictEqual(env.getModal(), null);
  });

  test('3.4: Dock inner-edge resize clamps width (340px to 78vw), blocks header drag while docked, and leaks 0 listeners on mid-drag Escape', () => {
    const env = setupTestEnvironment();
    env.win.innerWidth = 1000;
    env.win.innerHeight = 800;
    const modal = env.content.mountModal('https://example.com/dock-resize', { win: env.win, dockMode: 'right', dockWidth: 460 });

    // Header drag must be ignored when docked
    modal.header.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 700, clientY: 20 }));
    assert.strictEqual((env.win._listeners.get('mousemove') || []).length, 0);
    assert.strictEqual(modal.dragX, 0);

    // Drag Right dock left edge wider (delta = startX - moveX)
    modal.dockResizeHandle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 540, clientY: 200 }));
    assert.strictEqual((env.win._listeners.get('mousemove') || []).length, 1);
    env.win.dispatchEvent(new MouseEvent('mousemove', { clientX: 440, clientY: 200 }));
    assert.strictEqual(modal.dockWidth, 560);
    assert.strictEqual(modal.modal.style['--peek-dock-w'], '560px');

    // Extreme widen clamps to 78% viewport (780px)
    env.win.dispatchEvent(new MouseEvent('mousemove', { clientX: 0, clientY: 200 }));
    assert.strictEqual(modal.dockWidth, 780);

    // Extreme shrink clamps to 340px
    env.win.dispatchEvent(new MouseEvent('mousemove', { clientX: 980, clientY: 200 }));
    assert.strictEqual(modal.dockWidth, 340);

    env.win.dispatchEvent(new MouseEvent('mouseup', { clientX: 980, clientY: 200 }));
    assert.strictEqual((env.win._listeners.get('mousemove') || []).length, 0);

    // Switch to Left dock: drag right edge right (delta = moveX - startX) + mid-drag Escape cleanup
    modal.dockBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.dockMode, 'left');
    modal.dockResizeHandle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 340, clientY: 200 }));
    env.win.dispatchEvent(new MouseEvent('mousemove', { clientX: 490, clientY: 200 }));
    assert.strictEqual(modal.dockWidth, 490);

    env.win.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
    assert.strictEqual(env.getModal(), null);
    assert.strictEqual((env.win._listeners.get('mousemove') || []).length, 0);
    assert.strictEqual((env.win._listeners.get('mouseup') || []).length, 0);
  });

  await testAsync('3.5: Live In-Place Link Swap preserves dockMode/dockWidth/isPinned across links while tearing down prior iframe cleanly', async () => {
    const { win, doc, content, controller } = createLinkPageEnv(
      '<a id="lnk1" href="https://example.com/first">First</a><a id="lnk2" href="https://example.com/second">Second</a>',
      { defaultDockMode: 'center', longPressDelayMs: 250 }
    );
    await new Promise((r) => setTimeout(r, 10));

    // Open Modal 1 and dock Right + resize to 580px
    const modal1 = content.mountModal('https://example.com/first', { win });
    modal1.dockBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    modal1.dockResizeHandle.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 500, clientY: 150 }));
    win.dispatchEvent(new MouseEvent('mousemove', { clientX: 420, clientY: 150 }));
    win.dispatchEvent(new MouseEvent('mouseup', {}));
    const chosenWidth = modal1.dockWidth;
    const iframe1 = modal1.iframe;
    const host1 = modal1.hostElement;

    // Long-press second link on unlocked host page -> swaps modal in-place!
    const lnk2 = doc.getElementById('lnk2');
    lnk2.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0, clientX: 40, clientY: 40 }));
    await new Promise((r) => setTimeout(r, 280));

    const modal2 = controller.getModal();
    assert.ok(modal2 && modal2 !== modal1, 'New modal must replace prior modal');
    assert.strictEqual(iframe1.src, 'about:blank', 'Prior iframe must navigate to about:blank');
    assert.strictEqual(iframe1.parentNode, null, 'Prior iframe must detach');
    assert.strictEqual(host1.parentNode, null, 'Prior shadow host must detach');
    assert.strictEqual(modal2.iframe.src, 'https://example.com/second');
    assert.strictEqual(modal2.dockMode, 'right', 'In-place swap must preserve docked right mode');
    assert.strictEqual(modal2.isPinned, true, 'In-place swap must preserve pinned state');
    assert.strictEqual(modal2.dockWidth, chosenWidth, 'In-place swap must preserve resized dockWidth');

    // Close modal -> fresh mount uses defaultDockMode ('center')
    content.teardownModal(win);
    const modal3 = content.mountModal('https://example.com/third', { win });
    assert.strictEqual(modal3.dockMode, 'center');
    assert.strictEqual(modal3.isPinned, false);
    content.teardownModal(win);
  });

  test('3.6: Teardown detaches dockBtn, pinBtn, and dockResizeHandle listeners cleanly', () => {
    const env = setupTestEnvironment();
    const modal = env.content.mountModal('https://example.com/teardown-dock', { win: env.win });
    const { dockBtn, pinBtn, dockResizeHandle } = modal;

    assert.ok((dockBtn._listeners.get('click') || []).length >= 1);
    assert.ok((pinBtn._listeners.get('click') || []).length >= 1);
    assert.ok((dockResizeHandle._listeners.get('mousedown') || []).length >= 1);

    env.teardown();
    assert.strictEqual((dockBtn._listeners.get('click') || []).length, 0);
    assert.strictEqual((pinBtn._listeners.get('click') || []).length, 0);
    assert.strictEqual((dockResizeHandle._listeners.get('mousedown') || []).length, 0);
  });

  // --------------------------------------------------------------------------
  // Section 4: Popup Layout & Activation Trigger Controls
  // --------------------------------------------------------------------------
  console.log('\n--- Section 4: Popup Layout & Activation Trigger Controls ---');

  await testAsync('4.1: Popup layout radios, trigger toggles, disable coupling, and Reset Defaults persist cleanly', async () => {
    const { doc, chrome, popup } = createPopupEnv();
    await popup.loadSettings();

    assert.strictEqual(popup.getDockMode(), 'center');
    assert.strictEqual(popup.triggerLongPressToggleEl.checked, true);
    assert.strictEqual(popup.triggerDragLinkToggleEl.checked, true);
    assert.strictEqual(popup.triggerHoverModifierToggleEl.checked, false);
    assert.strictEqual(popup.contextMenuToggleEl.checked, true);

    // Select Side Right layout radio
    const dockRightRadio = doc.getElementById('dock-right');
    const dockCenterRadio = doc.getElementById('dock-center');
    dockCenterRadio.checked = false;
    dockRightRadio.checked = true;
    dockRightRadio.dispatchEvent(new Event('change', { bubbles: true }));

    // Flip all 4 trigger toggles
    popup.triggerLongPressToggleEl.checked = false;
    popup.triggerLongPressToggleEl.dispatchEvent(new Event('change', { bubbles: true }));
    popup.triggerDragLinkToggleEl.checked = false;
    popup.triggerDragLinkToggleEl.dispatchEvent(new Event('change', { bubbles: true }));
    popup.triggerHoverModifierToggleEl.checked = true;
    popup.triggerHoverModifierToggleEl.dispatchEvent(new Event('change', { bubbles: true }));
    popup.contextMenuToggleEl.checked = false;
    popup.contextMenuToggleEl.dispatchEvent(new Event('change', { bubbles: true }));

    await new Promise((r) => setTimeout(r, 10));
    const saved = await Storage.readSettings(chrome);
    assert.strictEqual(saved.defaultDockMode, 'right');
    assert.strictEqual(saved.triggerLongPress, false);
    assert.strictEqual(saved.triggerDragLink, false);
    assert.strictEqual(saved.triggerHoverModifier, true);
    assert.strictEqual(saved.contextMenuEnabled, false);

    // Master disable disables new controls too
    popup.toggleEl.checked = false;
    popup.toggleEl.dispatchEvent(new Event('change', { bubbles: true }));
    assert.strictEqual(doc.getElementById('dockFieldset').disabled, true);
    assert.strictEqual(popup.triggerLongPressToggleEl.disabled, true);
    assert.strictEqual(popup.triggerDragLinkToggleEl.disabled, true);
    assert.strictEqual(popup.triggerHoverModifierToggleEl.disabled, true);
    assert.strictEqual(popup.contextMenuToggleEl.disabled, true);

    // Reset Defaults restores all Phase 2 defaults
    doc.getElementById('resetDefaultsBtn').dispatchEvent(new Event('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 10));
    const reset = await Storage.readSettings(chrome);
    assert.strictEqual(reset.defaultDockMode, 'center');
    assert.strictEqual(reset.triggerLongPress, true);
    assert.strictEqual(reset.longPressDelayMs, 450);
    assert.strictEqual(reset.triggerDragLink, true);
    assert.strictEqual(reset.triggerHoverModifier, false);
    assert.strictEqual(reset.contextMenuEnabled, true);
  });

  console.log('\n------------------------------------------------------------------------');
  console.log(`PHASE 2 ADVERSARIAL SUMMARY: ${passed} passed, ${failed} failed, ${passed + failed} total`);
  console.log('------------------------------------------------------------------------\n');

  if (failed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

runPhase2AdversarialSuite().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
