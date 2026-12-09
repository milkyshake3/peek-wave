/**
 * Peek Wave — Curated Peek-Scoped Ad & Tracker Catalog (lib/adblock-domains.js)
 *
 * Provides curated ad-network, behavioral-tracker, and popunder/consent-nag domain lists
 * plus a deterministic MV3 DeclarativeNetRequest Session Rule builder strictly scoped to
 * `tabIds` and `initiatorDomains: [previewDomain]` so main browser tabs stay completely untouched.
 */

(function (root, factory) {
  if (typeof module === 'object' && typeof module.exports === 'object') {
    module.exports = factory();
  } else if (typeof define === 'function' && define.amd) {
    define([], factory);
  } else {
    root.PeekWaveAdblock = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  const SESSION_RULE_ID_BASE = 10000;
  const SESSION_RULES_PER_TAB = 4;

  const AD_NETWORK_DOMAINS = Object.freeze([
    'doubleclick.net',
    'googlesyndication.com',
    'googleadservices.com',
    'googletagservices.com',
    'adnxs.com',
    'taboola.com',
    'outbrain.com',
    'criteo.com',
    'criteo.net',
    'pubmatic.com',
    'rubiconproject.com',
    'openx.net',
    'casalemedia.com',
    'amazon-adsystem.com',
    'adsrvr.org',
    'adform.net',
    'media.net',
    'mgid.com',
    'revcontent.com',
    'zemanta.com',
    'sharethrough.com',
    'triplelift.com',
    'indexww.com',
    '33across.com',
    'bidswitch.net',
    'moatads.com',
    'doubleverify.com',
    'adsafeprotected.com',
    'advertising.com',
    'adroll.com',
    'adcolony.com',
    'applovin.com',
    'yieldmo.com',
    'teads.tv',
    'smartadserver.com',
    'sovrn.com',
    'lijit.com',
    'gumgum.com',
    'kargo.com',
    'nativo.com',
    'spotxchange.com',
    'springserve.com',
    'turn.com',
    'tapad.com',
    'mathtag.com',
    'agkn.com',
    'rfihub.com',
    'flashtalking.com',
    'serving-sys.com',
    '2mdn.net',
    'admob.com',
    'buysellads.com',
    'carbonads.com',
    'ethicalads.io',
    'infolinks.com',
    'kontera.com',
    'mediavine.com',
    'adthrive.com',
    'raptive.com',
    'ezoic.net',
    'ezojs.com',
    'nitro-ads.com',
    'freestar.com',
    'snigelweb.com',
    'playwire.com',
    'venatusmedia.com',
    'primis.tech',
    'connatix.com',
    'jwpltx.com',
    'adition.com',
    'adzerk.net',
    'appnexus.com',
    'betweendigital.com',
    'bluecava.com',
    'contextweb.com',
    'conversantmedia.com',
    'districtm.io',
    'emxdgt.com',
    'e-planning.net',
    'fastclick.net',
    'fyber.com',
    'innovid.com',
    'lkqd.net',
    'loopme.com',
    'mobileadtrading.com',
    'onetag-sys.com',
    'playground.xyz',
    'rhythmone.com',
    'richaudience.com',
    'seedtag.com',
    'simpli.fi',
    'sonobi.com',
    'stickyadstv.com',
    'tremorhub.com',
    'tribalfusion.com',
    'undertone.com',
    'unrulymedia.com',
    'videoamp.com',
    'vungle.com',
    'yahoo.net',
    'yldbt.com',
    'zedo.com'
  ]);

  const TRACKER_ANALYTICS_DOMAINS = Object.freeze([
    'google-analytics.com',
    'googletagmanager.com',
    'scorecardresearch.com',
    'quantserve.com',
    'hotjar.com',
    'hotjar.io',
    'fullstory.com',
    'mixpanel.com',
    'segment.io',
    'segment.com',
    'amplitude.com',
    'clarity.ms',
    'connect.facebook.net',
    'pixel.facebook.com',
    'ads-twitter.com',
    'analytics.twitter.com',
    'analytics.tiktok.com',
    'chartbeat.com',
    'chartbeat.net',
    'newrelic.com',
    'nr-data.net',
    'mouseflow.com',
    'crazyegg.com',
    'luckyorange.com',
    'heapanalytics.com',
    'omtrdc.net',
    'demdex.net',
    'krxd.net',
    'bluekai.com',
    'rlcdn.com',
    'branch.io',
    'appsflyer.com',
    'adjust.com',
    'kochava.com',
    'singular.net',
    'bugsnag.com',
    'logrocket.io',
    'logrocket.com',
    'pendo.io',
    'intercom.io',
    'drift.com',
    'hs-analytics.net',
    'hs-scripts.com',
    'hsforms.net',
    'js.hs-banner.com',
    'marketo.net',
    'mktoresp.com',
    'pardot.com',
    'kissmetrics.com',
    'optimizely.com',
    'vwo.com',
    'visualwebsiteoptimizer.com',
    'bat.bing.com',
    'snap.licdn.com',
    'px.ads.linkedin.com',
    'ct.pinterest.com',
    'sc-static.net',
    'tr.snapchat.com',
    'alb.reddit.com',
    'events.redditmedia.com',
    'parsely.com',
    'permutive.com',
    'permutive.app',
    'piano.io',
    'tinypass.com',
    'sail-horizon.com',
    'bounceexchange.com',
    'bouncex.net',
    'attn.tv',
    'klaviyo.com',
    'braze.com',
    'onesignal.com',
    'pushwoosh.com',
    'addthis.com',
    'sharethis.com',
    'bizographics.com',
    'clicktale.net',
    'contentsquare.net',
    'cpx.to',
    'crwdcntrl.net',
    'dotomi.com',
    'everesttech.net',
    'exelator.com',
    'eyeota.net',
    'footprintdns.com',
    'imrworldwide.com',
    'intentiq.com',
    'liadm.com',
    'lotame.com',
    'mxpnl.com',
    'narrativ.com',
    'outbrainimg.com',
    'quantcount.com'
  ]);

  const POPUNDER_AND_NAG_DOMAINS = Object.freeze([
    'popads.net',
    'popcash.net',
    'propellerads.com',
    'exoclick.com',
    'juicyads.com',
    'adcash.com',
    'hilltopads.net',
    'clickadu.com',
    'onclickalgo.com',
    'trafficjunky.net',
    'trafficstars.com',
    'ero-advertising.com',
    'plugrush.com',
    'popunderjs.com',
    'pushame.com',
    'notifpush.com',
    'cookielaw.org',
    'cdn.cookielaw.org',
    'onetrust.com',
    'cookiebot.com',
    'consent.cookiebot.com',
    'consensu.org',
    'quantcast.mgr.consensu.org',
    'trustarc.com',
    'consent.trustarc.com',
    'didomi.io',
    'sdk.privacy-center.org',
    'osano.com',
    'cmp.osano.com',
    'sourcepoint.com',
    'sp-prod.net',
    'usercentrics.eu',
    'app.usercentrics.eu',
    'termly.io',
    'iubenda.com',
    'cdn.iubenda.com',
    'cookieyes.com',
    'cdn-cookieyes.com',
    'complianz.io',
    'evidon.com',
    'betrad.com',
    'transcend.io',
    'civicuk.com',
    'axeptio.eu',
    'ketch.com',
    'admiral.com',
    'getadmiral.com',
    'blockthrough.com'
  ]);

  const YOUTUBE_MEDIA_PROTECTED_DOMAINS = Object.freeze([
    'youtube.com',
    'youtube-nocookie.com',
    'youtu.be',
    'googlevideo.com',
    'ytimg.com',
    'accounts.google.com'
  ]);

  /**
   * Computes deterministic MV3 session rule IDs owned by a specific tabId.
   * @param {number} tabId
   * @returns {number[]}
   */
  function getTabSessionRuleIds(tabId) {
    if (typeof tabId !== 'number' || !Number.isFinite(tabId) || tabId < 0) {
      return [];
    }
    const slot = Math.abs(Math.floor(tabId)) % 1000;
    const base = SESSION_RULE_ID_BASE + (slot * SESSION_RULES_PER_TAB);
    return [base, base + 1, base + 2, base + 3];
  }

  function filterDomainList(domains, previewDomain, isYouTubePreview) {
    const out = [];
    for (const d of domains) {
      if (d === previewDomain || previewDomain.endsWith('.' + d)) continue;
      if (isYouTubePreview && YOUTUBE_MEDIA_PROTECTED_DOMAINS.includes(d)) continue;
      out.push(d);
    }
    return out;
  }

  /**
   * Builds 3 compact MV3 DNR session rules strictly scoped to the active peek tab and preview domain.
   * @param {number} tabId
   * @param {string} previewDomain
   * @returns {Array<object>}
   */
  function buildPeekSessionRules(tabId, previewDomain) {
    if (typeof tabId !== 'number' || !Number.isFinite(tabId) || tabId < 0) return [];
    if (typeof previewDomain !== 'string' || !previewDomain.trim()) return [];

    const cleanDomain = previewDomain.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
    if (!cleanDomain || !/^[a-z0-9.-]+$/.test(cleanDomain)) return [];

    const ruleIds = getTabSessionRuleIds(tabId);
    const isYt = cleanDomain === 'youtube.com' ||
      cleanDomain.endsWith('.youtube.com') ||
      cleanDomain === 'youtu.be' ||
      cleanDomain === 'youtube-nocookie.com';

    const ads = filterDomainList(AD_NETWORK_DOMAINS, cleanDomain, isYt);
    const trackers = filterDomainList(TRACKER_ANALYTICS_DOMAINS, cleanDomain, isYt);
    const popNags = filterDomainList(POPUNDER_AND_NAG_DOMAINS, cleanDomain, isYt);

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

  return {
    SESSION_RULE_ID_BASE,
    SESSION_RULES_PER_TAB,
    AD_NETWORK_DOMAINS,
    TRACKER_ANALYTICS_DOMAINS,
    POPUNDER_AND_NAG_DOMAINS,
    YOUTUBE_MEDIA_PROTECTED_DOMAINS,
    getTabSessionRuleIds,
    buildPeekSessionRules
  };
});
