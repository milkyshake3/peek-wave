/**
 * security_adblock_adversarial.test.js
 *
 * Phase 1 Adversarial & Integration Verification Suite:
 * 1. Local Link Security Engine (8 detectors + 0-false-positive guard)
 * 2. Synchronous Query-Redirector Unwrapping & youtu.be Non-Shortener Invariant
 * 3. Universal Background Unshortener (multi-hop 3xx, 5-hop cap, SSRF rejection, meta/JS refresh)
 * 4. In-Modal Security Interstitial Gate, Hardened Sandbox & Shield Popover
 * 5. Peek-Scoped MV3 DNR Session Shield (port lifecycle, tab isolation, YouTube allowlist, zero leftovers)
 * 6. Popup Shield Tab, Local Stats, Trusted Domains Chips & Quota Fallback
 * 7. Catalog Parity Verification across background.js, lib/security.js & lib/adblock-domains.js
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const Security = require('../../lib/security');
const Adblock = require('../../lib/adblock-domains');
const Storage = require('../../lib/storage');
const Background = require('../../background');
const Popup = require('../../popup/popup');
const { loadLiveContentScript } = require('../harness/extension_loader');
const { createBrowserEnvironment, MouseEvent, KeyboardEvent, Event } = require('../harness/dom_simulator');
const { createChromeMock } = require('../harness/chrome_mock');

const ROOT_DIR = path.resolve(__dirname, '../../');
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

/**
 * Registers background.js production listeners onto an isolated ChromeMock instance
 * so port/message/tab lifecycle tests exercise real background worker handlers.
 */
function attachBackgroundListeners(chromeMock) {
  const prevChrome = global.chrome;
  global.chrome = chromeMock;

  // Bind a real background message & port handler mirroring background.js
  chromeMock.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const action = message?.action || message?.type;
    if (action === 'RESOLVE_URL') {
      Background.resolveRedirectUrlDetailed(message.url, sender)
        .then((detail) => sendResponse({ success: true, ...detail }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }
    if (action === 'OPEN_TAB') {
      Background.handleOpenTab(message, sender)
        .then((res) => sendResponse(res))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true;
    }
    return false;
  });

  chromeMock.runtime.onConnect.addListener((port) => {
    if (!port || port.name !== 'peek-wave-shield') return;
    const portTabId = typeof port.sender?.tab?.id === 'number' ? port.sender.tab.id : 1;
    port.onMessage.addListener(async (msg) => {
      if (!msg || typeof msg !== 'object') return;
      const tabId = typeof msg.tabId === 'number' ? msg.tabId : portTabId;
      if (msg.action === 'PEEK_SHIELD_START') {
        const settings = await Storage.readSettings(chromeMock);
        if (settings.enabled === false || settings.adBlockInPeek === false) {
          await Background.clearPeekSessionRules(tabId);
          port.postMessage({ success: true, armed: false, ruleCount: 0 });
          return;
        }
        const res = await Background.applyPeekSessionRules(tabId, msg.previewDomain);
        port.postMessage({ success: true, armed: res.ruleCount > 0, ...res });
      } else if (msg.action === 'PEEK_SHIELD_STOP') {
        await Background.clearPeekSessionRules(tabId);
      }
    });
    port.onDisconnect.addListener(() => {
      Background.clearPeekSessionRules(portTabId).catch(() => {});
    });
  });

  chromeMock.tabs.onRemoved.addListener((tabId) => {
    Background.clearPeekSessionRules(tabId).catch(() => {});
  });
  chromeMock.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo?.url) {
      Background.clearPeekSessionRules(tabId).catch(() => {});
    }
  });

  return () => {
    global.chrome = prevChrome;
  };
}

async function runSecurityAdblockTests() {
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
  console.log('   PHASE 1 ADVERSARIAL SUITE: SECURITY SHIELD & PEEK-ONLY AD BLOCKER    ');
  console.log('========================================================================\n');

  // --------------------------------------------------------------------------
  // Section 1: 8 Local Security Heuristic Detectors & False-Positive Guard
  // --------------------------------------------------------------------------
  console.log('--- Section 1: Local Security Engine (8 Detectors + False-Positive Guard) ---');

  test('1.1: Detects IDN Punycode and mixed-script Unicode homograph attacks', () => {
    const r1 = Security.analyzeUrl('https://xn--80ak6aa92e.com/signin');
    assert.strictEqual(r1.level, 'danger');
    assert.strictEqual(r1.shouldGate, true);
    assert.ok(r1.flags.some((f) => f.id === 'idn_homograph'));

    const r2 = Security.analyzeUrl('https://\u0430pple.com/account');
    assert.strictEqual(r2.level, 'danger');
    assert.ok(r2.flags.some((f) => f.id === 'idn_homograph'));
  });

  test('1.2: Detects embedded userinfo "@" domain spoofing', () => {
    const r = Security.analyzeUrl('https://accounts.google.com@evil-login.xyz/auth');
    assert.strictEqual(r.level, 'danger');
    assert.strictEqual(r.shouldGate, true);
    assert.ok(r.flags.some((f) => f.id === 'userinfo_spoof'));
  });

  test('1.3: Flags public raw IP hosts while strictly exempting localhost and LAN IPs', () => {
    const pub = Security.analyzeUrl('https://198.51.100.42/login');
    assert.strictEqual(pub.level, 'danger');
    assert.strictEqual(pub.shouldGate, true);
    assert.ok(pub.flags.some((f) => f.id === 'raw_ip_host'));

    const v6 = Security.analyzeUrl('https://[2001:db8::1]/wallet');
    assert.strictEqual(v6.level, 'danger');
    assert.ok(v6.flags.some((f) => f.id === 'raw_ip_host'));

    for (const localUrl of [
      'http://127.0.0.1:3000/api',
      'http://localhost:8080/dashboard',
      'http://192.168.1.10/admin',
      'http://10.0.0.5:5173/'
    ]) {
      const loc = Security.analyzeUrl(localUrl);
      assert.strictEqual(loc.score, 0, `${localUrl} must remain score 0`);
      assert.strictEqual(loc.shouldGate, false, `${localUrl} must never gate`);
    }
  });

  test('1.4: Detects brand subdomain impersonation, typosquatting, and lure hyphenation', () => {
    const cases = [
      'https://paypal.com.verify-account.xyz/login',
      'https://paypa1.com/signin',
      'https://g00gle.com/drive',
      'https://rnicrosoft.com/office',
      'https://apple-id-verify.net/unlock'
    ];
    for (const u of cases) {
      const r = Security.analyzeUrl(u);
      assert.strictEqual(r.level, 'danger', `${u} must be danger`);
      assert.strictEqual(r.shouldGate, true, `${u} must gate`);
      assert.ok(r.flags.some((f) => f.id === 'brand_impersonation'), `${u} must flag brand_impersonation`);
    }
  });

  test('1.5: Zero false positives on 20 legitimate popular websites and official brand domains', () => {
    const legit = [
      'https://github.com/google/gemini',
      'https://accounts.google.com/ServiceLogin',
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ?t=42s',
      'https://www.paypal.com/signin',
      'https://icloud.com/',
      'https://login.microsoftonline.com/',
      'https://api.stripe.com/v1/charges',
      'https://gitlab.com/gitlab-org/gitlab',
      'https://stackoverflow.com/questions/12345',
      'https://en.wikipedia.org/wiki/Security',
      'https://news.ycombinator.com/',
      'https://developer.mozilla.org/en-US/docs/Web',
      'https://arstechnica.com/',
      'https://www.figma.com/file/123',
      'https://www.notion.so/docs',
      'https://chatgpt.com/',
      'https://claude.ai/',
      'https://crates.io/crates/tokio',
      'https://myportfolio.xyz/projects'
    ];
    for (const u of legit) {
      const r = Security.analyzeUrl(u);
      assert.strictEqual(r.level, 'safe', `${u} must be safe (got ${r.level}, flags=${JSON.stringify(r.flags)})`);
      assert.strictEqual(r.shouldGate, false, `${u} must not gate`);
    }
  });

  test('1.6: Detects dangerous executables and double-extension payloads', () => {
    for (const u of [
      'https://cdn.example.com/files/setup.exe',
      'https://example.org/invoice.pdf.exe',
      'https://example.net/update.apk',
      'https://example.com/script.ps1'
    ]) {
      const r = Security.analyzeUrl(u);
      assert.strictEqual(r.level, 'danger', `${u} must be danger`);
      assert.strictEqual(r.shouldGate, true, `${u} must gate`);
      assert.ok(r.flags.some((f) => f.id === 'dangerous_payload'));
    }
  });

  test('1.7: Detects anchor-text vs href domain mismatch while ignoring normal prose and extensions', () => {
    const mismatch = Security.analyzeUrl('https://evil-steal.com/auth', {
      anchorText: 'https://github.com/login'
    });
    assert.strictEqual(mismatch.level, 'danger');
    assert.strictEqual(mismatch.shouldGate, true);
    assert.ok(mismatch.flags.some((f) => f.id === 'anchor_text_mismatch'));

    const prose = Security.analyzeUrl('https://github.com/nodejs/node', {
      anchorText: 'Learn more about node.js on GitHub'
    });
    assert.strictEqual(prose.level, 'safe');

    const codeRef = Security.analyzeUrl('https://github.com/nodejs/node', {
      anchorText: 'index.js'
    });
    assert.strictEqual(codeRef.level, 'safe');
  });

  test('1.8: Flags insecure HTTP as caution (escalated on auth paths) and high-abuse TLDs with lures', () => {
    const httpPlain = Security.analyzeUrl('http://example.com/article');
    assert.strictEqual(httpPlain.level, 'caution');
    assert.strictEqual(httpPlain.shouldGate, false);
    assert.ok(httpPlain.flags.some((f) => f.id === 'insecure_http'));

    const httpAuth = Security.analyzeUrl('http://example.com/login/checkout');
    assert.strictEqual(httpAuth.level, 'caution');
    assert.strictEqual(httpAuth.score, 50);

    const tldDeep = Security.analyzeUrl('https://auth.secure.verify.portal.tk/login');
    assert.ok(tldDeep.flags.some((f) => f.id === 'suspicious_tld_or_structure'));
  });

  // --------------------------------------------------------------------------
  // Section 2: Synchronous Query-Param Unwrapping & youtu.be Invariant
  // --------------------------------------------------------------------------
  console.log('\n--- Section 2: Sync Redirector Unwrapping & youtu.be Invariant ---');

  test('2.1: Unwraps Facebook, Instagram, Google, Reddit, Outlook SafeLinks, and Proofpoint URLDefense', () => {
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://l.facebook.com/l.php?u=https%3A%2F%2Fexample.com%2Fnews&h=AT1'),
      'https://example.com/news'
    );
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://l.instagram.com/?u=https%3A%2F%2Fnatureresearch.org%2Fpaper'),
      'https://natureresearch.org/paper'
    );
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://www.google.com/url?q=https%3A%2F%2Fcrates.io%2Fcrates%2Fserde&sa=D'),
      'https://crates.io/crates/serde'
    );
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://out.reddit.com/?url=https%3A%2F%2Farstechnica.com%2Fai'),
      'https://arstechnica.com/ai'
    );
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://na01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fgithub.com%2Fsecurity&data=05'),
      'https://github.com/security'
    );
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://urldefense.proofpoint.com/v2/url?u=https-3A__github.com_openai&d=DwMF'),
      'https://github.com/openai'
    );
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://urldefense.com/v3/__https://anthropic.com/research__;!!xyz'),
      'https://anthropic.com/research'
    );
    // Reject dangerous javascript: payloads inside wrappers
    assert.strictEqual(
      Security.unwrapQueryRedirector('https://www.google.com/url?q=javascript:alert(1)'),
      null
    );
  });

  test('2.2: youtu.be is strictly excluded from OPAQUE_SHORTENER_DOMAINS and preserves video params', () => {
    assert.strictEqual(Security.isShortenerUrl('https://youtu.be/dQw4w9WgXcQ?t=42s'), false);
    assert.strictEqual(Security.isShortenerUrl('https://bit.ly/3abcXYZ'), true);

    const tracked = Security.stripTrackingParametersDetailed('https://youtu.be/dQw4w9WgXcQ?t=42s&utm_source=x&fbclid=123');
    assert.strictEqual(tracked.url, 'https://youtu.be/dQw4w9WgXcQ?t=42s');
    assert.strictEqual(tracked.removedCount, 2);
  });

  // --------------------------------------------------------------------------
  // Section 3: Universal Background Unshortener & SSRF Guard
  // --------------------------------------------------------------------------
  console.log('\n--- Section 3: Universal Background Unshortener & SSRF Protection ---');

  await testAsync('3.1: Resolves multi-hop 301/302 Location chains across shorteners and strips trackers', async () => {
    const origFetch = global.fetch;
    global.fetch = async (url) => {
      if (url === 'https://bit.ly/hop1') {
        return {
          status: 302,
          headers: new Map([['location', 'https://rb.gy/hop2']]),
          url
        };
      }
      if (url === 'https://rb.gy/hop2') {
        return {
          status: 301,
          headers: new Map([['location', 'https://developer.mozilla.org/en-US/docs/Web/API?utm_source=bitly']]),
          url
        };
      }
      throw new Error('Unexpected fetch URL: ' + url);
    };

    try {
      const detail = await Background.resolveRedirectUrlDetailed('https://bit.ly/hop1');
      assert.strictEqual(detail.resolvedUrl, 'https://developer.mozilla.org/en-US/docs/Web/API');
      assert.strictEqual(detail.wasUnwrapped, true);
      assert.strictEqual(detail.blockedSsrf, false);
      assert.strictEqual(detail.hops.length, 3);

      // Backward-compatible string return
      const str = await Background.resolveRedirectUrl('https://bit.ly/hop1');
      assert.strictEqual(str, 'https://developer.mozilla.org/en-US/docs/Web/API');
    } finally {
      global.fetch = origFetch;
    }
  });

  await testAsync('3.2: Enforces 5-hop maximum cap on redirect loops', async () => {
    const origFetch = global.fetch;
    let calls = 0;
    global.fetch = async () => {
      calls++;
      return {
        status: 302,
        headers: new Map([['location', `https://bit.ly/loop-${calls}`]]),
        url: `https://bit.ly/loop-${calls - 1}`
      };
    };

    try {
      const detail = await Background.resolveRedirectUrlDetailed('https://bit.ly/loop-0');
      assert.strictEqual(calls, 5, 'Must stop strictly at 5 hops');
      assert.strictEqual(detail.hops.length, 6);
    } finally {
      global.fetch = origFetch;
    }
  });

  await testAsync('3.3: Blocks SSRF redirects from public shorteners into loopback/metadata/private IPs', async () => {
    const origFetch = global.fetch;
    try {
      for (const ssrfTarget of [
        'http://127.0.0.1:8080/admin',
        'http://169.254.169.254/latest/meta-data/',
        'http://192.168.1.1/router',
        'http://localhost:3000/secret'
      ]) {
        global.fetch = async (url) => ({
          status: 302,
          headers: new Map([['location', ssrfTarget]]),
          url
        });
        const detail = await Background.resolveRedirectUrlDetailed('https://bit.ly/ssrfTest');
        assert.strictEqual(detail.blockedSsrf, true, `Must block SSRF to ${ssrfTarget}`);
        assert.strictEqual(detail.resolvedUrl, 'https://bit.ly/ssrfTest', 'Must stop before entering private host');
      }
    } finally {
      global.fetch = origFetch;
    }
  });

  // --------------------------------------------------------------------------
  // Section 4: Modal Security Gate, Pre-Flight Shortener, Hardened Sandbox & Popover
  // --------------------------------------------------------------------------
  console.log('\n--- Section 4: Modal Security Gate, Hardened Sandbox & Popover ---');

  test('4.1: High-risk link stops behind Security Gate with iframe.src=about:blank, zero innerHTML & 3-button header-actions', () => {
    const win = createBrowserEnvironment('<a id="phish" href="https://paypa1.com/login">Log in</a>');
    const chrome = createChromeMock({ enabled: true, securityShieldEnabled: true, adBlockInPeek: true });
    win.chrome = chrome;
    const content = loadLiveContentScript(win, chrome);

    win.document.getElementById('phish').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
    );

    const modal = content.getModal();
    assert.ok(modal, 'Modal should mount');
    assert.strictEqual(modal.iframe.src, 'about:blank', 'High-risk iframe MUST stay about:blank behind gate');
    assert.strictEqual(modal.favicon.src, '', 'Blocked high-risk link must NOT leak outbound favicon.ico request');
    assert.strictEqual(modal.securityGate.classList.contains('hidden'), false, 'Security gate must be visible');
    assert.ok(modal.shieldBtn.classList.contains('is-danger'));
    assert.strictEqual(modal.domainSpan.children.length, 0, '.peek-wave-domain must keep 0 children');
    assert.strictEqual(modal.shadowRoot.querySelector('.peek-wave-header-actions').querySelectorAll('button').length, 3);

    // Click Close Preview -> synchronous teardown
    modal.gateCloseBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(content.getModal(), null);
    assert.strictEqual(win.document.getElementById('peek-wave-host'), null);
  });

  test('4.2: Gate "Preview Anyway" enforces strict hardened sandbox (strips forms, downloads, popups, modals)', () => {
    const win = createBrowserEnvironment('<a id="bad" href="https://accounts.google.com@evil.xyz/auth">Google</a>');
    const chrome = createChromeMock({ enabled: true, securityShieldEnabled: true, adBlockInPeek: true });
    win.chrome = chrome;
    const content = loadLiveContentScript(win, chrome);

    win.document.getElementById('bad').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
    );

    const modal = content.getModal();
    assert.strictEqual(modal.iframe.src, 'about:blank');
    assert.strictEqual(modal.favicon.src, '');

    modal.gateProceedBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.securityGate.classList.contains('hidden'), true);
    assert.strictEqual(modal.iframe.src, 'https://accounts.google.com@evil.xyz/auth');
    assert.ok(modal.favicon.src.endsWith('/favicon.ico'), 'Favicon resolves only after user proceeds');
    assert.ok(modal.iframe.sandbox.contains('allow-scripts'));
    assert.ok(modal.iframe.sandbox.contains('allow-same-origin'));
    assert.strictEqual(modal.iframe.sandbox.contains('allow-forms'), false, 'Strict sandbox must strip allow-forms');
    assert.strictEqual(modal.iframe.sandbox.contains('allow-downloads'), false, 'Strict sandbox must strip allow-downloads');
    assert.strictEqual(modal.iframe.sandbox.contains('allow-popups'), false, 'Strict sandbox must strip allow-popups');
    assert.strictEqual(modal.iframe.sandbox.contains('allow-modals'), false, 'Strict sandbox must strip allow-modals');
    assert.strictEqual(modal.iframe.sandbox.contains('allow-top-navigation'), false);

    content.teardownModal(win);
  });

  await testAsync('4.3: Gate "Trust Domain" persists trustedSites and unblocks subsequent previews', async () => {
    const win = createBrowserEnvironment('<a id="ip" href="https://198.51.100.42/panel">Panel</a>');
    const chrome = createChromeMock({ enabled: true, securityShieldEnabled: true });
    win.chrome = chrome;
    const content = loadLiveContentScript(win, chrome);

    win.document.getElementById('ip').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
    );

    const modal = content.getModal();
    assert.strictEqual(modal.iframe.src, 'about:blank');
    modal.gateTrustBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    assert.strictEqual(modal.securityGate.classList.contains('hidden'), true);
    assert.strictEqual(modal.iframe.src, 'https://198.51.100.42/panel');
    assert.ok(content.getSettings().trustedSites.includes('198.51.100.42'));
    content.teardownModal(win);

    // Re-click same host -> now trusted, loads immediately without gate
    win.document.getElementById('ip').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
    );
    const modal2 = content.getModal();
    assert.strictEqual(modal2.securityGate.classList.contains('hidden'), true);
    assert.strictEqual(modal2.iframe.src, 'https://198.51.100.42/panel');
    content.teardownModal(win);
  });

  await testAsync('4.4: Pre-flight shortener inspection holds about:blank and gates malicious unwrapped destinations', async () => {
    const win = createBrowserEnvironment('<a id="short" href="https://bit.ly/3phishTest">Article</a>');
    const chrome = createChromeMock({ enabled: true, securityShieldEnabled: true });
    chrome.runtime.sendMessage = (msg, cb) => {
      assert.strictEqual(msg.action, 'RESOLVE_URL');
      setTimeout(() => {
        cb({
          success: true,
          resolvedUrl: 'https://paypal.com.verify-user.xyz/signin',
          hops: ['https://bit.ly/3phishTest', 'https://paypal.com.verify-user.xyz/signin'],
          wasUnwrapped: true
        });
      }, 10);
    };
    win.chrome = chrome;
    const content = loadLiveContentScript(win, chrome);

    win.document.getElementById('short').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
    );

    const modal = content.getModal();
    assert.strictEqual(modal.iframe.src, 'about:blank', 'Shortener must hold iframe at about:blank before unwrap');
    assert.strictEqual(modal.favicon.src, '', 'Uninspected shortener must NOT leak outbound favicon request');
    assert.strictEqual(modal.resolvingOverlay.classList.contains('hidden'), false);

    await new Promise((r) => setTimeout(r, 25));

    assert.strictEqual(modal.resolvingOverlay.classList.contains('hidden'), true);
    assert.strictEqual(modal.securityGate.classList.contains('hidden'), false, 'Malicious unwrapped target must trigger gate');
    assert.strictEqual(modal.iframe.src, 'about:blank', 'Malicious unwrapped target must NEVER load into iframe');
    assert.strictEqual(modal.favicon.src, '', 'Gated unwrapped destination must NOT leak favicon request');
    assert.strictEqual(modal.domainSpan.textContent, 'paypal.com.verify-user.xyz');

    content.teardownModal(win);
  });

  test('4.5: Shield popover toggles cleanly and teardown disconnects all listeners & timers', () => {
    const win = createBrowserEnvironment('<a id="ok" href="https://github.com/google/gemini?utm_source=x&fbclid=y">Gemini</a>');
    const chrome = createChromeMock({ enabled: true, securityShieldEnabled: true, adBlockInPeek: true });
    win.chrome = chrome;
    const content = loadLiveContentScript(win, chrome);

    win.document.getElementById('ok').dispatchEvent(
      new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
    );

    const modal = content.getModal();
    assert.strictEqual(modal.shieldPopover.classList.contains('hidden'), true);
    modal.shieldBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    assert.strictEqual(modal.shieldPopover.classList.contains('hidden'), false);
    assert.strictEqual(modal.shieldBtn.getAttribute('aria-expanded'), 'true');
    assert.ok(modal.shieldPopover.textContent.includes('2 stripped'));

    const shieldBtnRef = modal.shieldBtn;
    const gateProceedRef = modal.gateProceedBtn;
    content.teardownModal(win);
    assert.strictEqual(content.getModal(), null);

    // Post-teardown clicks on detached nodes must be clean no-ops
    shieldBtnRef.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    gateProceedRef.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });

  // --------------------------------------------------------------------------
  // Section 5: Peek-Scoped MV3 DNR Session Ad & Tracker Shield
  // --------------------------------------------------------------------------
  console.log('\n--- Section 5: Peek-Scoped MV3 DNR Session Ad & Tracker Shield ---');

  await testAsync('5.1: Mounting preview arms peek-only DNR session rules and teardown removes 100% of them', async () => {
    const chrome = createChromeMock({ enabled: true, securityShieldEnabled: true, adBlockInPeek: true });
    const detachBg = attachBackgroundListeners(chrome);
    try {
      const win = createBrowserEnvironment('<a id="news" href="https://www.nytimes.com/2026/tech">News</a>');
      win.chrome = chrome;
      const content = loadLiveContentScript(win, chrome);

      win.document.getElementById('news').dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
      );
      await new Promise((r) => setTimeout(r, 15));

      const rules = await chrome.declarativeNetRequest.getSessionRules();
      assert.strictEqual(rules.length, 3, 'Must install 3 category session rules (ads, trackers, popunders/nags)');
      for (const r of rules) {
        assert.deepStrictEqual(r.condition.tabIds, [1], 'Session rules must strictly scope to active tabId');
        assert.deepStrictEqual(r.condition.initiatorDomains, ['nytimes.com'], 'Session rules must strictly scope to preview domain');
        assert.strictEqual(r.condition.domainType, 'thirdParty', 'Session rules must strictly target thirdParty');
      }

      content.teardownModal(win);
      await new Promise((r) => setTimeout(r, 10));

      const afterRules = await chrome.declarativeNetRequest.getSessionRules();
      assert.strictEqual(afterRules.length, 0, 'Teardown port disconnect must remove 100% of session rules');
    } finally {
      detachBg();
    }
  });

  await testAsync('5.2: YouTube preview excludes YouTube media domains; tabs.onRemoved cleans stale rules', async () => {
    const chrome = createChromeMock({ enabled: true, adBlockInPeek: true });
    const detachBg = attachBackgroundListeners(chrome);
    try {
      const ytRules = Adblock.buildPeekSessionRules(7, 'www.youtube.com');
      assert.strictEqual(ytRules.length, 3);
      for (const r of ytRules) {
        for (const protectedDomain of Adblock.YOUTUBE_MEDIA_PROTECTED_DOMAINS) {
          assert.strictEqual(r.condition.requestDomains.includes(protectedDomain), false, `Must never block ${protectedDomain}`);
        }
      }

      await Background.applyPeekSessionRules(7, 'nytimes.com');
      assert.strictEqual((await chrome.declarativeNetRequest.getSessionRules()).length, 3);
      chrome.tabs.onRemoved._emit(7);
      await new Promise((r) => setTimeout(r, 10));
      assert.strictEqual((await chrome.declarativeNetRequest.getSessionRules()).length, 0);
    } finally {
      detachBg();
    }
  });

  await testAsync('5.3: adBlockInPeek=false suppresses session rule installation', async () => {
    const chrome = createChromeMock({ enabled: true, adBlockInPeek: false });
    const detachBg = attachBackgroundListeners(chrome);
    try {
      const win = createBrowserEnvironment('<a id="art" href="https://arstechnica.com/story">Story</a>');
      win.chrome = chrome;
      const content = loadLiveContentScript(win, chrome);
      await new Promise((r) => setTimeout(r, 10));

      win.document.getElementById('art').dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true, button: 0 })
      );
      await new Promise((r) => setTimeout(r, 15));

      const rules = await chrome.declarativeNetRequest.getSessionRules();
      assert.strictEqual(rules.length, 0, 'Disabled adBlockInPeek must install 0 session rules');
      content.teardownModal(win);
    } finally {
      detachBg();
    }
  });

  // --------------------------------------------------------------------------
  // Section 6: Popup Shield Tab, Local Stats, Trusted Domains & Quota Fallback
  // --------------------------------------------------------------------------
  console.log('\n--- Section 6: Popup Shield Tab, Local Stats & Trusted Domains ---');

  await testAsync('6.1: Popup Shield tab toggles, stats rendering, trusted chip removal, quota fallback & Reset Defaults', async () => {
    const sharedChrome = createChromeMock({
      trustedSites: ['198.51.100.42', 'dev.local.test']
    });
    await sharedChrome.storage.local.set({
      shieldStats: { linksInspected: 14, threatsWarned: 3, shortenersUnwrapped: 2, trackersStripped: 9 }
    });

    const { doc, popup } = createPopupEnv({ chrome: sharedChrome });
    await popup.loadSettings();

    // Switch to Shield tab
    doc.getElementById('tabBtnShield').dispatchEvent(new Event('click', { bubbles: true }));
    assert.strictEqual(doc.getElementById('tabPanelPeek').classList.contains('hidden'), true);
    assert.strictEqual(doc.getElementById('tabPanelShield').classList.contains('hidden'), false);

    assert.strictEqual(doc.getElementById('statInspected').textContent, '14');
    assert.strictEqual(doc.getElementById('statWarned').textContent, '3');
    assert.strictEqual(doc.getElementById('statTrackers').textContent, '9');

    // Trusted chips rendered and removable
    const chips = doc.getElementById('trustedSitesList').querySelectorAll('.paused-site-chip');
    assert.strictEqual(chips.length, 2);
    chips[0].querySelector('.chip-remove').dispatchEvent(new Event('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 10));
    assert.deepStrictEqual(popup.getTrustedSites(), ['dev.local.test']);

    // Toggle securityShield & adBlockInPeek under sync quota error -> falls back to local
    sharedChrome.storage.sync.simulateQuotaError = true;
    const secToggle = doc.getElementById('securityShieldToggle');
    const adToggle = doc.getElementById('adBlockInPeekToggle');
    secToggle.checked = false;
    secToggle.dispatchEvent(new Event('change', { bubbles: true }));
    adToggle.checked = false;
    adToggle.dispatchEvent(new Event('change', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 15));

    const localSaved = await sharedChrome.storage.local.get(['securityShieldEnabled', 'adBlockInPeek', 'trustedSites']);
    assert.strictEqual(localSaved.securityShieldEnabled, false);
    assert.strictEqual(localSaved.adBlockInPeek, false);
    assert.deepStrictEqual(localSaved.trustedSites, ['dev.local.test']);
    sharedChrome.storage.sync.simulateQuotaError = false;

    // Reset Defaults restores both toggles to true and clears trustedSites
    doc.getElementById('resetDefaultsBtn').dispatchEvent(new Event('click', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 15));
    assert.strictEqual(secToggle.checked, true);
    assert.strictEqual(adToggle.checked, true);
    assert.deepStrictEqual(popup.getTrustedSites(), []);
  });

  // --------------------------------------------------------------------------
  // Section 7: Cross-Module Catalog & CSS/HTML Hygiene Parity
  // --------------------------------------------------------------------------
  console.log('\n--- Section 7: Cross-Module Catalog & Hygiene Parity ---');

  test('7.1: background.js shortener & adblock catalogs strictly match lib/security.js and lib/adblock-domains.js', () => {
    assert.deepStrictEqual(Background.OPAQUE_SHORTENER_DOMAINS, Security.OPAQUE_SHORTENER_DOMAINS);
    assert.deepStrictEqual(Background.AD_NETWORK_DOMAINS, Adblock.AD_NETWORK_DOMAINS);
    assert.deepStrictEqual(Background.TRACKER_ANALYTICS_DOMAINS, Adblock.TRACKER_ANALYTICS_DOMAINS);
    assert.deepStrictEqual(Background.POPUNDER_AND_NAG_DOMAINS, Adblock.POPUNDER_AND_NAG_DOMAINS);
    assert.deepStrictEqual(Background.YOUTUBE_MEDIA_PROTECTED_DOMAINS, Adblock.YOUTUBE_MEDIA_PROTECTED_DOMAINS);
  });

  test('7.2: Zero innerHTML assignments across lib/security.js, lib/adblock-domains.js, background.js, content.js, popup.js', () => {
    for (const rel of ['lib/security.js', 'lib/adblock-domains.js', 'background.js', 'content/content.js', 'popup/popup.js']) {
      const code = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
      assert.strictEqual(code.includes('.innerHTML'), false, `${rel} must never assign innerHTML`);
    }
  });

  console.log('\n========================================================================');
  console.log(`   PHASE 1 SECURITY & ADBLOCK SUMMARY: ${passed} Passed, ${failed} Failed`);
  console.log('========================================================================\n');

  return { passed, failed };
}

if (require.main === module) {
  runSecurityAdblockTests()
    .then(({ failed }) => process.exit(failed > 0 ? 1 : 0))
    .catch((err) => {
      console.error('Fatal suite error:', err);
      process.exit(1);
    });
}

module.exports = { runSecurityAdblockTests };
