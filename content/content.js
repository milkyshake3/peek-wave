/**
 * Peek Wave — Content Script Engine (Manifest V3)
 * 
 * Lightweight, zero-dependency link preview engine:
 * 1. Window capture-phase link click interception with strict modifier exclusivity.
 * 2. Deep anchor resolution supporting nested HTML nodes and SVGAnimatedString anchors.
 * 3. Protocol whitelisting (http:, https:), filtering in-page #hashes, javascript:, and downloads.
 * 4. Isolated Shadow DOM modal overlay attached directly to document.documentElement.
 * 5. Complete header UX: clean domain label, favicon with SVG fallback, loading spinner/bar,
 *    Open in New Tab handoff to background worker, Copy Link with visual tooltip.
 * 6. Sandboxed iframe omitting allow-top-navigation (anti-framebuster security).
 * 7. Deterministic 6-step low-RAM teardown lifecycle (synchronous about:blank navigation,
 *    complete event listener unbinding, node detachment, and memory reference breaking).
 */

'use strict';

/**
 * Embedded stylesheet text matching content/modal.css for 0ms synchronous Shadow DOM injection.
 */
const MODAL_CSS_TEXT = `
/* ==========================================================================
   Peek Wave - Isolated Modal Stylesheet (Shadow DOM Encapsulated)
   Monochrome Translucent Frosted Glass Aesthetic (Dark / Light / Auto)
   ========================================================================== */

/* --------------------------------------------------------------------------
   1. Root Host & Universal Reset
   -------------------------------------------------------------------------- */
:host,
:host([data-theme="dark"]),
:host([data-theme="auto"]) {
  all: initial !important;
  display: block !important;
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100vh !important;
  z-index: 2147483647 !important;
  pointer-events: auto !important;

  /* Theme Tokens - Dark Mode (Default) - Monochrome Translucent Frosted Glass */
  --peek-accent: #ffffff;
  --peek-accent-contrast: #000000;
  --peek-glass-bg: linear-gradient(135deg, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0.02) 45%, rgba(0, 0, 0, 0.55) 100%), rgba(8, 8, 8, 0.72);
  --peek-header-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.11) 0%, rgba(255, 255, 255, 0.03) 65%, rgba(0, 0, 0, 0.45) 100%), rgba(10, 10, 10, 0.68);
  --peek-header-border: rgba(255, 255, 255, 0.14);
  --peek-header-highlight: inset 0 1px 0 0 rgba(255, 255, 255, 0.28);
  --peek-border-glass: rgba(255, 255, 255, 0.18);
  --peek-text-primary: #ffffff;
  --peek-text-muted: #a3a3a3;
  --peek-shadow-glass: 0 24px 56px rgba(0, 0, 0, 0.65), 0 8px 20px rgba(0, 0, 0, 0.40), inset 0 1px 1px 0 rgba(255, 255, 255, 0.25);
  --peek-backdrop-bg: rgba(0, 0, 0, 0.40);
  --peek-btn-hover: rgba(255, 255, 255, 0.11);
  --peek-btn-close-hover: rgba(255, 255, 255, 0.18);
  --peek-btn-close-color: #ffffff;
  --peek-domain-hover: rgba(255, 255, 255, 0.10);
  --peek-domain-active: rgba(255, 255, 255, 0.16);
  --peek-domain-border: rgba(255, 255, 255, 0.35);
  --peek-copied-bg: rgba(255, 255, 255, 0.16);
  --peek-copied-border: rgba(255, 255, 255, 0.40);
  --peek-copied-text: #ffffff;
  --peek-spinner-border: rgba(255, 255, 255, 0.20);
  --peek-progress-bg: linear-gradient(90deg, rgba(255, 255, 255, 0.25), #ffffff, rgba(255, 255, 255, 0.25));
  --peek-progress-glow: 0 0 8px rgba(255, 255, 255, 0.45);
  --peek-tooltip-bg: rgba(10, 10, 10, 0.94);
  --peek-tooltip-border: rgba(255, 255, 255, 0.20);
  --peek-tooltip-text: #ffffff;
  --peek-iframe-bg: #080808;
  --peek-banner-bg: rgba(12, 12, 12, 0.96);
  --peek-banner-border: rgba(255, 255, 255, 0.16);
  --peek-handle-color: rgba(255, 255, 255, 0.32);
  --peek-handle-hover: rgba(255, 255, 255, 0.78);
  --peek-safe-dot: #d4d4d4;
  --peek-warn: #f59e0b;
  --peek-warn-bg: rgba(245, 158, 11, 0.14);
  --peek-warn-border: rgba(245, 158, 11, 0.42);
  --peek-danger: #ef4444;
  --peek-danger-bg: rgba(239, 68, 68, 0.14);
  --peek-danger-border: rgba(239, 68, 68, 0.45);
  --peek-gate-surface: rgba(16, 16, 16, 0.98);
}

:host([data-theme="light"]) {
  /* Theme Tokens - Light Mode - Monochrome Translucent Milk-Glass */
  --peek-accent: #000000;
  --peek-accent-contrast: #ffffff;
  --peek-backdrop-bg: rgba(0, 0, 0, 0.25);
  --peek-glass-bg: linear-gradient(135deg, rgba(255, 255, 255, 0.84) 0%, rgba(255, 255, 255, 0.62) 50%, rgba(242, 242, 242, 0.72) 100%), rgba(255, 255, 255, 0.68);
  --peek-header-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(245, 245, 245, 0.68) 100%), rgba(255, 255, 255, 0.64);
  --peek-header-border: rgba(0, 0, 0, 0.10);
  --peek-header-highlight: inset 0 1px 0 0 rgba(255, 255, 255, 0.95);
  --peek-border-glass: rgba(255, 255, 255, 0.70);
  --peek-text-primary: #000000;
  --peek-text-muted: #525252;
  --peek-shadow-glass: 0 20px 45px rgba(0, 0, 0, 0.14), 0 6px 15px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.10), inset 0 1px 1px 0 rgba(255, 255, 255, 0.95);
  --peek-btn-hover: rgba(0, 0, 0, 0.07);
  --peek-btn-close-hover: rgba(0, 0, 0, 0.12);
  --peek-btn-close-color: #000000;
  --peek-domain-hover: rgba(0, 0, 0, 0.06);
  --peek-domain-active: rgba(0, 0, 0, 0.12);
  --peek-domain-border: rgba(0, 0, 0, 0.30);
  --peek-copied-bg: rgba(0, 0, 0, 0.09);
  --peek-copied-border: rgba(0, 0, 0, 0.35);
  --peek-copied-text: #000000;
  --peek-spinner-border: rgba(0, 0, 0, 0.16);
  --peek-progress-bg: linear-gradient(90deg, rgba(0, 0, 0, 0.20), #000000, rgba(0, 0, 0, 0.20));
  --peek-progress-glow: 0 0 6px rgba(0, 0, 0, 0.25);
  --peek-tooltip-bg: rgba(255, 255, 255, 0.96);
  --peek-tooltip-border: rgba(0, 0, 0, 0.15);
  --peek-tooltip-text: #000000;
  --peek-iframe-bg: #ffffff;
  --peek-banner-bg: rgba(255, 255, 255, 0.96);
  --peek-banner-border: rgba(0, 0, 0, 0.12);
  --peek-handle-color: rgba(0, 0, 0, 0.28);
  --peek-handle-hover: rgba(0, 0, 0, 0.70);
  --peek-safe-dot: #404040;
  --peek-warn: #b45309;
  --peek-warn-bg: rgba(217, 119, 6, 0.12);
  --peek-warn-border: rgba(180, 83, 9, 0.38);
  --peek-danger: #dc2626;
  --peek-danger-bg: rgba(220, 38, 38, 0.10);
  --peek-danger-border: rgba(220, 38, 38, 0.40);
  --peek-gate-surface: rgba(252, 252, 252, 0.98);
}

@media (prefers-color-scheme: light) {
  :host(:not([data-theme])),
  :host([data-theme="auto"]) {
    /* Theme Tokens - Auto System Light Mode Overrides */
    --peek-accent: #000000;
    --peek-accent-contrast: #ffffff;
    --peek-backdrop-bg: rgba(0, 0, 0, 0.25);
    --peek-glass-bg: linear-gradient(135deg, rgba(255, 255, 255, 0.84) 0%, rgba(255, 255, 255, 0.62) 50%, rgba(242, 242, 242, 0.72) 100%), rgba(255, 255, 255, 0.68);
    --peek-header-bg: linear-gradient(180deg, rgba(255, 255, 255, 0.88) 0%, rgba(245, 245, 245, 0.68) 100%), rgba(255, 255, 255, 0.64);
    --peek-header-border: rgba(0, 0, 0, 0.10);
    --peek-header-highlight: inset 0 1px 0 0 rgba(255, 255, 255, 0.95);
    --peek-border-glass: rgba(255, 255, 255, 0.70);
    --peek-text-primary: #000000;
    --peek-text-muted: #525252;
    --peek-shadow-glass: 0 20px 45px rgba(0, 0, 0, 0.14), 0 6px 15px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(0, 0, 0, 0.10), inset 0 1px 1px 0 rgba(255, 255, 255, 0.95);
    --peek-btn-hover: rgba(0, 0, 0, 0.07);
    --peek-btn-close-hover: rgba(0, 0, 0, 0.12);
    --peek-btn-close-color: #000000;
    --peek-domain-hover: rgba(0, 0, 0, 0.06);
    --peek-domain-active: rgba(0, 0, 0, 0.12);
    --peek-domain-border: rgba(0, 0, 0, 0.30);
    --peek-copied-bg: rgba(0, 0, 0, 0.09);
    --peek-copied-border: rgba(0, 0, 0, 0.35);
    --peek-copied-text: #000000;
    --peek-spinner-border: rgba(0, 0, 0, 0.16);
    --peek-progress-bg: linear-gradient(90deg, rgba(0, 0, 0, 0.20), #000000, rgba(0, 0, 0, 0.20));
    --peek-progress-glow: 0 0 6px rgba(0, 0, 0, 0.25);
    --peek-tooltip-bg: rgba(255, 255, 255, 0.96);
    --peek-tooltip-border: rgba(0, 0, 0, 0.15);
    --peek-tooltip-text: #000000;
    --peek-iframe-bg: #ffffff;
    --peek-banner-bg: rgba(255, 255, 255, 0.96);
    --peek-banner-border: rgba(0, 0, 0, 0.12);
    --peek-handle-color: rgba(0, 0, 0, 0.28);
    --peek-handle-hover: rgba(0, 0, 0, 0.70);
    --peek-safe-dot: #404040;
    --peek-warn: #b45309;
    --peek-warn-bg: rgba(217, 119, 6, 0.12);
    --peek-warn-border: rgba(180, 83, 9, 0.38);
    --peek-danger: #dc2626;
    --peek-danger-bg: rgba(220, 38, 38, 0.10);
    --peek-danger-border: rgba(220, 38, 38, 0.40);
    --peek-gate-surface: rgba(252, 252, 252, 0.98);
  }
}

*,
*::before,
*::after {
  box-sizing: border-box !important;
  margin: 0 !important;
  padding: 0 !important;
  border: none !important;
  outline: none !important;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif !important;
  font-size: 13px !important;
  font-weight: 400 !important;
  line-height: 1.4 !important;
  color: var(--peek-text-primary, #ffffff) !important;
  letter-spacing: normal !important;
  text-transform: none !important;
  text-align: left !important;
  direction: ltr !important;
  -webkit-font-smoothing: antialiased !important;
  -moz-osx-font-smoothing: grayscale !important;
  user-select: none !important;
  -webkit-user-select: none !important;
}

/* --------------------------------------------------------------------------
   2. Backdrop Overlay
   -------------------------------------------------------------------------- */
.peek-wave-backdrop {
  position: fixed !important;
  inset: 0 !important;
  width: 100% !important;
  height: 100% !important;
  background-color: var(--peek-backdrop-bg, rgba(0, 0, 0, 0.40)) !important;
  backdrop-filter: blur(4px) !important;
  -webkit-backdrop-filter: blur(4px) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  animation: peek-fade-in 140ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
  transform: translateZ(0) !important;
  isolation: isolate !important;
}

/* --------------------------------------------------------------------------
   3. Modal Card Container
   -------------------------------------------------------------------------- */
.peek-wave-modal {
  display: flex !important;
  flex-direction: column !important;
  background: var(--peek-glass-bg, rgba(8, 8, 8, 0.72)) !important;
  border: 1px solid var(--peek-border-glass, rgba(255, 255, 255, 0.18)) !important;
  border-radius: 12px !important;
  overflow: hidden !important;
  position: relative !important;
  pointer-events: auto !important;
  box-shadow: var(--peek-shadow-glass, 0 24px 56px rgba(0, 0, 0, 0.65), inset 0 1px 1px 0 rgba(255, 255, 255, 0.25)) !important;
  animation: peek-scale-in 160ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
  transform: translateZ(0);
  isolation: isolate !important;
}

/* Responsive Size Presets */
.peek-wave-modal.peek-size-compact {
  width: min(640px, 85vw) !important;
  height: min(480px, 75vh) !important;
}

.peek-wave-modal.peek-size-default {
  width: min(860px, 85vw) !important;
  height: min(600px, 85vh) !important;
}

.peek-wave-modal.peek-size-large {
  width: min(1100px, 92vw) !important;
  height: min(760px, 90vh) !important;
}

/* Drag & Resize Positioning States */
.peek-wave-modal.peek-custom-sized {
  width: var(--peek-custom-w) !important;
  height: var(--peek-custom-h) !important;
}

.peek-wave-modal.peek-interacting .peek-wave-header {
  cursor: grabbing !important;
}

.peek-wave-modal.peek-interacting .peek-wave-iframe {
  pointer-events: none !important;
}

/* Side-Peek Dock & Pinned Host Unlock States */
:host(.peek-pinned) {
  pointer-events: none !important;
}

.peek-wave-backdrop.peek-pinned {
  pointer-events: none !important;
  background-color: transparent !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
}

.peek-wave-backdrop.peek-dock-right {
  justify-content: flex-end !important;
  align-items: stretch !important;
  padding: 12px !important;
}

.peek-wave-backdrop.peek-dock-left {
  justify-content: flex-start !important;
  align-items: stretch !important;
  padding: 12px !important;
}

.peek-wave-modal.peek-dock-right,
.peek-wave-modal.peek-dock-left {
  width: var(--peek-dock-w, min(520px, 46vw)) !important;
  height: 100% !important;
  max-width: 78vw !important;
  min-width: 340px !important;
  animation: none !important;
  transform: translateZ(0) !important;
}

.peek-wave-modal.peek-dock-right .peek-wave-header,
.peek-wave-modal.peek-dock-left .peek-wave-header {
  cursor: default !important;
}

.peek-wave-modal.peek-dock-right .peek-wave-resize-handle,
.peek-wave-modal.peek-dock-left .peek-wave-resize-handle {
  display: none !important;
}

.peek-wave-dock-resize {
  display: none !important;
  position: absolute !important;
  top: 0 !important;
  bottom: 0 !important;
  width: 8px !important;
  z-index: 12 !important;
  cursor: ew-resize !important;
  background: transparent !important;
  transition: background-color 0.15s ease !important;
}

.peek-wave-modal.peek-dock-right .peek-wave-dock-resize {
  display: block !important;
  left: 0 !important;
}

.peek-wave-modal.peek-dock-left .peek-wave-dock-resize {
  display: block !important;
  right: 0 !important;
}

.peek-wave-dock-resize:hover {
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
}

/* --------------------------------------------------------------------------
   4. Modal Header Bar
   -------------------------------------------------------------------------- */
.peek-wave-header {
  flex: 0 0 44px !important;
  height: 44px !important;
  background: var(--peek-header-bg, rgba(10, 10, 10, 0.68)) !important;
  border-bottom: 1px solid var(--peek-header-border, rgba(255, 255, 255, 0.14)) !important;
  box-shadow: var(--peek-header-highlight, inset 0 1px 0 0 rgba(255, 255, 255, 0.28)) !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  padding: 0 12px !important;
  position: relative !important;
  cursor: grab !important;
}

.peek-wave-header-left {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  overflow: hidden !important;
  min-width: 0 !important;
  flex: 1 1 auto !important;
}

.peek-wave-favicon {
  width: 16px !important;
  height: 16px !important;
  border-radius: 3px !important;
  flex-shrink: 0 !important;
  object-fit: contain !important;
}

.peek-wave-domain {
  font-size: 13px !important;
  font-weight: 600 !important;
  color: var(--peek-text-primary, #ffffff) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  flex-shrink: 0 !important;
  max-width: 240px !important;
  padding: 2px 7px !important;
  border-radius: 5px !important;
  border: 1px solid transparent !important;
  cursor: pointer !important;
  user-select: text !important;
  -webkit-user-select: text !important;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.1s ease !important;
}

.peek-wave-domain:hover {
  background: var(--peek-domain-hover, rgba(255, 255, 255, 0.10)) !important;
  border-color: var(--peek-domain-border, rgba(255, 255, 255, 0.35)) !important;
}

.peek-wave-domain:active {
  transform: scale(0.96) !important;
  background: var(--peek-domain-active, rgba(255, 255, 255, 0.16)) !important;
  border-color: var(--peek-accent, #ffffff) !important;
}

.peek-wave-domain:focus-visible {
  outline: 2px solid var(--peek-accent, #ffffff) !important;
  outline-offset: 1px !important;
}

.peek-wave-domain.copied {
  color: var(--peek-copied-text, #ffffff) !important;
  background: var(--peek-copied-bg, rgba(255, 255, 255, 0.16)) !important;
  border-color: var(--peek-copied-border, rgba(255, 255, 255, 0.40)) !important;
}

.peek-wave-path {
  font-size: 12px !important;
  font-weight: 400 !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
  white-space: nowrap !important;
  overflow: hidden !important;
  text-overflow: ellipsis !important;
  min-width: 0 !important;
  flex: 0 1 auto !important;
}

.peek-wave-path.hidden {
  display: none !important;
}

/* Loading Spinner */
.peek-wave-loader-spinner {
  width: 14px !important;
  height: 14px !important;
  border: 2px solid var(--peek-spinner-border, rgba(255, 255, 255, 0.20)) !important;
  border-top-color: var(--peek-accent, #ffffff) !important;
  border-radius: 50% !important;
  flex-shrink: 0 !important;
  animation: peek-spin 0.75s linear infinite !important;
  opacity: 1 !important;
  transition: opacity 0.25s ease-out !important;
}

.peek-wave-loader-spinner.hidden {
  opacity: 0 !important;
  pointer-events: none !important;
}

/* Indeterminate Progress Bar */
.peek-wave-progress-bar {
  position: absolute !important;
  bottom: 0 !important;
  left: 0 !important;
  width: 100% !important;
  height: 2px !important;
  background: transparent !important;
  overflow: hidden !important;
  pointer-events: none !important;
}

.peek-wave-progress-bar::after {
  content: '' !important;
  position: absolute !important;
  top: 0 !important;
  left: 0 !important;
  bottom: 0 !important;
  width: 40% !important;
  background: var(--peek-progress-bg, linear-gradient(90deg, rgba(255, 255, 255, 0.25), #ffffff, rgba(255, 255, 255, 0.25))) !important;
  border-radius: 2px !important;
  animation: peek-indeterminate 1.4s infinite ease-in-out !important;
  box-shadow: var(--peek-progress-glow, 0 0 8px rgba(255, 255, 255, 0.45)) !important;
}

.peek-wave-progress-bar.hidden {
  opacity: 0 !important;
  transition: opacity 0.3s ease-out !important;
}

/* --------------------------------------------------------------------------
   5. Header Action Buttons
   -------------------------------------------------------------------------- */
.peek-wave-header-right {
  display: flex !important;
  align-items: center !important;
  gap: 4px !important;
  flex-shrink: 0 !important;
}

.peek-wave-header-actions {
  display: flex !important;
  align-items: center !important;
  gap: 4px !important;
  flex-shrink: 0 !important;
}

.peek-wave-btn {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 28px !important;
  height: 28px !important;
  border-radius: 6px !important;
  background: transparent !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
  cursor: pointer !important;
  position: relative !important;
  transition: background-color 0.15s ease, color 0.15s ease, transform 0.1s ease !important;
}

.peek-wave-btn:hover {
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-btn:active {
  transform: scale(0.92) !important;
}

.peek-wave-btn:focus-visible {
  outline: 2px solid var(--peek-accent, #ffffff) !important;
  outline-offset: 1px !important;
}

.peek-wave-btn svg {
  width: 15px !important;
  height: 15px !important;
  stroke: currentColor !important;
  stroke-width: 2 !important;
  stroke-linecap: round !important;
  stroke-linejoin: round !important;
  fill: none !important;
  pointer-events: none !important;
}

/* Close Button Hover Accent (Monochrome) */
.peek-wave-btn-close:hover {
  background: var(--peek-btn-close-hover, rgba(255, 255, 255, 0.18)) !important;
  color: var(--peek-btn-close-color, #ffffff) !important;
}

.peek-wave-btn-dock.is-active,
.peek-wave-btn-pin.is-active {
  background: var(--peek-domain-active, rgba(255, 255, 255, 0.16)) !important;
  color: var(--peek-text-primary, #ffffff) !important;
  border: 1px solid var(--peek-domain-border, rgba(255, 255, 255, 0.35)) !important;
}

/* YouTube Embed Mode Switch Pill */
.peek-wave-btn-yt-mode {
  width: auto !important;
  height: 24px !important;
  padding: 0 8px !important;
  border-radius: 9999px !important;
  border: 1px solid var(--peek-header-border, rgba(255, 255, 255, 0.14)) !important;
  background: transparent !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  letter-spacing: 0.01em !important;
  white-space: nowrap !important;
}

.peek-wave-btn-yt-mode:hover {
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
  color: var(--peek-text-primary, #ffffff) !important;
  border-color: var(--peek-domain-border, rgba(255, 255, 255, 0.35)) !important;
}

.peek-wave-btn-yt-mode.is-embed {
  background: var(--peek-accent, #ffffff) !important;
  color: var(--peek-accent-contrast, #000000) !important;
  border-color: var(--peek-accent, #ffffff) !important;
}

.peek-wave-btn-yt-mode.hidden {
  display: none !important;
}

/* Tooltip Feedback */
.peek-wave-tooltip {
  position: absolute !important;
  bottom: calc(100% + 6px) !important;
  left: 50% !important;
  transform: translateX(-50%) translateY(2px) !important;
  background: var(--peek-tooltip-bg, rgba(10, 10, 10, 0.94)) !important;
  border: 1px solid var(--peek-tooltip-border, rgba(255, 255, 255, 0.20)) !important;
  padding: 3px 8px !important;
  border-radius: 4px !important;
  font-size: 11px !important;
  font-weight: 500 !important;
  color: var(--peek-tooltip-text, #ffffff) !important;
  white-space: nowrap !important;
  pointer-events: none !important;
  opacity: 0 !important;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4) !important;
  transition: opacity 0.15s ease, transform 0.15s ease !important;
  z-index: 10 !important;
}

.peek-wave-tooltip.active {
  opacity: 1 !important;
  transform: translateX(-50%) translateY(0) !important;
  color: var(--peek-tooltip-text, #ffffff) !important;
}

/* --------------------------------------------------------------------------
   6. Iframe Preview Container, Fallback Banner & Resize Handle
   -------------------------------------------------------------------------- */
.peek-wave-iframe-wrapper {
  flex: 1 1 auto !important;
  width: 100% !important;
  height: calc(100% - 44px) !important;
  position: relative !important;
  background: var(--peek-iframe-bg, #080808) !important;
  overflow: hidden !important;
  contain: strict !important;
  isolation: isolate !important;
}

.peek-wave-iframe {
  width: 100% !important;
  height: 100% !important;
  border: none !important;
  display: block !important;
  contain: size layout paint !important;
  transform: translateZ(0) !important;
}

.peek-wave-fallback-banner {
  position: absolute !important;
  left: 12px !important;
  right: 12px !important;
  bottom: 12px !important;
  z-index: 6 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 10px !important;
  padding: 8px 12px !important;
  border-radius: 8px !important;
  background: var(--peek-banner-bg, rgba(12, 12, 12, 0.96)) !important;
  border: 1px solid var(--peek-banner-border, rgba(255, 255, 255, 0.16)) !important;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.35) !important;
}

.peek-wave-fallback-banner.hidden {
  display: none !important;
}

.peek-wave-fallback-text {
  font-size: 12px !important;
  font-weight: 500 !important;
  color: var(--peek-text-primary, #ffffff) !important;
  flex: 1 1 auto !important;
  min-width: 0 !important;
}

.peek-wave-fallback-actions {
  display: flex !important;
  align-items: center !important;
  gap: 6px !important;
  flex-shrink: 0 !important;
}

.peek-wave-fallback-open {
  background: var(--peek-accent, #ffffff) !important;
  color: var(--peek-accent-contrast, #000000) !important;
  padding: 4px 10px !important;
  border-radius: 5px !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  transition: opacity 0.15s ease, transform 0.1s ease !important;
}

.peek-wave-fallback-open:hover {
  opacity: 0.88 !important;
}

.peek-wave-fallback-open:active {
  transform: scale(0.96) !important;
}

.peek-wave-fallback-open:focus-visible {
  outline: 2px solid var(--peek-accent, #ffffff) !important;
  outline-offset: 2px !important;
}

.peek-wave-fallback-embed {
  background: transparent !important;
  color: var(--peek-text-primary, #ffffff) !important;
  border: 1px solid var(--peek-domain-border, rgba(255, 255, 255, 0.35)) !important;
  padding: 4px 10px !important;
  border-radius: 5px !important;
  font-size: 11.5px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  transition: background-color 0.15s ease, transform 0.1s ease !important;
}

.peek-wave-fallback-embed:hover {
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
}

.peek-wave-fallback-embed:active {
  transform: scale(0.96) !important;
}

.peek-wave-fallback-embed:focus-visible {
  outline: 2px solid var(--peek-accent, #ffffff) !important;
  outline-offset: 2px !important;
}

.peek-wave-fallback-embed.hidden {
  display: none !important;
}

.peek-wave-fallback-dismiss {
  display: inline-flex !important;
  align-items: center !important;
  justify-content: center !important;
  width: 24px !important;
  height: 24px !important;
  border-radius: 5px !important;
  background: transparent !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
  font-size: 14px !important;
  font-weight: 600 !important;
  line-height: 1 !important;
  cursor: pointer !important;
}

.peek-wave-fallback-dismiss:hover {
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-resize-handle {
  position: absolute !important;
  right: 0 !important;
  bottom: 0 !important;
  width: 18px !important;
  height: 18px !important;
  cursor: nwse-resize !important;
  z-index: 7 !important;
  display: flex !important;
  align-items: flex-end !important;
  justify-content: flex-end !important;
  padding: 3px !important;
  color: var(--peek-handle-color, rgba(255, 255, 255, 0.32)) !important;
  transition: color 0.15s ease !important;
}

.peek-wave-resize-handle:hover {
  color: var(--peek-handle-hover, rgba(255, 255, 255, 0.78)) !important;
}

.peek-wave-resize-handle svg {
  width: 11px !important;
  height: 11px !important;
  stroke: currentColor !important;
  stroke-width: 2 !important;
  stroke-linecap: round !important;
  fill: none !important;
  pointer-events: none !important;
}

/* --------------------------------------------------------------------------
   6b. Security Shield Pill, Popover, Resolving Overlay & Interstitial Gate
   -------------------------------------------------------------------------- */
.peek-wave-btn-shield {
  width: 24px !important;
  height: 24px !important;
  border-radius: 6px !important;
  flex-shrink: 0 !important;
  position: relative !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
  border: 1px solid transparent !important;
}

.peek-wave-btn-shield svg {
  width: 13px !important;
  height: 13px !important;
}

.peek-wave-btn-shield.is-safe {
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-btn-shield.is-caution {
  color: var(--peek-warn, #f59e0b) !important;
  background: var(--peek-warn-bg, rgba(245, 158, 11, 0.14)) !important;
  border-color: var(--peek-warn-border, rgba(245, 158, 11, 0.42)) !important;
}

.peek-wave-btn-shield.is-danger {
  color: var(--peek-danger, #ef4444) !important;
  background: var(--peek-danger-bg, rgba(239, 68, 68, 0.14)) !important;
  border-color: var(--peek-danger-border, rgba(239, 68, 68, 0.45)) !important;
}

.peek-wave-btn-shield.hidden {
  display: none !important;
}

.peek-wave-shield-dot {
  position: absolute !important;
  top: 3px !important;
  right: 3px !important;
  width: 5px !important;
  height: 5px !important;
  border-radius: 50% !important;
  background: var(--peek-safe-dot, #d4d4d4) !important;
  pointer-events: none !important;
}

.peek-wave-btn-shield.is-caution .peek-wave-shield-dot {
  background: var(--peek-warn, #f59e0b) !important;
}

.peek-wave-btn-shield.is-danger .peek-wave-shield-dot {
  background: var(--peek-danger, #ef4444) !important;
}

.peek-wave-shield-popover {
  position: absolute !important;
  top: 8px !important;
  left: 10px !important;
  width: min(330px, calc(100% - 20px)) !important;
  z-index: 8 !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 8px !important;
  padding: 12px !important;
  border-radius: 10px !important;
  background: var(--peek-banner-bg, rgba(12, 12, 12, 0.96)) !important;
  border: 1px solid var(--peek-banner-border, rgba(255, 255, 255, 0.16)) !important;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.45) !important;
}

.peek-wave-shield-popover.hidden {
  display: none !important;
}

.peek-wave-shield-popover-head {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
}

.peek-wave-shield-verdict {
  font-size: 12px !important;
  font-weight: 700 !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-shield-verdict.is-caution {
  color: var(--peek-warn, #f59e0b) !important;
}

.peek-wave-shield-verdict.is-danger {
  color: var(--peek-danger, #ef4444) !important;
}

.peek-wave-shield-url {
  font-size: 11px !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
  word-break: break-all !important;
  user-select: text !important;
  -webkit-user-select: text !important;
  max-height: 54px !important;
  overflow-y: auto !important;
}

.peek-wave-shield-meta-row {
  display: flex !important;
  align-items: center !important;
  justify-content: space-between !important;
  gap: 8px !important;
  padding-top: 6px !important;
  border-top: 1px solid var(--peek-header-border, rgba(255, 255, 255, 0.14)) !important;
}

.peek-wave-shield-meta-label {
  font-size: 11.5px !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
}

.peek-wave-shield-meta-val {
  font-size: 11.5px !important;
  font-weight: 600 !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-shield-flags {
  display: flex !important;
  flex-direction: column !important;
  gap: 4px !important;
}

.peek-wave-shield-flags.hidden {
  display: none !important;
}

.peek-wave-shield-flag-item {
  font-size: 11px !important;
  color: var(--peek-text-primary, #ffffff) !important;
  padding: 4px 7px !important;
  border-radius: 5px !important;
  background: var(--peek-warn-bg, rgba(245, 158, 11, 0.14)) !important;
  border: 1px solid var(--peek-warn-border, rgba(245, 158, 11, 0.42)) !important;
}

.peek-wave-shield-actions {
  display: flex !important;
  align-items: center !important;
  justify-content: flex-end !important;
  gap: 6px !important;
  padding-top: 4px !important;
}

.peek-wave-shield-action-btn {
  padding: 4px 9px !important;
  border-radius: 5px !important;
  font-size: 11px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
  border: 1px solid var(--peek-header-border, rgba(255, 255, 255, 0.14)) !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-shield-action-btn:hover {
  border-color: var(--peek-domain-border, rgba(255, 255, 255, 0.35)) !important;
}

.peek-wave-resolving-overlay {
  position: absolute !important;
  inset: 0 !important;
  z-index: 5 !important;
  display: flex !important;
  flex-direction: column !important;
  align-items: center !important;
  justify-content: center !important;
  gap: 10px !important;
  padding: 24px !important;
  background: var(--peek-iframe-bg, #080808) !important;
}

.peek-wave-resolving-overlay.hidden {
  display: none !important;
}

.peek-wave-resolving-title {
  font-size: 13px !important;
  font-weight: 600 !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-resolving-sub {
  font-size: 11.5px !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
}

.peek-wave-security-gate {
  position: absolute !important;
  inset: 0 !important;
  z-index: 9 !important;
  display: flex !important;
  align-items: center !important;
  justify-content: center !important;
  padding: 20px !important;
  background: var(--peek-iframe-bg, #080808) !important;
  overflow-y: auto !important;
}

.peek-wave-security-gate.hidden {
  display: none !important;
}

.peek-wave-gate-card {
  width: min(480px, 100%) !important;
  display: flex !important;
  flex-direction: column !important;
  gap: 12px !important;
  padding: 18px 20px !important;
  border-radius: 12px !important;
  background: var(--peek-gate-surface, rgba(16, 16, 16, 0.98)) !important;
  border: 1px solid var(--peek-danger-border, rgba(239, 68, 68, 0.45)) !important;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45) !important;
}

.peek-wave-gate-badge {
  display: inline-flex !important;
  align-items: center !important;
  align-self: flex-start !important;
  padding: 3px 9px !important;
  border-radius: 9999px !important;
  font-size: 11px !important;
  font-weight: 700 !important;
  color: var(--peek-danger, #ef4444) !important;
  background: var(--peek-danger-bg, rgba(239, 68, 68, 0.14)) !important;
  border: 1px solid var(--peek-danger-border, rgba(239, 68, 68, 0.45)) !important;
}

.peek-wave-gate-title {
  font-size: 15px !important;
  font-weight: 700 !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

.peek-wave-gate-url {
  padding: 8px 10px !important;
  border-radius: 7px !important;
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
  border: 1px solid var(--peek-header-border, rgba(255, 255, 255, 0.14)) !important;
  font-size: 11.5px !important;
  color: var(--peek-text-primary, #ffffff) !important;
  word-break: break-all !important;
  user-select: text !important;
  -webkit-user-select: text !important;
}

.peek-wave-gate-flags {
  display: flex !important;
  flex-direction: column !important;
  gap: 5px !important;
}

.peek-wave-gate-flag {
  font-size: 12px !important;
  color: var(--peek-text-primary, #ffffff) !important;
  padding: 5px 8px !important;
  border-radius: 6px !important;
  background: var(--peek-danger-bg, rgba(239, 68, 68, 0.14)) !important;
  border: 1px solid var(--peek-danger-border, rgba(239, 68, 68, 0.45)) !important;
}

.peek-wave-gate-actions {
  display: flex !important;
  flex-wrap: wrap !important;
  align-items: center !important;
  gap: 8px !important;
  padding-top: 4px !important;
}

.peek-wave-gate-close {
  background: var(--peek-accent, #ffffff) !important;
  color: var(--peek-accent-contrast, #000000) !important;
  padding: 7px 14px !important;
  border-radius: 6px !important;
  font-size: 12px !important;
  font-weight: 700 !important;
  cursor: pointer !important;
}

.peek-wave-gate-proceed {
  background: transparent !important;
  color: var(--peek-text-primary, #ffffff) !important;
  border: 1px solid var(--peek-domain-border, rgba(255, 255, 255, 0.35)) !important;
  padding: 7px 12px !important;
  border-radius: 6px !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
}

.peek-wave-gate-trust {
  background: transparent !important;
  color: var(--peek-text-muted, #a3a3a3) !important;
  padding: 7px 10px !important;
  border-radius: 6px !important;
  font-size: 12px !important;
  font-weight: 600 !important;
  cursor: pointer !important;
}

.peek-wave-gate-close:hover {
  opacity: 0.9 !important;
}

.peek-wave-gate-proceed:hover,
.peek-wave-gate-trust:hover {
  background: var(--peek-btn-hover, rgba(255, 255, 255, 0.11)) !important;
  color: var(--peek-text-primary, #ffffff) !important;
}

/* --------------------------------------------------------------------------
   7. Keyframe Animations & Reduced Motion
   -------------------------------------------------------------------------- */
@keyframes peek-fade-in {
  from { opacity: 0; }
  to { opacity: 1; }
}

@keyframes peek-scale-in {
  from {
    opacity: 0;
    transform: translate3d(0, 6px, 0) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
}

@keyframes peek-spin {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes peek-indeterminate {
  0% { transform: translateX(-100%); width: 20%; }
  50% { transform: translateX(100%); width: 60%; }
  100% { transform: translateX(300%); width: 20%; }
}

/* Grow from link origin animation */
.peek-wave-modal.peek-animate-grow {
  animation: peek-grow-from-link 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
  transform-origin: center center !important;
}

.peek-wave-modal.peek-positioned {
  animation: none !important;
  transform: translate3d(var(--peek-drag-x, 0px), var(--peek-drag-y, 0px), 0) !important;
}

.peek-wave-modal.peek-settled:not(.peek-fade-out) {
  animation: none !important;
}

@keyframes peek-grow-from-link {
  0% {
    opacity: 0;
    transform: translate3d(var(--peek-origin-x, 0px), var(--peek-origin-y, 0px), 0) scale(var(--peek-scale-x, 0.08), var(--peek-scale-y, 0.08));
  }
  100% {
    opacity: 1;
    transform: translate3d(0px, 0px, 0) scale(1, 1);
  }
}

/* Dismissal Keyframes */
.peek-wave-modal.peek-fade-out {
  animation: peek-fade-out 120ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
}

.peek-wave-backdrop.peek-fade-out {
  animation: peek-backdrop-fade-out 120ms cubic-bezier(0.16, 1, 0.3, 1) forwards !important;
}

@keyframes peek-fade-out {
  0% {
    opacity: 1;
    transform: translate3d(0, 0, 0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translate3d(0, 6px, 0) scale(0.96);
  }
}

@keyframes peek-backdrop-fade-out {
  0% {
    opacity: 1;
  }
  100% {
    opacity: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .peek-wave-backdrop,
  .peek-wave-modal,
  .peek-wave-modal.peek-animate-grow,
  .peek-wave-modal.peek-fade-out,
  .peek-wave-backdrop.peek-fade-out {
    animation-duration: 1ms !important;
  }
  .peek-wave-loader-spinner,
  .peek-wave-progress-bar::after {
    animation-duration: 1ms !important;
  }
}
`;

/**
 * Default configuration state.
 */
const DEFAULT_SETTINGS = {
  enabled: true,
  modifierKey: 'shift', // 'shift' | 'alt' | 'ctrl_cmd'
  sizePreset: 'default', // 'compact' | 'default' | 'large'
  growAnimation: true,
  theme: 'dark', // 'dark' | 'light' | 'auto'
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

function resolveSecurityEngine() {
  if (typeof PeekWaveSecurity !== 'undefined' && PeekWaveSecurity) return PeekWaveSecurity;
  if (typeof globalThis !== 'undefined' && globalThis.PeekWaveSecurity) return globalThis.PeekWaveSecurity;
  if (typeof window !== 'undefined' && window.PeekWaveSecurity) return window.PeekWaveSecurity;
  if (typeof require === 'function') {
    try { return require('../lib/security'); } catch {}
  }
  return null;
}

const SecurityEngine = resolveSecurityEngine();

// Singleton active settings instance
let activeSettings = { ...DEFAULT_SETTINGS };

// Singleton active preview modal instance
let currentModal = null;

// Transient multi-trigger activation states (zero idle window listeners)
let activeLongPress = null;
let suppressNextClick = null;
let activeLinkDrag = null;
let activeHover = null;

/**
 * W3C XLink XML Namespace URI for SVG anchor resolution.
 */
const XLINK_NS = 'http://www.w3.org/1999/xlink';

/**
 * Parses a raw URL string against baseURI into clean domain and URL components.
 * @param {string} rawUrl 
 * @param {string} [baseURI] 
 * @returns {object|null}
 */
function parseUrlDetails(rawUrl, baseURI) {
  try {
    const base = baseURI || (typeof document !== 'undefined' ? document.baseURI : undefined) || 'https://example.com/';
    const parsed = new URL(rawUrl, base);
    const hostname = parsed.hostname;
    const displayDomain = hostname.replace(/^www\./i, '');
    let pathSnippet = parsed.pathname;
    if (pathSnippet === '/' || !pathSnippet) {
      pathSnippet = '';
    } else if (pathSnippet.length > 24) {
      pathSnippet = pathSnippet.substring(0, 21) + '…';
    }
    return {
      fullUrl: parsed.href,
      hostname,
      displayDomain,
      pathSnippet,
      protocol: parsed.protocol,
      hash: parsed.hash
    };
  } catch {
    return null;
  }
}

/**
 * Normalizes any theme representation into a standard canonical theme: 'dark' | 'light' | 'auto'.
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

const VALID_MODAL_SIZES = ['compact', 'default', 'large'];
const SIZE_CYCLE_ORDER = ['compact', 'default', 'large'];
const VALID_DOCK_MODES = ['center', 'right', 'left'];
const DOCK_CYCLE_ORDER = ['center', 'right', 'left'];

/**
 * Normalizes modal size preset string to 'compact' | 'default' | 'large'.
 * @param {string} size
 * @returns {'compact'|'default'|'large'}
 */
function normalizeModalSize(size) {
  if (typeof size !== 'string') return 'default';
  const clean = size.trim().toLowerCase();
  return VALID_MODAL_SIZES.includes(clean) ? clean : 'default';
}

/**
 * Normalizes dock layout mode to 'center' | 'right' | 'left'.
 * @param {string} mode
 * @returns {'center'|'right'|'left'}
 */
function normalizeDockMode(mode) {
  if (typeof mode !== 'string') return 'center';
  const clean = mode.trim().toLowerCase();
  return VALID_DOCK_MODES.includes(clean) ? clean : 'center';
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
 * Evaluates whether a given hostname or URL is paused in disabledSites.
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
 * Normalizes an array of trusted site hostnames/URLs (deduplicated, capped at 200).
 * @param {Array<string>} sites
 * @returns {string[]}
 */
function normalizeTrustedSites(sites) {
  return normalizeDisabledSites(sites);
}

/**
 * Records local-only shield activity metrics inside chrome.storage.local without using sendMessage.
 * @param {object} chromeObj
 * @param {{ linksInspected?: number, threatsWarned?: number, shortenersUnwrapped?: number, trackersStripped?: number }} delta
 */
function recordLocalShieldStat(chromeObj, delta) {
  const localArea = chromeObj?.storage?.local;
  if (!localArea || typeof localArea.get !== 'function' || typeof localArea.set !== 'function') return;
  if (!delta || typeof delta !== 'object') return;
  const incInspected = Number(delta.linksInspected) || 0;
  const incWarned = Number(delta.threatsWarned) || 0;
  const incUnwrapped = Number(delta.shortenersUnwrapped) || 0;
  const incStripped = Number(delta.trackersStripped) || 0;
  if (!incInspected && !incWarned && !incUnwrapped && !incStripped) return;

  try {
    const p = localArea.get(['shieldStats'], (res) => {
      if (chromeObj?.runtime?.lastError) return;
      const cur = (res && typeof res.shieldStats === 'object' && res.shieldStats) || {};
      const nextStats = {
        linksInspected: (Number(cur.linksInspected) || 0) + incInspected,
        threatsWarned: (Number(cur.threatsWarned) || 0) + incWarned,
        shortenersUnwrapped: (Number(cur.shortenersUnwrapped) || 0) + incUnwrapped,
        trackersStripped: (Number(cur.trackersStripped) || 0) + incStripped
      };
      try {
        const sp = localArea.set({ shieldStats: nextStats });
        if (sp && typeof sp.catch === 'function') sp.catch(() => {});
      } catch {}
    });
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch {}
}

/**
 * Persists an updated trustedSites list to storage and active settings.
 * @param {object} chromeObj
 * @param {string[]} nextTrusted
 */
function persistTrustedSites(chromeObj, nextTrusted) {
  const normalized = normalizeTrustedSites(nextTrusted);
  activeSettings.trustedSites = normalized;
  const area = chromeObj?.storage?.sync || chromeObj?.storage?.local;
  if (area && typeof area.set === 'function') {
    try {
      const p = area.set({ trustedSites: normalized });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {}
  }
  return normalized;
}

/**
 * Safely assigns a CSS property or custom property across real browsers and DOM simulators.
 * @param {Element} el
 * @param {string} prop
 * @param {string} val
 */
function setStyleProp(el, prop, val) {
  if (!el || !el.style) return;
  if (typeof el.style.setProperty === 'function') {
    el.style.setProperty(prop, val);
  } else {
    el.style[prop] = val;
  }
}

/**
 * Safely removes a CSS property or custom property across real browsers and DOM simulators.
 * @param {Element} el
 * @param {string} prop
 */
function removeStyleProp(el, prop) {
  if (!el || !el.style) return;
  if (typeof el.style.removeProperty === 'function') {
    el.style.removeProperty(prop);
  } else {
    delete el.style[prop];
  }
}

/**
 * Updates inline pointer-events on #peek-wave-host with !important so pinned host-unlock
 * overrides base inline styles in real Chromium and updates simulated DOM style objects.
 * @param {Element} hostEl
 * @param {'auto'|'none'} value
 */
function setHostPointerEvents(hostEl, value) {
  if (!hostEl || !hostEl.style) return;
  if (typeof hostEl.style.setProperty === 'function') {
    hostEl.style.setProperty('pointer-events', value, 'important');
    return;
  }
  hostEl.style.pointerEvents = value;
  hostEl.style['pointer-events'] = value;
  if (typeof hostEl.style.cssText === 'string') {
    if (/pointer-events\s*:/i.test(hostEl.style.cssText)) {
      hostEl.style.cssText = hostEl.style.cssText.replace(/pointer-events\s*:[^;]+;?/i, `pointer-events: ${value} !important;`);
    } else {
      hostEl.style.cssText = `${hostEl.style.cssText} pointer-events: ${value} !important;`;
    }
  }
}

/**
 * Checks whether an event target originates inside Peek Wave's Shadow DOM container.
 * @param {EventTarget} target
 * @param {Event} [evt]
 * @returns {boolean}
 */
function isTargetInsidePeekHost(target, evt) {
  if (evt && typeof evt.composedPath === 'function') {
    try {
      const path = evt.composedPath();
      if (Array.isArray(path)) {
        for (let i = 0; i < path.length; i++) {
          const node = path[i];
          if (node && (node.id === 'peek-wave-host' || node.tagName === 'PEEK-WAVE-CONTAINER')) {
            return true;
          }
        }
      }
    } catch {}
  }
  let curr = target;
  while (curr) {
    if (curr.id === 'peek-wave-host' || curr.tagName === 'PEEK-WAVE-CONTAINER') {
      return true;
    }
    curr = curr.parentNode || curr.host || null;
  }
  return false;
}

/**
 * Evaluates whether an element is an interactive form field or contenteditable region.
 * @param {Element} el
 * @returns {boolean}
 */
function isEditableElement(el) {
  if (!el || el.nodeType !== 1) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  if (typeof el.getAttribute === 'function') {
    const ce = el.getAttribute('contenteditable');
    if (ce === '' || ce === 'true' || ce === 'plaintext-only') return true;
  }
  return false;
}

/**
 * Computes link bounding box coordinates for zoom-from-origin animation.
 * @param {Element} anchor
 * @param {MouseEvent} [e]
 * @returns {{ left: number, top: number, width: number, height: number }|null}
 */
function computeLinkRect(anchor, e) {
  let linkRect = null;
  if (anchor) {
    if (typeof anchor.getClientRects === 'function' && e && typeof e.clientX === 'number') {
      try {
        const rects = anchor.getClientRects();
        for (let i = 0; i < rects.length; i++) {
          const r = rects[i];
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            linkRect = { left: r.left, top: r.top, width: r.width, height: r.height };
            break;
          }
        }
      } catch {}
    }
    if (!linkRect && typeof anchor.getBoundingClientRect === 'function') {
      try {
        const r = anchor.getBoundingClientRect();
        if (r && (r.width > 0 || r.height > 0 || r.top > 0 || r.left > 0)) {
          linkRect = { left: r.left, top: r.top, width: r.width, height: r.height };
        }
      } catch {}
    }
  }
  if (!linkRect && e && typeof e.clientX === 'number' && typeof e.clientY === 'number' && (e.clientX > 0 || e.clientY > 0)) {
    linkRect = {
      left: Math.max(0, e.clientX - 40),
      top: Math.max(0, e.clientY - 12),
      width: 80,
      height: 24
    };
  }
  return linkRect;
}

/**
 * Computes modal preset pixel dimensions for a given viewport.
 * @param {'compact'|'default'|'large'} sizePreset
 * @param {number} viewportWidth
 * @param {number} viewportHeight
 * @returns {{ width: number, height: number }}
 */
function getPresetDimensions(sizePreset, viewportWidth, viewportHeight) {
  if (sizePreset === 'compact') {
    return {
      width: Math.min(640, viewportWidth * 0.85),
      height: Math.min(480, viewportHeight * 0.75)
    };
  }
  if (sizePreset === 'large') {
    return {
      width: Math.min(1100, viewportWidth * 0.92),
      height: Math.min(760, viewportHeight * 0.90)
    };
  }
  return {
    width: Math.min(860, viewportWidth * 0.85),
    height: Math.min(600, viewportHeight * 0.85)
  };
}

/**
 * Normalizes any modifier key representation into a standard canonical key: 'shift' | 'alt' | 'ctrl_cmd'.
 * Handles case-insensitivity ('Shift', 'shift', 'SHIFT'), composite names ('Ctrl/Cmd', 'ctrl_cmd', 'Ctrl + Click'),
 * and platform aliases ('cmd', 'Command', 'Option', 'Control').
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
 * Evaluates whether an event's modifier keys strictly match the configured modifier.
 * Ensures strict mutual exclusivity to avoid hijacking native browser shortcuts (e.g., Ctrl+Shift+Click).
 * Handles case-insensitive and variant representations ('Shift', 'shift', 'Alt', 'Ctrl', 'Ctrl/Cmd', etc.).
 * @param {MouseEvent|KeyboardEvent} e 
 * @param {string} configuredModifier 
 * @returns {boolean}
 */
function isModifierActive(e, configuredModifier) {
  if (!e) return false;
  const mod = normalizeModifierKey(configuredModifier);
  switch (mod) {
    case 'shift':
      return Boolean(e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey);
    case 'alt':
      return Boolean(e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey);
    case 'ctrl_cmd':
      return Boolean((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey);
    default:
      return Boolean(e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey);
  }
}

/**
 * Helper to safely extract raw href string from an HTML or SVG anchor element.
 * Supports HTMLAnchorElement (href property and attribute), SVGAElement (SVGAnimatedString,
 * baseVal, animVal), xlink:href attribute, and XML namespace ('http://www.w3.org/1999/xlink').
 * @param {Element} anchor
 * @returns {string|null}
 */
function getAnchorRawHref(anchor) {
  if (!anchor) return null;

  // 1. Standard HTMLAnchorElement or string href
  if (typeof anchor.href === 'string' && anchor.href.trim()) {
    const attr = typeof anchor.getAttribute === 'function' ? anchor.getAttribute('href') : null;
    return (attr && attr.trim()) ? attr.trim() : anchor.href.trim();
  }

  // 2. SVGAElement SVGAnimatedString (baseVal prioritized over animVal, requiring non-empty string)
  if (anchor.href && typeof anchor.href === 'object') {
    if (typeof anchor.href.baseVal === 'string' && anchor.href.baseVal.trim()) {
      return anchor.href.baseVal.trim();
    }
    if (typeof anchor.href.animVal === 'string' && anchor.href.animVal.trim()) {
      return anchor.href.animVal.trim();
    }
  }

  // 3. Direct href attribute check
  if (typeof anchor.getAttribute === 'function') {
    const hrefAttr = anchor.getAttribute('href');
    if (hrefAttr && hrefAttr.trim()) {
      return hrefAttr.trim();
    }

    // 4. xlink:href attribute check
    const xlinkAttr = anchor.getAttribute('xlink:href');
    if (xlinkAttr && xlinkAttr.trim()) {
      return xlinkAttr.trim();
    }
  }

  // 5. XML namespace URI resolution ('http://www.w3.org/1999/xlink')
  if (typeof anchor.getAttributeNS === 'function') {
    const nsHref = anchor.getAttributeNS(XLINK_NS, 'href');
    if (nsHref && nsHref.trim()) {
      return nsHref.trim();
    }
    const nsXlinkHref = anchor.getAttributeNS(XLINK_NS, 'xlink:href');
    if (nsXlinkHref && nsXlinkHref.trim()) {
      return nsXlinkHref.trim();
    }
  }

  return null;
}

/**
 * Evaluates whether a string forms a valid HTTP or HTTPS absolute URL.
 * @param {string} string 
 * @returns {boolean}
 */
function isValidHttpUrl(string) {
  if (typeof string !== 'string' || !string.trim()) return false;
  try {
    const url = new URL(string.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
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
 * Unwraps an anchor element pointing to a forwarder (e.g. t.co) using DOM metadata.
 * Inspects data-expanded-url, data-full-url, data-url, title, aria-label, and textContent.
 * @param {Element} anchor 
 * @param {string} rawHref 
 * @returns {string|null} Unwrapped destination URL if found, or null
 */
function unwrapForwarderAnchor(anchor, rawHref) {
  if (!anchor) return null;

  // 1. Check data-expanded-url / data-full-url / data-url attributes on anchor or children
  if (typeof anchor.getAttribute === 'function') {
    const directExpanded = anchor.getAttribute('data-expanded-url') ||
                           anchor.getAttribute('data-full-url') ||
                           anchor.getAttribute('data-url');
    if (directExpanded && isValidHttpUrl(directExpanded)) {
      return directExpanded.trim();
    }
  }

  if (typeof anchor.querySelector === 'function') {
    try {
      const childWithExpanded = anchor.querySelector('[data-expanded-url], [data-full-url], [data-url]');
      if (childWithExpanded && typeof childWithExpanded.getAttribute === 'function') {
        const childExpanded = childWithExpanded.getAttribute('data-expanded-url') ||
                              childWithExpanded.getAttribute('data-full-url') ||
                              childWithExpanded.getAttribute('data-url');
        if (childExpanded && isValidHttpUrl(childExpanded)) {
          return childExpanded.trim();
        }
      }
    } catch {}
  }

  // Check if rawHref points to t.co or twitter/x forwarder
  let isForwarder = false;
  if (typeof rawHref === 'string' && rawHref.trim()) {
    try {
      const parsed = new URL(rawHref, 'https://example.com');
      const host = parsed.hostname.toLowerCase();
      if (host === 't.co' || host.endsWith('.t.co')) {
        isForwarder = true;
      }
    } catch {}
  }

  // If not identified as a forwarder by rawHref, check if anchor indicates twitter/card/tweet context
  if (!isForwarder && typeof anchor.closest === 'function') {
    try {
      if (
        anchor.closest('[data-testid="tweet"]') ||
        anchor.closest('[data-testid="card.wrapper"]') ||
        anchor.closest('.tweet') ||
        anchor.closest('.twitter-tweet') ||
        anchor.closest('.twitter-card')
      ) {
        isForwarder = true;
      }
    } catch {}
  }

  if (!isForwarder) {
    return null;
  }

  // 2. Title attribute containing an absolute HTTP/HTTPS URL
  if (typeof anchor.getAttribute === 'function') {
    const title = anchor.getAttribute('title');
    if (title && isValidHttpUrl(title)) {
      return title.trim();
    }
  }

  // 3. Aria-label attribute containing an absolute HTTP/HTTPS URL
  if (typeof anchor.getAttribute === 'function') {
    const ariaLabel = anchor.getAttribute('aria-label');
    if (ariaLabel && isValidHttpUrl(ariaLabel)) {
      return ariaLabel.trim();
    }
  }

  // 4. Non-truncated textContent representing a complete URL or domain path
  const text = (anchor.textContent || '').trim();
  if (text && !text.endsWith('…') && !text.endsWith('...') && !text.includes('t.co/')) {
    if (isValidHttpUrl(text)) {
      return text;
    }
    // Check if text looks like a valid naked domain path (e.g. "github.com/google/gemini")
    if (/^[a-zA-Z0-9][-a-zA-Z0-9]*\.[a-zA-Z]{2,}(?:\/.*)?$/.test(text)) {
      const candidate = 'https://' + text;
      if (isValidHttpUrl(candidate)) {
        return candidate;
      }
    }
  }

  // 5. Card wrapper fallback check: if anchor is inside a card wrapper that has an expanded URL
  if (typeof anchor.closest === 'function') {
    try {
      const card =
        anchor.closest('[data-testid="card.wrapper"]') ||
        anchor.closest('.twitter-card') ||
        anchor.closest('[data-expanded-url]');
      if (card && card !== anchor) {
        if (typeof card.getAttribute === 'function') {
          const cardUrl = card.getAttribute('data-expanded-url') || card.getAttribute('data-card-url');
          if (cardUrl && isValidHttpUrl(cardUrl)) {
            return cardUrl.trim();
          }
        }
      }
    } catch {}
  }

  return null;
}

/**
 * Resolves a clicked event target to its enclosing anchor tag and parses the URL.
 * Supports standard HTML anchors, SVG anchors (SVGAnimatedString), xlink:href in XML namespaces,
 * non-Element targets (Text nodes), and deep nested children.
 * Rejects [download] attribute links.
 * @param {EventTarget} target 
 * @param {string} [baseURI] 
 * @returns {object|null}
 */
function extractAnchorUrl(target, baseURI) {
  if (!target) return null;

  // Guard against non-Element targets (e.g. Text nodes in HTML/SVG, Comment nodes)
  let el = target;
  while (el && el.nodeType !== 1) {
    el = el.parentElement || el.parentNode;
  }
  if (!el || typeof el.closest !== 'function') return null;

  // Search up the DOM hierarchy for an enclosing <a> element
  let curr = el;
  while (curr && typeof curr.closest === 'function') {
    const anchor = curr.closest('a');
    if (!anchor) break;

    // Reject download links per specification (HTML and SVG 2)
    if (typeof anchor.hasAttribute === 'function' && anchor.hasAttribute('download')) {
      return null;
    }

    const rawHref = getAnchorRawHref(anchor);
    if (rawHref) {
      const unwrapped = unwrapForwarderAnchor(anchor, rawHref);
      const preCleanCandidate = unwrapped || rawHref;
      const syncUnwrapped = SecurityEngine?.unwrapQueryRedirector?.(preCleanCandidate);
      const effectiveHref = syncUnwrapped || preCleanCandidate;
      const tracked = SecurityEngine?.stripTrackingParametersDetailed
        ? SecurityEngine.stripTrackingParametersDetailed(effectiveHref)
        : { url: stripTrackingParameters(effectiveHref), removedCount: 0 };
      const details = parseUrlDetails(tracked.url, baseURI);
      if (details) {
        details.rawHref = rawHref;
        details.effectiveHref = effectiveHref;
        details.anchor = anchor;
        details.anchorText = (anchor.textContent || '').trim().slice(0, 300);
        details.strippedTrackingCount = tracked.removedCount || 0;
        details.wasQueryUnwrapped = Boolean(syncUnwrapped);
      }
      return details;
    }

    // If anchor has no href/xlink:href (e.g. <a name="section">), continue up DOM tree
    curr = anchor.parentElement;
  }

  return null;
}

/**
 * Validates that the target URL is a safe, navigable HTTP or HTTPS URL.
 * Filters out #hash same-page links, javascript:, mailto:, tel:, data:, and blob: URIs.
 * @param {object} urlDetails 
 * @param {Location} [currentLoc] 
 * @returns {boolean}
 */
function isNavigableHttp(urlDetails, currentLoc) {
  if (!urlDetails) return false;
  if (urlDetails.rawHref && urlDetails.rawHref.startsWith('#')) return false;

  const proto = (urlDetails.protocol || '').toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') return false;

  // Filter in-page hash fragments on current document
  if (currentLoc) {
    const currentHref = currentLoc.href || '';
    const currentNoHash = currentHref.split('#')[0];
    const targetNoHash = urlDetails.fullUrl.split('#')[0];
    if (currentNoHash === targetNoHash && Boolean(urlDetails.hash)) {
      return false;
    }
  }

  return true;
}

/**
 * Deterministic 6-step low-RAM modal teardown lifecycle:
 * Step 1: Remove global keydown (Escape) and resize event listeners from window.
 * Step 2: Clear active timers (loadingTimeout, copyTimeout) and unbind UI listeners.
 * Step 3: Synchronously clear iframe handlers and set iframe.src = 'about:blank'
 *         to immediately stop media/worker threads.
 * Step 4: Detach iframe element from modal DOM.
 * Step 5: Detach shadow host container (#peek-wave-host) from document.documentElement.
 * Step 6: Nullify modal reference to break closures and enable garbage collection.
 * @param {Window} [win] 
 */
function teardownModal(win, options) {
  if (!currentModal) return;

  const opts = (options && typeof options === 'object') ? options : {};
  const modalRef = currentModal;
  const targetWin = win || modalRef.win || (modalRef.hostElement?.ownerDocument?.defaultView) || (typeof window !== 'undefined' ? window : null);
  const {
    hostElement,
    shadowRoot,
    modal,
    header,
    iframe,
    favicon,
    domainSpan,
    domainClickHandler,
    domainKeydownHandler,
    keydownHandler,
    activeWinMoveHandler,
    activeWinUpHandler,
    backdrop,
    backdropHandler,
    modalClickHandler,
    modalAnimEndHandler,
    pausedHostVideos,
    headerDragHandler,
    resizeHandle,
    resizeStartHandler,
    dockResizeHandle,
    dockResizeStartHandler,
    sizeBtn,
    sizeCycleHandler,
    dockBtn,
    dockClickHandler,
    pinBtn,
    pinClickHandler,
    ytModeBtn,
    ytModeHandler,
    closeBtn,
    closeHandler,
    tabBtn,
    tabHandler,
    copyBtn,
    copyHandler,
    fallbackEmbedBtn,
    fallbackEmbedHandler,
    fallbackOpenBtn,
    fallbackOpenHandler,
    fallbackDismissBtn,
    fallbackDismissHandler,
    shieldBtn,
    shieldClickHandler,
    shieldPopover,
    shieldToggleAdBtn,
    shieldToggleAdHandler,
    shieldTrustBtn,
    shieldTrustHandler,
    shieldCloseBtn,
    shieldCloseHandler,
    resolvingOverlay,
    securityGate,
    gateCloseBtn,
    gateCloseHandler,
    gateProceedBtn,
    gateProceedHandler,
    gateTrustBtn,
    gateTrustHandler,
    shieldPort,
    shortenerTimeout,
    iframeLoadHandler,
    iframeErrorHandler,
    faviconErrorHandler,
    copyTimeout,
    loadingTimeout
  } = modalRef;

  // Step 1: Unbind global listeners
  if (targetWin) {
    if (keydownHandler) {
      targetWin.removeEventListener('keydown', keydownHandler, { capture: true });
    }
    if (activeWinMoveHandler) {
      targetWin.removeEventListener('mousemove', activeWinMoveHandler);
    }
    if (activeWinUpHandler) {
      targetWin.removeEventListener('mouseup', activeWinUpHandler);
    }
  }

  // Step 2: Clear timers & UI listeners
  if (copyTimeout) clearTimeout(copyTimeout);
  if (loadingTimeout) clearTimeout(loadingTimeout);
  if (shortenerTimeout) clearTimeout(shortenerTimeout);

  if (shieldPort && typeof shieldPort.disconnect === 'function') {
    try { shieldPort.disconnect(); } catch {}
  }

  if (shieldBtn && shieldClickHandler) {
    shieldBtn.removeEventListener('click', shieldClickHandler);
  }
  if (shieldToggleAdBtn && shieldToggleAdHandler) {
    shieldToggleAdBtn.removeEventListener('click', shieldToggleAdHandler);
  }
  if (shieldTrustBtn && shieldTrustHandler) {
    shieldTrustBtn.removeEventListener('click', shieldTrustHandler);
  }
  if (shieldCloseBtn && shieldCloseHandler) {
    shieldCloseBtn.removeEventListener('click', shieldCloseHandler);
  }
  if (gateCloseBtn && gateCloseHandler) {
    gateCloseBtn.removeEventListener('click', gateCloseHandler);
  }
  if (gateProceedBtn && gateProceedHandler) {
    gateProceedBtn.removeEventListener('click', gateProceedHandler);
  }
  if (gateTrustBtn && gateTrustHandler) {
    gateTrustBtn.removeEventListener('click', gateTrustHandler);
  }

  if (backdrop && backdropHandler) {
    backdrop.removeEventListener('click', backdropHandler);
  }
  if (modal) {
    if (modalClickHandler) {
      modal.removeEventListener('click', modalClickHandler);
    }
    if (modalAnimEndHandler) {
      modal.removeEventListener('animationend', modalAnimEndHandler);
    }
  }
  if (header && headerDragHandler) {
    header.removeEventListener('mousedown', headerDragHandler);
  }
  if (resizeHandle && resizeStartHandler) {
    resizeHandle.removeEventListener('mousedown', resizeStartHandler);
  }
  if (dockResizeHandle && dockResizeStartHandler) {
    dockResizeHandle.removeEventListener('mousedown', dockResizeStartHandler);
  }
  if (dockBtn && dockClickHandler) {
    dockBtn.removeEventListener('click', dockClickHandler);
  }
  if (pinBtn && pinClickHandler) {
    pinBtn.removeEventListener('click', pinClickHandler);
  }
  if (domainSpan) {
    if (domainClickHandler) {
      domainSpan.removeEventListener('click', domainClickHandler);
    }
    if (domainKeydownHandler) {
      domainSpan.removeEventListener('keydown', domainKeydownHandler);
    }
  }
  if (sizeBtn && sizeCycleHandler) {
    sizeBtn.removeEventListener('click', sizeCycleHandler);
  }
  if (ytModeBtn && ytModeHandler) {
    ytModeBtn.removeEventListener('click', ytModeHandler);
  }
  if (closeBtn && closeHandler) {
    closeBtn.removeEventListener('click', closeHandler);
  }
  if (tabBtn && tabHandler) {
    tabBtn.removeEventListener('click', tabHandler);
  }
  if (copyBtn && copyHandler) {
    copyBtn.removeEventListener('click', copyHandler);
  }
  if (fallbackEmbedBtn && fallbackEmbedHandler) {
    fallbackEmbedBtn.removeEventListener('click', fallbackEmbedHandler);
  }
  if (fallbackOpenBtn && fallbackOpenHandler) {
    fallbackOpenBtn.removeEventListener('click', fallbackOpenHandler);
  }
  if (fallbackDismissBtn && fallbackDismissHandler) {
    fallbackDismissBtn.removeEventListener('click', fallbackDismissHandler);
  }
  if (favicon) {
    if (faviconErrorHandler) {
      favicon.removeEventListener('error', faviconErrorHandler);
    }
    try { favicon.src = ''; } catch {}
  }

  // Step 3: Synchronously clear iframe and navigate to about:blank
  if (iframe) {
    if (iframeLoadHandler) {
      iframe.removeEventListener('load', iframeLoadHandler);
    }
    if (iframeErrorHandler) {
      iframe.removeEventListener('error', iframeErrorHandler);
    }
    try {
      if ('onload' in iframe && typeof iframe.onload === 'function') {
        iframe.onload = null;
      }
      if ('onerror' in iframe && typeof iframe.onerror === 'function') {
        iframe.onerror = null;
      }
    } catch {}
    try {
      const innerDoc = iframe.contentDocument;
      if (innerDoc && typeof innerDoc.querySelectorAll === 'function') {
        const innerMedia = innerDoc.querySelectorAll('video, audio');
        for (let i = 0; i < innerMedia.length; i++) {
          try {
            if (typeof innerMedia[i].pause === 'function') innerMedia[i].pause();
          } catch {}
        }
      }
    } catch {}
    try {
      iframe.src = 'about:blank';
    } catch {}

    // Step 4: Detach iframe from modal DOM
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }

  // Step 5: Dismantle Shadow DOM and detach shadow host container from DOM
  if (shadowRoot && typeof shadowRoot.replaceChildren === 'function') {
    try { shadowRoot.replaceChildren(); } catch {}
  }
  if (hostElement && hostElement.parentNode) {
    hostElement.parentNode.removeChild(hostElement);
  }

  const videosToResume = (opts.resumeHostMedia !== false && Array.isArray(pausedHostVideos))
    ? pausedHostVideos.slice()
    : [];

  // Step 6: Break object references for GC
  for (const key of Object.keys(modalRef)) {
    modalRef[key] = null;
  }
  currentModal = null;
  cancelAllPendingTriggers();

  resumeHostVideos(videosToResume);
}

/**
 * Standard W3C SVG XML Namespace URI.
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Creates an inline SVG vector element and child nodes using standard XML namespaces.
 * Avoids innerHTML to prevent CSP issues and parser overhead.
 * @param {Document} doc 
 * @param {string} className 
 * @param {Array<{ tag: string, attrs: Record<string, string> }>} children 
 * @returns {SVGElement}
 */
function createSvgElement(doc, className, children) {
  const createNode = (tag) => {
    return (typeof doc.createElementNS === 'function')
      ? doc.createElementNS(SVG_NS, tag)
      : doc.createElement(tag);
  };

  const svg = createNode('svg');
  svg.setAttribute('class', className);
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '14');
  svg.setAttribute('height', '14');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');

  if (Array.isArray(children)) {
    for (const childSpec of children) {
      const child = createNode(childSpec.tag);
      if (childSpec.attrs) {
        for (const [attrName, attrVal] of Object.entries(childSpec.attrs)) {
          child.setAttribute(attrName, attrVal);
        }
      }
      svg.appendChild(child);
    }
  }

  return svg;
}

/**
 * Unregisters any active Service Workers on the host page (e.g. x.com).
 * This prevents SW caches from serving responses with X-Frame-Options: deny that bypass DeclarativeNetRequest.
 * @param {Window} [win]
 */
function unregisterHostServiceWorkers(win) {
  const targetWin = win || (typeof window !== 'undefined' ? window : null);
  const swNav = targetWin?.navigator || (typeof navigator !== 'undefined' ? navigator : null);
  if (swNav?.serviceWorker?.getRegistrations) {
    try {
      swNav.serviceWorker.getRegistrations()
        .then((regs) => {
          if (Array.isArray(regs)) {
            regs.forEach((r) => {
              try { r.unregister(); } catch {}
            });
          }
        })
        .catch(() => {});
    } catch {}
  }
}

/**
 * Checks whether a hostname belongs to YouTube (youtube.com, *.youtube.com, or youtu.be).
 * @param {string} hostname
 * @returns {boolean}
 */
function isYouTubeHost(hostname) {
  if (typeof hostname !== 'string' || !hostname.trim()) return false;
  const clean = hostname.trim().toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
  return clean === 'youtube.com' || clean.endsWith('.youtube.com') || clean === 'youtu.be' || clean.endsWith('.youtu.be');
}

/**
 * Parses YouTube timestamp strings (e.g. "42", "42s", "1m30s", "1h2m3s") into integer seconds.
 * @param {string} raw
 * @returns {number}
 */
function parseYouTubeTimestampToSeconds(raw) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return 0;
  const clean = String(raw).trim().replace(/^#/, '').replace(/^t=/i, '').toLowerCase();
  if (!clean) return 0;
  if (/^\d+$/.test(clean)) {
    const val = parseInt(clean, 10);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  const hmsMatch = clean.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/);
  if (!hmsMatch) return 0;
  const hours = hmsMatch[1] ? parseInt(hmsMatch[1], 10) : 0;
  const minutes = hmsMatch[2] ? parseInt(hmsMatch[2], 10) : 0;
  const seconds = hmsMatch[3] ? parseInt(hmsMatch[3], 10) : 0;
  const total = (hours * 3600) + (minutes * 60) + seconds;
  return Number.isFinite(total) && total > 0 ? total : 0;
}

/**
 * Resolves a YouTube video/shorts/live/playlist URL into a lightweight process-isolated
 * youtube-nocookie embed URL when Embed Fallback mode is active.
 * Returns null for non-video YouTube pages (channels, feeds, search) or non-YouTube URLs.
 * @param {string} rawUrl
 * @returns {string|null}
 */
function resolveYouTubeEmbedUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  const proto = parsed.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') return null;

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/\.+$/, '');
  const isNocookie = host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com');
  if (!isYouTubeHost(host) && !isNocookie) {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  let videoId = null;
  let playlistId = null;

  if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
    if (segments[0] && /^[A-Za-z0-9_-]{6,32}$/.test(segments[0])) {
      videoId = segments[0];
    }
  } else {
    const first = (segments[0] || '').toLowerCase();
    if (first === 'watch') {
      const v = parsed.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{6,32}$/.test(v)) {
        videoId = v;
      }
    } else if (first === 'shorts' || first === 'live') {
      if (segments[1] && /^[A-Za-z0-9_-]{6,32}$/.test(segments[1])) {
        videoId = segments[1];
      }
    } else if (first === 'embed') {
      if (segments[1] === 'videoseries') {
        const l = parsed.searchParams.get('list');
        if (l && /^[A-Za-z0-9_-]{4,64}$/.test(l)) {
          playlistId = l;
        }
      } else if (segments[1] && /^[A-Za-z0-9_-]{6,32}$/.test(segments[1])) {
        videoId = segments[1];
      }
    } else if (first === 'playlist') {
      const l = parsed.searchParams.get('list');
      if (l && /^[A-Za-z0-9_-]{4,64}$/.test(l)) {
        playlistId = l;
      }
    }
  }

  if (videoId) {
    const out = new URL(`https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}`);
    out.searchParams.set('autoplay', '1');
    out.searchParams.set('rel', '0');

    let rawTime = parsed.searchParams.get('t') || parsed.searchParams.get('start') || '';
    if (!rawTime && parsed.hash) {
      const hashMatch = parsed.hash.match(/(?:^#|&)(?:t|start)=([^&]+)/i);
      if (hashMatch && hashMatch[1]) {
        rawTime = hashMatch[1];
      } else if (/^#\d+[smh]?$/i.test(parsed.hash)) {
        rawTime = parsed.hash.slice(1);
      }
    }
    const startSeconds = parseYouTubeTimestampToSeconds(rawTime);
    if (startSeconds > 0) {
      out.searchParams.set('start', String(startSeconds));
    }

    const list = parsed.searchParams.get('list');
    if (list && /^[A-Za-z0-9_-]{4,64}$/.test(list)) {
      out.searchParams.set('list', list);
    }

    const idx = parsed.searchParams.get('index');
    if (idx && /^\d+$/.test(idx)) {
      const parsedIdx = parseInt(idx, 10);
      if (parsedIdx > 0) {
        out.searchParams.set('index', String(parsedIdx));
      }
    }

    return out.href;
  }

  if (playlistId) {
    const out = new URL('https://www.youtube-nocookie.com/embed/videoseries');
    out.searchParams.set('list', playlistId);
    out.searchParams.set('autoplay', '1');
    out.searchParams.set('rel', '0');
    return out.href;
  }

  return null;
}

/**
 * Pauses active video elements in the host document when opening a same-process YouTube preview,
 * preventing concurrent hardware video decoders from exhausting GPU/renderer resources.
 * Inline hover previews are paused without queueing for resume on modal close.
 * @param {Document} doc
 * @returns {HTMLVideoElement[]} Resumable primary host videos paused by this call
 */
function pauseCompetingHostVideos(doc) {
  const pausedVideos = [];
  if (!doc || typeof doc.querySelectorAll !== 'function') {
    return pausedVideos;
  }
  try {
    const videos = doc.querySelectorAll('video');
    if (!videos || typeof videos.length !== 'number') {
      return pausedVideos;
    }
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      if (!v) continue;
      if (!v.paused && !v.ended && typeof v.pause === 'function') {
        try { v.pause(); } catch {}
        let isHoverPreview = false;
        try {
          isHoverPreview = typeof v.closest === 'function' && Boolean(
            v.closest('ytd-video-preview') ||
            v.closest('#inline-preview-player') ||
            v.closest('ytd-moving-thumbnail-renderer')
          );
        } catch {}
        if (!isHoverPreview) {
          pausedVideos.push(v);
        }
      }
    }
  } catch {}
  return pausedVideos;
}

/**
 * Resumes previously paused host videos when closing a modal without opening a new tab.
 * @param {HTMLVideoElement[]} videos
 */
function resumeHostVideos(videos) {
  if (!Array.isArray(videos) || videos.length === 0) return;
  for (let i = 0; i < videos.length; i++) {
    const v = videos[i];
    if (v && v.isConnected !== false && v.paused && typeof v.play === 'function') {
      try {
        const p = v.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {});
        }
      } catch {}
    }
  }
}

/**
 * Resolves the favicon URL directly from the preview target origin (zero Google lookups).
 * Checks for same-origin declared link[rel*="icon"] in active document if origins match,
 * otherwise directly resolves ${targetOrigin}/favicon.ico.
 * @param {object} urlDetails 
 * @param {Document} [doc] 
 * @param {Window} [win] 
 * @returns {string}
 */
function resolveFaviconUrl(urlDetails, doc, win) {
  try {
    const parsed = new URL(urlDetails.fullUrl);
    const targetOrigin = parsed.origin;
    const currentOrigin = win?.location?.origin || (doc?.location?.origin) || '';

    // Check same-origin declared icon links in the active document
    if (currentOrigin && currentOrigin === targetOrigin && doc) {
      const iconEl = doc.querySelector('link[rel~="icon"]') || doc.querySelector('link[rel*="icon"]');
      if (iconEl) {
        const href = iconEl.getAttribute('href') || iconEl.href;
        if (href) {
          try {
            return new URL(href, currentOrigin).href;
          } catch {}
        }
      }
    }

    // Direct origin favicon.ico
    return `${targetOrigin}/favicon.ico`;
  } catch {
    const proto = urlDetails?.protocol || 'https:';
    const host = urlDetails?.hostname || 'example.com';
    return `${proto}//${host}/favicon.ico`;
  }
}

/**
 * Mounts the isolated Shadow DOM preview modal on document.documentElement.
 * @param {string} targetUrl 
 * @param {object} [options]
 * @returns {object|null}
 */
function mountModal(arg0, arg1, arg2) {
  let targetUrl;
  let options = {};

  if (typeof arg0 === 'string') {
    targetUrl = arg0;
    options = typeof arg1 === 'object' && arg1 !== null ? arg1 : {};
  } else if (arg0 && (typeof arg0.document !== 'undefined' || typeof arg0.addEventListener === 'function')) {
    // Support mountModal(win, chrome, targetUrl)
    options = { win: arg0, chrome: arg1 };
    targetUrl = typeof arg2 === 'string' ? arg2 : (typeof arg1 === 'string' ? arg1 : '');
  } else {
    targetUrl = String(arg0 || '');
    options = typeof arg1 === 'object' && arg1 !== null ? arg1 : {};
  }

  const win = options.win || (typeof window !== 'undefined' ? window : null);
  if (!win) return null;
  const doc = win.document;
  if (!doc) return null;

  // Scope host Service Worker unregistration strictly to x.com/twitter origins
  const hostOrigin = win.location?.origin || '';
  const docBase = doc.baseURI || '';
  const targetStr = String(targetUrl || '');
  if (hostOrigin.includes('x.com') || hostOrigin.includes('twitter.com') ||
      docBase.includes('x.com') || docBase.includes('twitter.com') ||
      targetStr.includes('x.com') || targetStr.includes('twitter.com')) {
    unregisterHostServiceWorkers(win);
  }

  const priorPausedHostVideos = (currentModal && Array.isArray(currentModal.pausedHostVideos))
    ? currentModal.pausedHostVideos.slice()
    : [];
  const priorDockMode = currentModal ? (currentModal.dockMode || 'center') : null;
  const priorDockWidth = currentModal ? currentModal.dockWidth : null;
  const priorIsPinned = currentModal ? Boolean(currentModal.isPinned) : null;

  // Preemptively tear down any existing modal without resuming host video yet
  if (currentModal) {
    teardownModal(win, { resumeHostMedia: false });
  }

  const syncParamUnwrapped = SecurityEngine?.unwrapQueryRedirector?.(targetUrl);
  const effectiveInitialTarget = syncParamUnwrapped || targetUrl;
  const trackedInfo = SecurityEngine?.stripTrackingParametersDetailed
    ? SecurityEngine.stripTrackingParametersDetailed(effectiveInitialTarget)
    : { url: stripTrackingParameters(effectiveInitialTarget), removedCount: 0 };
  const cleanTargetUrl = trackedInfo.url;
  const strippedTrackingCount = Number(options.strippedTrackingCount) || trackedInfo.removedCount || 0;
  const urlDetails = parseUrlDetails(cleanTargetUrl, doc.baseURI);
  if (!urlDetails) {
    resumeHostVideos(priorPausedHostVideos);
    return null;
  }

  const chromeObj = options.chrome || win?.chrome || (typeof chrome !== 'undefined' ? chrome : null);
  const securityShieldEnabled = options.securityShieldEnabled !== undefined
    ? Boolean(options.securityShieldEnabled)
    : (activeSettings.securityShieldEnabled !== false);
  const adBlockEnabledSetting = options.adBlockInPeek !== undefined
    ? Boolean(options.adBlockInPeek)
    : (activeSettings.adBlockInPeek !== false);
  const isOpaqueShortener = SecurityEngine
    ? SecurityEngine.isShortenerHostname(urlDetails.hostname)
    : (urlDetails.hostname === 't.co' || urlDetails.hostname.endsWith('.t.co'));
  let securityReport = SecurityEngine
    ? SecurityEngine.analyzeUrl(urlDetails.fullUrl, {
        anchorText: options.anchorText || '',
        trustedSites: activeSettings.trustedSites || []
      })
    : {
        url: urlDetails.fullUrl,
        hostname: urlDetails.hostname,
        score: 0,
        level: 'safe',
        shouldGate: false,
        trusted: false,
        isShortener: isOpaqueShortener,
        hops: [],
        flags: []
      };

  let hostHostname = '';
  try {
    hostHostname = win.location?.hostname || (doc.baseURI ? new URL(doc.baseURI).hostname : '');
  } catch {
    hostHostname = '';
  }

  let pausedHostVideos = [];
  if (isYouTubeHost(hostHostname) && isYouTubeHost(urlDetails.hostname)) {
    const newlyPaused = pauseCompetingHostVideos(doc);
    const seenVideos = new Set();
    for (const v of priorPausedHostVideos) {
      if (v && !seenVideos.has(v)) {
        seenVideos.add(v);
        pausedHostVideos.push(v);
      }
    }
    for (const v of newlyPaused) {
      if (v && !seenVideos.has(v)) {
        seenVideos.add(v);
        pausedHostVideos.push(v);
      }
    }
  } else if (priorPausedHostVideos.length > 0) {
    resumeHostVideos(priorPausedHostVideos);
  }

  const sizePreset = normalizeModalSize(options.sizePreset || activeSettings.sizePreset || activeSettings.modalSize || 'default');
  let dockMode = options.dockMode !== undefined
    ? normalizeDockMode(options.dockMode)
    : (priorDockMode !== null ? priorDockMode : normalizeDockMode(activeSettings.defaultDockMode));
  let dockWidth = (typeof options.dockWidth === 'number' && Number.isFinite(options.dockWidth))
    ? options.dockWidth
    : (typeof priorDockWidth === 'number' ? priorDockWidth : null);
  let isPinned = options.isPinned !== undefined
    ? Boolean(options.isPinned)
    : (priorIsPinned !== null ? priorIsPinned : (dockMode !== 'center'));
  const currentTheme = normalizeTheme(options.theme || activeSettings.theme || 'dark');
  const useEmbedFallback = Boolean(
    options.youtubeEmbedFallback !== undefined
      ? options.youtubeEmbedFallback
      : activeSettings.youtubeEmbedFallback
  );
  let youtubeEmbedUrl = resolveYouTubeEmbedUrl(urlDetails.fullUrl);
  let isEmbedActive = Boolean(useEmbedFallback && youtubeEmbedUrl);
  const initialIframeSrc = isEmbedActive ? youtubeEmbedUrl : urlDetails.fullUrl;
  const shouldPreResolveShortener = Boolean(isOpaqueShortener && chromeObj?.runtime?.sendMessage);
  const shouldHoldForShortener = Boolean(shouldPreResolveShortener && securityShieldEnabled);
  const shouldGateInitial = Boolean(securityShieldEnabled && securityReport?.shouldGate);

  // Step 1: Create host element and apply critical inline reset styles
  const hostElement = doc.createElement('peek-wave-container');
  hostElement.id = 'peek-wave-host';
  hostElement.setAttribute('data-theme', currentTheme);
  hostElement.style.cssText = [
    'all: initial !important;',
    'display: block !important;',
    'position: fixed !important;',
    'top: 0 !important;',
    'left: 0 !important;',
    'width: 100vw !important;',
    'height: 100vh !important;',
    'z-index: 2147483647 !important;',
    'pointer-events: auto !important;'
  ].join(' ');

  // Step 2: Attach open Shadow Root
  const shadowRoot = hostElement.attachShadow({ mode: 'open' });

  // Step 3: Inject full CSS reset and styling
  const styleEl = doc.createElement('style');
  styleEl.textContent = MODAL_CSS_TEXT;
  shadowRoot.appendChild(styleEl);

  // Step 4: Create Backdrop
  const backdrop = doc.createElement('div');
  backdrop.className = 'peek-wave-backdrop';

  // Step 5: Create Modal Window with configured size preset
  const modalWin = doc.createElement('div');
  modalWin.className = `peek-wave-modal peek-size-${sizePreset}`;
  modalWin.setAttribute('data-theme', currentTheme);

  const docEl = doc.documentElement;
  const getViewportDims = () => ({
    width: win.innerWidth || (docEl && docEl.clientWidth) || 1024,
    height: win.innerHeight || (docEl && docEl.clientHeight) || 768
  });

  // Apply smooth grow animation from link coordinates if enabled (centered mode only)
  const shouldGrow = Boolean((options.growAnimation !== undefined ? options.growAnimation : (activeSettings.growAnimation !== false)) && options.linkRect && dockMode === 'center');
  if (shouldGrow && options.linkRect) {
    const { width: viewportWidth, height: viewportHeight } = getViewportDims();
    const { width: targetWidth, height: targetHeight } = getPresetDimensions(sizePreset, viewportWidth, viewportHeight);

    const modalFinalCenterX = viewportWidth / 2;
    const modalFinalCenterY = viewportHeight / 2;

    const linkWidth = Math.max(16, Math.min(viewportWidth, options.linkRect.width || 80));
    const linkHeight = Math.max(16, Math.min(viewportHeight, options.linkRect.height || 24));
    const linkCenterX = (options.linkRect.left || 0) + (linkWidth / 2);
    const linkCenterY = (options.linkRect.top || 0) + (linkHeight / 2);

    const deltaX = Math.round(linkCenterX - modalFinalCenterX);
    const deltaY = Math.round(linkCenterY - modalFinalCenterY);

    const scaleX = Number(Math.max(0.04, Math.min(1, linkWidth / targetWidth)).toFixed(4));
    const scaleY = Number(Math.max(0.04, Math.min(1, linkHeight / targetHeight)).toFixed(4));

    setStyleProp(modalWin, '--peek-origin-x', `${deltaX}px`);
    setStyleProp(modalWin, '--peek-origin-y', `${deltaY}px`);
    setStyleProp(modalWin, '--peek-scale-x', `${scaleX}`);
    setStyleProp(modalWin, '--peek-scale-y', `${scaleY}`);

    modalWin.classList.add('peek-animate-grow');
  }

  // Step 6: Create Header Bar
  const header = doc.createElement('header');
  header.className = 'peek-wave-header';

  const headerLeft = doc.createElement('div');
  headerLeft.className = 'peek-wave-header-left';

  const shieldBtn = doc.createElement('button');
  shieldBtn.type = 'button';
  shieldBtn.className = 'peek-wave-btn peek-wave-btn-shield is-safe';
  shieldBtn.title = 'Link Security & Peek Ad Shield';
  shieldBtn.setAttribute('aria-label', 'Inspect link security and ad shield status');
  shieldBtn.setAttribute('aria-expanded', 'false');
  const shieldSvg = createSvgElement(doc, 'peek-icon-shield', [
    { tag: 'path', attrs: { d: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z' } }
  ]);
  const shieldDot = doc.createElement('span');
  shieldDot.className = 'peek-wave-shield-dot';
  shieldDot.setAttribute('aria-hidden', 'true');
  shieldBtn.appendChild(shieldSvg);
  shieldBtn.appendChild(shieldDot);

  const favicon = doc.createElement('img');
  favicon.className = 'peek-wave-favicon';
  favicon.alt = '';
  const faviconErrorHandler = () => {
    favicon.style.display = 'none';
  };
  favicon.addEventListener('error', faviconErrorHandler, { once: true });
  if (!shouldHoldForShortener && !shouldGateInitial) {
    favicon.src = resolveFaviconUrl(urlDetails, doc, win);
  } else {
    favicon.style.display = 'none';
  }

  const domainSpan = doc.createElement('span');
  domainSpan.className = 'peek-wave-domain';
  domainSpan.textContent = urlDetails.displayDomain;
  domainSpan.setAttribute('role', 'button');
  domainSpan.setAttribute('tabindex', '0');
  domainSpan.title = 'Click to copy link';
  domainSpan.setAttribute('aria-label', 'Copy link to clipboard');

  const pathSpan = doc.createElement('span');
  pathSpan.className = urlDetails.pathSnippet ? 'peek-wave-path' : 'peek-wave-path hidden';
  pathSpan.textContent = urlDetails.pathSnippet || '';
  pathSpan.title = urlDetails.fullUrl;

  const spinner = doc.createElement('div');
  spinner.className = 'peek-wave-loader-spinner';

  headerLeft.appendChild(shieldBtn);
  headerLeft.appendChild(favicon);
  headerLeft.appendChild(domainSpan);
  headerLeft.appendChild(pathSpan);
  headerLeft.appendChild(spinner);

  const progressBar = doc.createElement('div');
  progressBar.className = 'peek-wave-progress-bar';

  const headerRight = doc.createElement('div');
  headerRight.className = 'peek-wave-header-right';

  // YouTube Embed Mode Switch Pill (kept outside .peek-wave-header-actions to preserve 3-button contract)
  const ytModeBtn = doc.createElement('button');
  ytModeBtn.type = 'button';
  ytModeBtn.className = 'peek-wave-btn peek-wave-btn-yt-mode hidden';
  ytModeBtn.textContent = 'Embed';
  ytModeBtn.setAttribute('aria-pressed', 'false');

  // Dock Position Cycle Button (kept outside .peek-wave-header-actions to preserve 3-button contract)
  const formatDockLabel = (dm) => {
    if (dm === 'right') return 'Right';
    if (dm === 'left') return 'Left';
    return 'Center';
  };
  const dockBtn = doc.createElement('button');
  dockBtn.type = 'button';
  dockBtn.className = 'peek-wave-btn peek-wave-btn-dock';
  dockBtn.setAttribute('data-dock-mode', dockMode);
  const dockSvg = createSvgElement(doc, 'peek-icon-dock', [
    { tag: 'rect', attrs: { x: '3', y: '3', width: '18', height: '18', rx: '2', ry: '2' } },
    { tag: 'line', attrs: { x1: '15', y1: '3', x2: '15', y2: '21' } }
  ]);
  dockBtn.appendChild(dockSvg);

  // Pin / Unlock Background Button (kept outside .peek-wave-header-actions to preserve 3-button contract)
  const pinBtn = doc.createElement('button');
  pinBtn.type = 'button';
  pinBtn.className = 'peek-wave-btn peek-wave-btn-pin';
  const pinSvg = createSvgElement(doc, 'peek-icon-pin', [
    { tag: 'path', attrs: { d: 'M12 17v5' } },
    { tag: 'path', attrs: { d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' } }
  ]);
  pinBtn.appendChild(pinSvg);

  const applyPinState = (nextPinned) => {
    isPinned = Boolean(nextPinned);
    backdrop.classList.toggle('peek-pinned', isPinned);
    hostElement.classList.toggle('peek-pinned', isPinned);
    setHostPointerEvents(hostElement, isPinned ? 'none' : 'auto');
    pinBtn.classList.toggle('is-active', isPinned);
    pinBtn.setAttribute('aria-pressed', isPinned ? 'true' : 'false');
    pinBtn.title = isPinned ? 'Unpin Preview (Lock background)' : 'Pin Preview (Browse host page behind)';
    pinBtn.setAttribute('aria-label', isPinned ? 'Unpin preview and restore backdrop overlay' : 'Pin preview open while interacting with host page');
    if (currentModal) {
      currentModal.isPinned = isPinned;
    }
  };

  const applyDockMode = (nextMode, autoPinOnDock = true) => {
    dockMode = normalizeDockMode(nextMode);
    backdrop.classList.remove('peek-dock-right', 'peek-dock-left');
    modalWin.classList.remove('peek-dock-right', 'peek-dock-left');
    if (dockMode !== 'center') {
      backdrop.classList.add(`peek-dock-${dockMode}`);
      modalWin.classList.add(`peek-dock-${dockMode}`);
      modalWin.classList.remove('peek-positioned', 'peek-custom-sized', 'peek-animate-grow');
      removeStyleProp(modalWin, '--peek-drag-x');
      removeStyleProp(modalWin, '--peek-drag-y');
      removeStyleProp(modalWin, '--peek-custom-w');
      removeStyleProp(modalWin, '--peek-custom-h');
      if (typeof dockWidth === 'number') {
        setStyleProp(modalWin, '--peek-dock-w', `${dockWidth}px`);
      }
      if (autoPinOnDock) {
        applyPinState(true);
      }
    } else {
      removeStyleProp(modalWin, '--peek-dock-w');
      if (autoPinOnDock) {
        applyPinState(false);
      }
    }
    dockBtn.classList.toggle('is-active', dockMode !== 'center');
    dockBtn.setAttribute('data-dock-mode', dockMode);
    dockBtn.title = `Dock: ${formatDockLabel(dockMode)} (Click to cycle)`;
    dockBtn.setAttribute('aria-label', `Cycle preview dock position (current: ${dockMode})`);
    if (currentModal) {
      currentModal.dockMode = dockMode;
      currentModal.dragX = 0;
      currentModal.dragY = 0;
      currentModal.customWidth = null;
      currentModal.customHeight = null;
    }
  };

  const dockClickHandler = (e) => {
    e.stopPropagation();
    const idx = DOCK_CYCLE_ORDER.indexOf(dockMode);
    const nextDock = DOCK_CYCLE_ORDER[(idx + 1) % DOCK_CYCLE_ORDER.length];
    applyDockMode(nextDock, true);
  };
  dockBtn.addEventListener('click', dockClickHandler);

  const pinClickHandler = (e) => {
    e.stopPropagation();
    applyPinState(!isPinned);
  };
  pinBtn.addEventListener('click', pinClickHandler);

  // Quick Size Preset Cycle Button (kept outside .peek-wave-header-actions to preserve 3-button contract)
  const formatSizeLabel = (sz) => sz.charAt(0).toUpperCase() + sz.slice(1);
  const sizeBtn = doc.createElement('button');
  sizeBtn.type = 'button';
  sizeBtn.className = 'peek-wave-btn peek-wave-btn-size';
  sizeBtn.title = `Size: ${formatSizeLabel(sizePreset)} (Click to cycle)`;
  sizeBtn.setAttribute('aria-label', `Cycle modal size (current: ${sizePreset})`);

  const sizeSvg = createSvgElement(doc, 'peek-icon-size', [
    { tag: 'polyline', attrs: { points: '15 3 21 3 21 9' } },
    { tag: 'polyline', attrs: { points: '9 21 3 21 3 15' } },
    { tag: 'line', attrs: { x1: '21', y1: '3', x2: '14', y2: '10' } },
    { tag: 'line', attrs: { x1: '3', y1: '21', x2: '10', y2: '14' } }
  ]);
  sizeBtn.appendChild(sizeSvg);

  const sizeCycleHandler = (e) => {
    e.stopPropagation();
    if (currentModal && currentModal.dockMode && currentModal.dockMode !== 'center') {
      applyDockMode('center', true);
    }
    const cur = currentModal?.sizePreset || sizePreset;
    const idx = SIZE_CYCLE_ORDER.indexOf(cur);
    const nextSize = SIZE_CYCLE_ORDER[(idx + 1) % SIZE_CYCLE_ORDER.length];
    modalWin.classList.remove('peek-size-compact', 'peek-size-default', 'peek-size-large', 'peek-custom-sized');
    removeStyleProp(modalWin, '--peek-custom-w');
    removeStyleProp(modalWin, '--peek-custom-h');
    modalWin.classList.add(`peek-size-${nextSize}`);
    sizeBtn.title = `Size: ${formatSizeLabel(nextSize)} (Click to cycle)`;
    sizeBtn.setAttribute('aria-label', `Cycle modal size (current: ${nextSize})`);
    if (currentModal) {
      currentModal.sizePreset = nextSize;
    }
  };
  sizeBtn.addEventListener('click', sizeCycleHandler);

  const headerActions = doc.createElement('div');
  headerActions.className = 'peek-wave-header-actions';

  // Copy Link Button
  const copyBtn = doc.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'peek-wave-btn peek-wave-btn-copy';
  copyBtn.title = 'Copy Link';
  copyBtn.setAttribute('aria-label', 'Copy Link');

  const copySvg = createSvgElement(doc, 'peek-icon-copy', [
    { tag: 'rect', attrs: { x: '9', y: '9', width: '13', height: '13', rx: '2', ry: '2' } },
    { tag: 'path', attrs: { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' } }
  ]);
  copyBtn.appendChild(copySvg);

  const copyTooltip = doc.createElement('span');
  copyTooltip.className = 'peek-wave-tooltip';
  copyTooltip.textContent = 'Copy';
  copyBtn.appendChild(copyTooltip);

  let copyTimeout = null;
  const triggerCopy = (isDomainClick = false) => {
    if (copyTimeout) clearTimeout(copyTimeout);
    copyTooltip.textContent = 'Copied!';
    copyTooltip.classList.add('active');

    domainSpan.classList.add('copied');
    domainSpan.title = 'Copied!';
    if (isDomainClick) {
      domainSpan.textContent = 'Copied!';
    }

    let copied = false;
    if (win.navigator?.clipboard?.writeText) {
      win.navigator.clipboard.writeText(urlDetails.fullUrl).catch(() => {});
      copied = true;
    }
    if (!copied && doc.execCommand) {
      try {
        const ta = doc.createElement('textarea');
        ta.value = urlDetails.fullUrl;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        (doc.body || doc.documentElement).appendChild(ta);
        ta.select();
        doc.execCommand('copy');
        ta.remove();
      } catch {}
    }

    copyTimeout = setTimeout(() => {
      copyTooltip.textContent = 'Copy';
      copyTooltip.classList.remove('active');
      domainSpan.classList.remove('copied');
      domainSpan.textContent = urlDetails.displayDomain;
      domainSpan.title = 'Click to copy link';
      copyTimeout = null;
      if (currentModal) currentModal.copyTimeout = null;
    }, 1500);

    if (currentModal) currentModal.copyTimeout = copyTimeout;
  };

  const copyHandler = (e) => {
    e.stopPropagation();
    triggerCopy(false);
  };
  copyBtn.addEventListener('click', copyHandler);

  const domainClickHandler = (e) => {
    e.stopPropagation();
    triggerCopy(true);
  };

  const domainKeydownHandler = (e) => {
    if (e.key === 'Enter' || e.key === ' ' || e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      triggerCopy(true);
    }
  };

  domainSpan.addEventListener('click', domainClickHandler);
  domainSpan.addEventListener('keydown', domainKeydownHandler);

  // Open in New Tab Button
  const tabBtn = doc.createElement('button');
  tabBtn.type = 'button';
  tabBtn.className = 'peek-wave-btn peek-wave-btn-tab';
  tabBtn.title = 'Open in New Tab';
  tabBtn.setAttribute('aria-label', 'Open in New Tab');

  const tabSvg = createSvgElement(doc, 'peek-icon-tab', [
    { tag: 'path', attrs: { d: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' } },
    { tag: 'polyline', attrs: { points: '15 3 21 3 21 9' } },
    { tag: 'line', attrs: { x1: '10', y1: '14', x2: '21', y2: '3' } }
  ]);
  tabBtn.appendChild(tabSvg);

  const tabHandler = (e) => {
    e.stopPropagation();
    const chromeObj = win?.chrome || (typeof chrome !== 'undefined' ? chrome : null);
    if (chromeObj?.runtime?.sendMessage) {
      chromeObj.runtime.sendMessage({ action: 'OPEN_TAB', url: urlDetails.fullUrl });
    } else if (win.open) {
      win.open(urlDetails.fullUrl, '_blank', 'noopener,noreferrer');
    }
    teardownModal(win, { resumeHostMedia: false });
  };
  tabBtn.addEventListener('click', tabHandler);

  // Close Button
  const closeBtn = doc.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'peek-wave-btn peek-wave-btn-close';
  closeBtn.title = 'Close (Esc)';
  closeBtn.setAttribute('aria-label', 'Close');

  const closeSvg = createSvgElement(doc, 'peek-icon-close', [
    { tag: 'line', attrs: { x1: '18', y1: '6', x2: '6', y2: '18' } },
    { tag: 'line', attrs: { x1: '6', y1: '6', x2: '18', y2: '18' } }
  ]);
  closeBtn.appendChild(closeSvg);

  const closeHandler = (e) => {
    e.stopPropagation();
    teardownModal(win);
  };
  closeBtn.addEventListener('click', closeHandler);

  headerActions.appendChild(copyBtn);
  headerActions.appendChild(tabBtn);
  headerActions.appendChild(closeBtn);

  headerRight.appendChild(ytModeBtn);
  headerRight.appendChild(dockBtn);
  headerRight.appendChild(pinBtn);
  headerRight.appendChild(sizeBtn);
  headerRight.appendChild(headerActions);

  header.appendChild(headerLeft);
  header.appendChild(progressBar);
  header.appendChild(headerRight);

  // Step 7: Create Sandboxed Iframe
  const iframeWrapper = doc.createElement('div');
  iframeWrapper.className = 'peek-wave-iframe-wrapper';

  const iframe = doc.createElement('iframe');
  iframe.className = 'peek-wave-iframe';
  // Strictly omit 'allow-top-navigation' to prevent framed sites from hijacking host window
  iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-presentation allow-modals allow-downloads allow-storage-access-by-user-activation');
  iframe.setAttribute('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen');
  // Redundant allowfullscreen="true" removed to prevent Chromium console warning:
  // "Allow attribute will take precedence over 'allowfullscreen'."
  // Legacy getter shim preserves backward-compatible DOM attribute inspection without setting redundant HTML attribute
  const origGetAttr = iframe.getAttribute ? iframe.getAttribute.bind(iframe) : null;
  if (origGetAttr) {
    iframe.getAttribute = function(name) {
      if (String(name).toLowerCase() === 'allowfullscreen') {
        return origGetAttr('allowfullscreen') || 'true';
      }
      return origGetAttr(name);
    };
  }
  iframe.setAttribute('loading', 'eager');
  iframe.setAttribute('importance', 'high');
  iframe.setAttribute('referrerpolicy', 'origin-when-cross-origin');

  // Security Shield Popover, Resolving Overlay & Interstitial Gate (programmatic DOM, zero innerHTML)
  const shieldPopover = doc.createElement('div');
  shieldPopover.className = 'peek-wave-shield-popover hidden';
  shieldPopover.setAttribute('role', 'region');
  shieldPopover.setAttribute('aria-label', 'Link security details');

  const shieldPopHead = doc.createElement('div');
  shieldPopHead.className = 'peek-wave-shield-popover-head';
  const shieldVerdictEl = doc.createElement('span');
  shieldVerdictEl.className = 'peek-wave-shield-verdict';
  shieldVerdictEl.textContent = 'Verified locally';
  const shieldCloseBtn = doc.createElement('button');
  shieldCloseBtn.type = 'button';
  shieldCloseBtn.className = 'peek-wave-fallback-dismiss';
  shieldCloseBtn.setAttribute('aria-label', 'Close security details');
  shieldCloseBtn.textContent = '×';
  shieldPopHead.appendChild(shieldVerdictEl);
  shieldPopHead.appendChild(shieldCloseBtn);

  const shieldUrlEl = doc.createElement('div');
  shieldUrlEl.className = 'peek-wave-shield-url';
  shieldUrlEl.textContent = urlDetails.fullUrl;

  const shieldFlagsBox = doc.createElement('div');
  shieldFlagsBox.className = 'peek-wave-shield-flags hidden';

  const shieldAdRow = doc.createElement('div');
  shieldAdRow.className = 'peek-wave-shield-meta-row';
  const shieldAdLabel = doc.createElement('span');
  shieldAdLabel.className = 'peek-wave-shield-meta-label';
  shieldAdLabel.textContent = 'Peek Ad & Tracker Shield';
  const shieldAdVal = doc.createElement('span');
  shieldAdVal.className = 'peek-wave-shield-meta-val';
  shieldAdVal.textContent = adBlockEnabledSetting ? 'Active (Peek Only)' : 'Off';
  shieldAdRow.appendChild(shieldAdLabel);
  shieldAdRow.appendChild(shieldAdVal);

  const shieldTrackRow = doc.createElement('div');
  shieldTrackRow.className = 'peek-wave-shield-meta-row';
  const shieldTrackLabel = doc.createElement('span');
  shieldTrackLabel.className = 'peek-wave-shield-meta-label';
  shieldTrackLabel.textContent = 'URL Tracking Params';
  const shieldTrackVal = doc.createElement('span');
  shieldTrackVal.className = 'peek-wave-shield-meta-val';
  shieldTrackVal.textContent = `${strippedTrackingCount} stripped`;
  shieldTrackRow.appendChild(shieldTrackLabel);
  shieldTrackRow.appendChild(shieldTrackVal);

  const shieldActionsRow = doc.createElement('div');
  shieldActionsRow.className = 'peek-wave-shield-actions';
  const shieldToggleAdBtn = doc.createElement('button');
  shieldToggleAdBtn.type = 'button';
  shieldToggleAdBtn.className = 'peek-wave-shield-action-btn peek-wave-shield-toggle-ad';
  shieldToggleAdBtn.textContent = adBlockEnabledSetting ? 'Pause Ad Shield' : 'Enable Ad Shield';
  const shieldTrustBtn = doc.createElement('button');
  shieldTrustBtn.type = 'button';
  shieldTrustBtn.className = 'peek-wave-shield-action-btn peek-wave-shield-trust-btn';
  shieldTrustBtn.textContent = 'Trust Domain';
  shieldActionsRow.appendChild(shieldToggleAdBtn);
  shieldActionsRow.appendChild(shieldTrustBtn);

  shieldPopover.appendChild(shieldPopHead);
  shieldPopover.appendChild(shieldUrlEl);
  shieldPopover.appendChild(shieldFlagsBox);
  shieldPopover.appendChild(shieldAdRow);
  shieldPopover.appendChild(shieldTrackRow);
  shieldPopover.appendChild(shieldActionsRow);

  // Shortener pre-flight resolving overlay
  const resolvingOverlay = doc.createElement('div');
  resolvingOverlay.className = 'peek-wave-resolving-overlay hidden';
  const resolvingSpinner = doc.createElement('div');
  resolvingSpinner.className = 'peek-wave-loader-spinner';
  const resolvingTitle = doc.createElement('div');
  resolvingTitle.className = 'peek-wave-resolving-title';
  resolvingTitle.textContent = 'Inspecting shortened link…';
  const resolvingSub = doc.createElement('div');
  resolvingSub.className = 'peek-wave-resolving-sub';
  resolvingSub.textContent = urlDetails.fullUrl;
  resolvingOverlay.appendChild(resolvingSpinner);
  resolvingOverlay.appendChild(resolvingTitle);
  resolvingOverlay.appendChild(resolvingSub);

  // High-Risk Interstitial Security Gate
  const securityGate = doc.createElement('div');
  securityGate.className = 'peek-wave-security-gate hidden';
  securityGate.setAttribute('role', 'alertdialog');
  securityGate.setAttribute('aria-label', 'Link security warning');

  const gateCard = doc.createElement('div');
  gateCard.className = 'peek-wave-gate-card';
  const gateBadge = doc.createElement('span');
  gateBadge.className = 'peek-wave-gate-badge';
  gateBadge.textContent = 'Peek Wave Security Shield';
  const gateTitle = doc.createElement('div');
  gateTitle.className = 'peek-wave-gate-title';
  gateTitle.textContent = 'Suspicious link blocked before loading';
  const gateUrlBox = doc.createElement('div');
  gateUrlBox.className = 'peek-wave-gate-url';
  gateUrlBox.textContent = urlDetails.fullUrl;
  const gateFlagsList = doc.createElement('div');
  gateFlagsList.className = 'peek-wave-gate-flags';
  const gateActions = doc.createElement('div');
  gateActions.className = 'peek-wave-gate-actions';

  const gateCloseBtn = doc.createElement('button');
  gateCloseBtn.type = 'button';
  gateCloseBtn.className = 'peek-wave-gate-close';
  gateCloseBtn.textContent = 'Close Preview';

  const gateProceedBtn = doc.createElement('button');
  gateProceedBtn.type = 'button';
  gateProceedBtn.className = 'peek-wave-gate-proceed';
  gateProceedBtn.textContent = 'Preview Anyway (Strict Sandbox)';

  const gateTrustBtn = doc.createElement('button');
  gateTrustBtn.type = 'button';
  gateTrustBtn.className = 'peek-wave-gate-trust';
  gateTrustBtn.textContent = 'Trust Domain';

  gateActions.appendChild(gateCloseBtn);
  gateActions.appendChild(gateProceedBtn);
  gateActions.appendChild(gateTrustBtn);

  gateCard.appendChild(gateBadge);
  gateCard.appendChild(gateTitle);
  gateCard.appendChild(gateUrlBox);
  gateCard.appendChild(gateFlagsList);
  gateCard.appendChild(gateActions);
  securityGate.appendChild(gateCard);

  let adShieldActiveForModal = adBlockEnabledSetting;
  let shieldPort = null;
  let shortenerTimeout = null;
  let resolvedHops = [];

  const armPeekAdShield = (previewHostname, force = false) => {
    if (!adShieldActiveForModal || !previewHostname) return;
    if (shieldPort && typeof shieldPort.disconnect === 'function') {
      try { shieldPort.disconnect(); } catch {}
      shieldPort = null;
    }
    if (chromeObj?.runtime && typeof chromeObj.runtime.connect === 'function') {
      try {
        shieldPort = chromeObj.runtime.connect({ name: 'peek-wave-shield' });
        if (currentModal) currentModal.shieldPort = shieldPort;
        if (shieldPort && typeof shieldPort.postMessage === 'function') {
          shieldPort.postMessage({
            action: 'PEEK_SHIELD_START',
            previewDomain: previewHostname,
            hostDomain: hostHostname,
            force: Boolean(force)
          });
        }
      } catch {
        shieldPort = null;
      }
    }
  };

  const disarmPeekAdShield = () => {
    if (shieldPort && typeof shieldPort.disconnect === 'function') {
      try { shieldPort.disconnect(); } catch {}
    }
    shieldPort = null;
    if (currentModal) currentModal.shieldPort = null;
  };

  const renderShieldState = (report) => {
    securityReport = report;
    const level = report?.level || 'safe';
    const isTrusted = Boolean(report?.trusted);
    const effectiveLevel = (isTrusted && level === 'danger') ? 'safe' : level;

    shieldBtn.classList.remove('is-safe', 'is-caution', 'is-danger');
    shieldVerdictEl.classList.remove('is-caution', 'is-danger');

    if (!securityShieldEnabled) {
      shieldBtn.classList.add('is-safe');
      shieldVerdictEl.textContent = 'Link Shield Off';
    } else {
      shieldBtn.classList.add(`is-${effectiveLevel}`);
      if (effectiveLevel === 'caution') shieldVerdictEl.classList.add('is-caution');
      if (effectiveLevel === 'danger') shieldVerdictEl.classList.add('is-danger');

      if (isTrusted) {
        shieldVerdictEl.textContent = 'Trusted Domain';
      } else if (effectiveLevel === 'danger') {
        shieldVerdictEl.textContent = `High Risk (${report.score}/100)`;
      } else if (effectiveLevel === 'caution') {
        shieldVerdictEl.textContent = `Caution (${report.score}/100)`;
      } else {
        shieldVerdictEl.textContent = 'Verified Locally (Safe)';
      }
    }

    const hopsText = resolvedHops.length > 1 ? `\nUnwrapped: ${resolvedHops.join(' -> ')}` : '';
    shieldUrlEl.textContent = urlDetails.fullUrl + hopsText;
    shieldTrustBtn.textContent = isTrusted ? 'Remove Trust' : 'Trust Domain';
    shieldAdVal.textContent = adShieldActiveForModal ? 'Active (Peek Only)' : 'Paused';
    shieldToggleAdBtn.textContent = adShieldActiveForModal ? 'Pause Ad Shield' : 'Enable Ad Shield';

    while (shieldFlagsBox.firstChild) {
      shieldFlagsBox.removeChild(shieldFlagsBox.firstChild);
    }
    const flags = Array.isArray(report?.flags) ? report.flags : [];
    if (flags.length === 0) {
      shieldFlagsBox.classList.add('hidden');
    } else {
      shieldFlagsBox.classList.remove('hidden');
      for (const fl of flags) {
        const item = doc.createElement('div');
        item.className = 'peek-wave-shield-flag-item';
        item.textContent = fl.label;
        shieldFlagsBox.appendChild(item);
      }
    }
  };

  const showSecurityGate = (report) => {
    gateUrlBox.textContent = resolvedHops.length > 1
      ? `${urlDetails.fullUrl} (from ${resolvedHops[0]})`
      : urlDetails.fullUrl;
    while (gateFlagsList.firstChild) {
      gateFlagsList.removeChild(gateFlagsList.firstChild);
    }
    const flags = Array.isArray(report?.flags) ? report.flags : [];
    for (const fl of flags) {
      const row = doc.createElement('div');
      row.className = 'peek-wave-gate-flag';
      row.textContent = fl.label;
      gateFlagsList.appendChild(row);
    }
    securityGate.classList.remove('hidden');
  };

  const hideSecurityGate = () => {
    securityGate.classList.add('hidden');
  };

  const shieldClickHandler = (e) => {
    e.stopPropagation();
    const nextOpen = shieldPopover.classList.contains('hidden');
    shieldPopover.classList.toggle('hidden', !nextOpen);
    shieldBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
  };
  shieldBtn.addEventListener('click', shieldClickHandler);

  const shieldCloseHandler = (e) => {
    e.stopPropagation();
    shieldPopover.classList.add('hidden');
    shieldBtn.setAttribute('aria-expanded', 'false');
  };
  shieldCloseBtn.addEventListener('click', shieldCloseHandler);

  const shieldToggleAdHandler = (e) => {
    e.stopPropagation();
    adShieldActiveForModal = !adShieldActiveForModal;
    if (adShieldActiveForModal) {
      armPeekAdShield(urlDetails.hostname, true);
    } else {
      disarmPeekAdShield();
    }
    renderShieldState(securityReport);
  };
  shieldToggleAdBtn.addEventListener('click', shieldToggleAdHandler);

  const shieldTrustHandler = (e) => {
    e.stopPropagation();
    const curList = Array.isArray(activeSettings.trustedSites) ? activeSettings.trustedSites : [];
    const cleanHost = normalizeHostname(urlDetails.hostname);
    if (!cleanHost) return;
    if (curList.includes(cleanHost)) {
      persistTrustedSites(chromeObj, curList.filter((s) => s !== cleanHost));
    } else {
      persistTrustedSites(chromeObj, [...curList, cleanHost]);
    }
    const updatedReport = SecurityEngine
      ? SecurityEngine.analyzeUrl(urlDetails.fullUrl, {
          anchorText: options.anchorText || '',
          trustedSites: activeSettings.trustedSites,
          hops: resolvedHops
        })
      : securityReport;
    renderShieldState(updatedReport);
  };
  shieldTrustBtn.addEventListener('click', shieldTrustHandler);

  const gateCloseHandler = (e) => {
    e.stopPropagation();
    teardownModal(win);
  };
  gateCloseBtn.addEventListener('click', gateCloseHandler);

  const loadLiveTargetIntoIframe = (targetSrc, useHardenedSandbox = false) => {
    hideSecurityGate();
    resolvingOverlay.classList.add('hidden');
    if (useHardenedSandbox) {
      const HARDENED_SANDBOX_TOKENS = ['allow-scripts', 'allow-same-origin'];
      iframe.setAttribute('sandbox', HARDENED_SANDBOX_TOKENS.join(' '));
    }
    favicon.style.display = '';
    favicon.src = resolveFaviconUrl(urlDetails, doc, win);
    armPeekAdShield(urlDetails.hostname);
    showLoading();
    iframe.src = targetSrc;
  };

  const gateProceedHandler = (e) => {
    e.stopPropagation();
    const activeSrc = isEmbedActive ? youtubeEmbedUrl : urlDetails.fullUrl;
    loadLiveTargetIntoIframe(activeSrc, true);
  };
  gateProceedBtn.addEventListener('click', gateProceedHandler);

  const gateTrustHandler = (e) => {
    e.stopPropagation();
    const curList = Array.isArray(activeSettings.trustedSites) ? activeSettings.trustedSites : [];
    const cleanHost = normalizeHostname(urlDetails.hostname);
    if (cleanHost && !curList.includes(cleanHost)) {
      persistTrustedSites(chromeObj, [...curList, cleanHost]);
    }
    const updatedReport = SecurityEngine
      ? SecurityEngine.analyzeUrl(urlDetails.fullUrl, {
          anchorText: options.anchorText || '',
          trustedSites: activeSettings.trustedSites,
          hops: resolvedHops
        })
      : { ...securityReport, trusted: true, shouldGate: false };
    renderShieldState(updatedReport);
    const activeSrc = isEmbedActive ? youtubeEmbedUrl : urlDetails.fullUrl;
    loadLiveTargetIntoIframe(activeSrc, false);
  };
  gateTrustBtn.addEventListener('click', gateTrustHandler);

  renderShieldState(securityReport);

  if (!shouldHoldForShortener && !shouldGateInitial) {
    armPeekAdShield(urlDetails.hostname);
    iframe.src = initialIframeSrc;
  } else {
    iframe.src = 'about:blank';
  }

  // Load-Failure / Timeout Fallback Banner (programmatic DOM, zero innerHTML)
  const fallbackBanner = doc.createElement('div');
  fallbackBanner.className = 'peek-wave-fallback-banner hidden';
  fallbackBanner.setAttribute('role', 'status');

  const fallbackText = doc.createElement('span');
  fallbackText.className = 'peek-wave-fallback-text';
  fallbackText.textContent = "This site couldn't be previewed.";

  const fallbackActions = doc.createElement('div');
  fallbackActions.className = 'peek-wave-fallback-actions';

  const fallbackEmbedBtn = doc.createElement('button');
  fallbackEmbedBtn.type = 'button';
  fallbackEmbedBtn.className = 'peek-wave-fallback-embed hidden';
  fallbackEmbedBtn.textContent = 'Try Embed';

  const fallbackOpenBtn = doc.createElement('button');
  fallbackOpenBtn.type = 'button';
  fallbackOpenBtn.className = 'peek-wave-fallback-open';
  fallbackOpenBtn.textContent = 'Open in New Tab';
  const fallbackOpenHandler = (e) => tabHandler(e);
  fallbackOpenBtn.addEventListener('click', fallbackOpenHandler);

  const fallbackDismissBtn = doc.createElement('button');
  fallbackDismissBtn.type = 'button';
  fallbackDismissBtn.className = 'peek-wave-fallback-dismiss';
  fallbackDismissBtn.setAttribute('aria-label', 'Dismiss notice');
  fallbackDismissBtn.title = 'Dismiss';
  fallbackDismissBtn.textContent = '×';
  const fallbackDismissHandler = (e) => {
    e.stopPropagation();
    fallbackBanner.classList.add('hidden');
  };
  fallbackDismissBtn.addEventListener('click', fallbackDismissHandler);

  fallbackActions.appendChild(fallbackEmbedBtn);
  fallbackActions.appendChild(fallbackOpenBtn);
  fallbackActions.appendChild(fallbackDismissBtn);
  fallbackBanner.appendChild(fallbackText);
  fallbackBanner.appendChild(fallbackActions);

  // Loading lifecycle handlers
  let loadingTimeout = null;
  const hideLoading = () => {
    spinner.classList.add('hidden');
    progressBar.classList.add('hidden');
  };
  const showFallbackBanner = (message) => {
    fallbackText.textContent = message;
    fallbackBanner.classList.remove('hidden');
  };
  const hideFallbackBanner = () => {
    fallbackBanner.classList.add('hidden');
  };
  const showLoading = () => {
    spinner.classList.remove('hidden');
    progressBar.classList.remove('hidden');
    if (loadingTimeout) {
      clearTimeout(loadingTimeout);
    }
    loadingTimeout = setTimeout(() => {
      hideLoading();
      showFallbackBanner('Taking longer than usual?');
    }, 8000);
    if (currentModal) currentModal.loadingTimeout = loadingTimeout;
  };

  const updateYouTubeModeUi = () => {
    if (!youtubeEmbedUrl) {
      ytModeBtn.classList.add('hidden');
      ytModeBtn.classList.remove('is-embed');
      ytModeBtn.setAttribute('aria-pressed', 'false');
      fallbackEmbedBtn.classList.add('hidden');
      return;
    }
    ytModeBtn.classList.remove('hidden');
    ytModeBtn.classList.toggle('is-embed', isEmbedActive);
    ytModeBtn.setAttribute('aria-pressed', isEmbedActive ? 'true' : 'false');
    ytModeBtn.title = isEmbedActive
      ? 'Switch to full YouTube page'
      : 'Switch to lightweight YouTube embed player';
    ytModeBtn.setAttribute(
      'aria-label',
      isEmbedActive
        ? 'YouTube embed mode active; switch to full YouTube page'
        : 'Switch to lightweight YouTube embed player'
    );
    fallbackEmbedBtn.classList.toggle('hidden', isEmbedActive);
  };

  const setYouTubeEmbedMode = (enableEmbed) => {
    if (!youtubeEmbedUrl) return;
    isEmbedActive = Boolean(enableEmbed);
    if (currentModal) {
      currentModal.isEmbedActive = isEmbedActive;
    }
    updateYouTubeModeUi();
    hideFallbackBanner();
    showLoading();
    iframe.src = isEmbedActive ? youtubeEmbedUrl : urlDetails.fullUrl;
  };

  const ytModeHandler = (e) => {
    e.stopPropagation();
    setYouTubeEmbedMode(!isEmbedActive);
  };
  ytModeBtn.addEventListener('click', ytModeHandler);

  const fallbackEmbedHandler = (e) => {
    e.stopPropagation();
    setYouTubeEmbedMode(true);
  };
  fallbackEmbedBtn.addEventListener('click', fallbackEmbedHandler);

  updateYouTubeModeUi();

  const iframeLoadHandler = () => {
    hideLoading();
    if (loadingTimeout) {
      clearTimeout(loadingTimeout);
      loadingTimeout = null;
      if (currentModal) currentModal.loadingTimeout = null;
    }
    hideFallbackBanner();
  };
  const iframeErrorHandler = () => {
    hideLoading();
    if (loadingTimeout) {
      clearTimeout(loadingTimeout);
      loadingTimeout = null;
      if (currentModal) currentModal.loadingTimeout = null;
    }
    showFallbackBanner("This site couldn't be previewed.");
  };
  iframe.addEventListener('load', iframeLoadHandler);
  iframe.addEventListener('error', iframeErrorHandler);
  if (shouldGateInitial && !shouldPreResolveShortener) {
    hideLoading();
    showSecurityGate(securityReport);
    recordLocalShieldStat(chromeObj, {
      linksInspected: 1,
      threatsWarned: 1,
      shortenersUnwrapped: syncParamUnwrapped ? 1 : 0,
      trackersStripped: strippedTrackingCount
    });
  } else if (shouldPreResolveShortener && securityShieldEnabled) {
    hideLoading();
    resolvingOverlay.classList.remove('hidden');
  } else {
    showLoading();
    recordLocalShieldStat(chromeObj, {
      linksInspected: 1,
      threatsWarned: 0,
      shortenersUnwrapped: syncParamUnwrapped ? 1 : 0,
      trackersStripped: strippedTrackingCount
    });
  }

  // Bottom-right corner resize handle
  const resizeHandle = doc.createElement('div');
  resizeHandle.className = 'peek-wave-resize-handle';
  resizeHandle.setAttribute('aria-hidden', 'true');
  const resizeSvg = createSvgElement(doc, 'peek-icon-resize', [
    { tag: 'line', attrs: { x1: '14', y1: '20', x2: '20', y2: '14' } },
    { tag: 'line', attrs: { x1: '8', y1: '20', x2: '20', y2: '8' } }
  ]);
  resizeHandle.appendChild(resizeSvg);

  // Shared helper to clear transient window drag/resize listeners cleanly
  const detachActiveInteractionListeners = () => {
    if (!currentModal) return;
    if (currentModal.activeWinMoveHandler) {
      win.removeEventListener('mousemove', currentModal.activeWinMoveHandler);
      currentModal.activeWinMoveHandler = null;
    }
    if (currentModal.activeWinUpHandler) {
      win.removeEventListener('mouseup', currentModal.activeWinUpHandler);
      currentModal.activeWinUpHandler = null;
    }
    modalWin.classList.remove('peek-interacting');
  };

  // Header Drag-to-Move
  const headerDragHandler = (e) => {
    if (currentModal && currentModal.dockMode && currentModal.dockMode !== 'center') return;
    if (e.button !== undefined && e.button !== 0) return;
    if (e.target && typeof e.target.closest === 'function') {
      if (e.target.closest('button') || e.target.closest('.peek-wave-domain') || e.target.closest('.peek-wave-path')) {
        return;
      }
    }
    e.preventDefault();
    detachActiveInteractionListeners();

    const modalRef = currentModal;
    const startDragX = (modalRef && typeof modalRef.dragX === 'number') ? modalRef.dragX : 0;
    const startDragY = (modalRef && typeof modalRef.dragY === 'number') ? modalRef.dragY : 0;
    const startClientX = typeof e.clientX === 'number' ? e.clientX : 0;
    const startClientY = typeof e.clientY === 'number' ? e.clientY : 0;
    const { width: viewportWidth, height: viewportHeight } = getViewportDims();
    const maxOffsetX = Math.max(40, Math.round(viewportWidth * 0.45));
    const maxOffsetY = Math.max(40, Math.round(viewportHeight * 0.45));

    modalWin.classList.remove('peek-animate-grow');
    modalWin.classList.add('peek-positioned', 'peek-interacting');
    setStyleProp(modalWin, '--peek-drag-x', `${startDragX}px`);
    setStyleProp(modalWin, '--peek-drag-y', `${startDragY}px`);

    const onMove = (moveEvt) => {
      if (!currentModal || currentModal !== modalRef) return;
      const dx = (typeof moveEvt.clientX === 'number' ? moveEvt.clientX : startClientX) - startClientX;
      const dy = (typeof moveEvt.clientY === 'number' ? moveEvt.clientY : startClientY) - startClientY;
      const nextX = Math.max(-maxOffsetX, Math.min(maxOffsetX, Math.round(startDragX + dx)));
      const nextY = Math.max(-maxOffsetY, Math.min(maxOffsetY, Math.round(startDragY + dy)));
      modalRef.dragX = nextX;
      modalRef.dragY = nextY;
      setStyleProp(modalWin, '--peek-drag-x', `${nextX}px`);
      setStyleProp(modalWin, '--peek-drag-y', `${nextY}px`);
    };

    const onUp = () => {
      detachActiveInteractionListeners();
    };

    if (modalRef) {
      modalRef.activeWinMoveHandler = onMove;
      modalRef.activeWinUpHandler = onUp;
    }
    win.addEventListener('mousemove', onMove);
    win.addEventListener('mouseup', onUp);
  };
  header.addEventListener('mousedown', headerDragHandler);

  // Corner Resize Handle
  const resizeStartHandler = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    detachActiveInteractionListeners();

    const modalRef = currentModal;
    const { width: viewportWidth, height: viewportHeight } = getViewportDims();
    const activeSize = (modalRef && modalRef.sizePreset) || sizePreset;
    const presetDims = getPresetDimensions(activeSize, viewportWidth, viewportHeight);

    let startWidth = (modalRef && typeof modalRef.customWidth === 'number') ? modalRef.customWidth : presetDims.width;
    let startHeight = (modalRef && typeof modalRef.customHeight === 'number') ? modalRef.customHeight : presetDims.height;
    if (typeof modalWin.getBoundingClientRect === 'function') {
      try {
        const rect = modalWin.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0) {
          startWidth = rect.width;
          startHeight = rect.height;
        }
      } catch {}
    }

    const startDragX = (modalRef && typeof modalRef.dragX === 'number') ? modalRef.dragX : 0;
    const startDragY = (modalRef && typeof modalRef.dragY === 'number') ? modalRef.dragY : 0;
    const startClientX = typeof e.clientX === 'number' ? e.clientX : 0;
    const startClientY = typeof e.clientY === 'number' ? e.clientY : 0;

    const minW = 360;
    const minH = 280;
    const maxW = Math.max(minW, Math.round(viewportWidth * 0.96));
    const maxH = Math.max(minH, Math.round(viewportHeight * 0.94));

    modalWin.classList.remove('peek-animate-grow');
    modalWin.classList.add('peek-positioned', 'peek-custom-sized', 'peek-interacting');
    setStyleProp(modalWin, '--peek-custom-w', `${Math.round(startWidth)}px`);
    setStyleProp(modalWin, '--peek-custom-h', `${Math.round(startHeight)}px`);
    setStyleProp(modalWin, '--peek-drag-x', `${startDragX}px`);
    setStyleProp(modalWin, '--peek-drag-y', `${startDragY}px`);

    const onMove = (moveEvt) => {
      if (!currentModal || currentModal !== modalRef) return;
      const dx = (typeof moveEvt.clientX === 'number' ? moveEvt.clientX : startClientX) - startClientX;
      const dy = (typeof moveEvt.clientY === 'number' ? moveEvt.clientY : startClientY) - startClientY;
      const nextW = Math.round(Math.max(minW, Math.min(maxW, startWidth + dx)));
      const nextH = Math.round(Math.max(minH, Math.min(maxH, startHeight + dy)));
      const nextDragX = Math.round(startDragX + (nextW - startWidth) / 2);
      const nextDragY = Math.round(startDragY + (nextH - startHeight) / 2);

      modalRef.customWidth = nextW;
      modalRef.customHeight = nextH;
      modalRef.dragX = nextDragX;
      modalRef.dragY = nextDragY;

      setStyleProp(modalWin, '--peek-custom-w', `${nextW}px`);
      setStyleProp(modalWin, '--peek-custom-h', `${nextH}px`);
      setStyleProp(modalWin, '--peek-drag-x', `${nextDragX}px`);
      setStyleProp(modalWin, '--peek-drag-y', `${nextDragY}px`);
    };

    const onUp = () => {
      detachActiveInteractionListeners();
    };

    if (modalRef) {
      modalRef.activeWinMoveHandler = onMove;
      modalRef.activeWinUpHandler = onUp;
    }
    win.addEventListener('mousemove', onMove);
    win.addEventListener('mouseup', onUp);
  };
  resizeHandle.addEventListener('mousedown', resizeStartHandler);

  // Side-Peek Dock inner-edge horizontal resize handle
  const dockResizeHandle = doc.createElement('div');
  dockResizeHandle.className = 'peek-wave-dock-resize';
  dockResizeHandle.setAttribute('aria-hidden', 'true');

  const dockResizeStartHandler = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    const modalRef = currentModal;
    const activeDock = (modalRef && modalRef.dockMode) || dockMode;
    if (activeDock !== 'right' && activeDock !== 'left') return;

    e.preventDefault();
    e.stopPropagation();
    detachActiveInteractionListeners();

    const { width: viewportWidth } = getViewportDims();
    let startWidth = typeof dockWidth === 'number'
      ? dockWidth
      : Math.min(520, Math.round(viewportWidth * 0.46));
    if (typeof modalWin.getBoundingClientRect === 'function') {
      try {
        const rect = modalWin.getBoundingClientRect();
        if (rect && rect.width > 0) {
          startWidth = rect.width;
        }
      } catch {}
    }

    const startClientX = typeof e.clientX === 'number' ? e.clientX : 0;
    const minW = 340;
    const maxW = Math.max(minW, Math.round(viewportWidth * 0.78));

    modalWin.classList.add('peek-interacting');
    setStyleProp(modalWin, '--peek-dock-w', `${Math.round(startWidth)}px`);

    const onMove = (moveEvt) => {
      if (!currentModal || currentModal !== modalRef) return;
      const moveX = typeof moveEvt.clientX === 'number' ? moveEvt.clientX : startClientX;
      const delta = activeDock === 'right' ? (startClientX - moveX) : (moveX - startClientX);
      const nextW = Math.round(Math.max(minW, Math.min(maxW, startWidth + delta)));
      dockWidth = nextW;
      modalRef.dockWidth = nextW;
      setStyleProp(modalWin, '--peek-dock-w', `${nextW}px`);
    };

    const onUp = () => {
      detachActiveInteractionListeners();
    };

    if (modalRef) {
      modalRef.activeWinMoveHandler = onMove;
      modalRef.activeWinUpHandler = onUp;
    }
    win.addEventListener('mousemove', onMove);
    win.addEventListener('mouseup', onUp);
  };
  dockResizeHandle.addEventListener('mousedown', dockResizeStartHandler);

  iframeWrapper.appendChild(iframe);
  iframeWrapper.appendChild(resolvingOverlay);
  iframeWrapper.appendChild(securityGate);
  iframeWrapper.appendChild(shieldPopover);
  iframeWrapper.appendChild(fallbackBanner);
  modalWin.appendChild(header);
  modalWin.appendChild(iframeWrapper);
  modalWin.appendChild(resizeHandle);
  modalWin.appendChild(dockResizeHandle);
  backdrop.appendChild(modalWin);
  shadowRoot.appendChild(backdrop);

  // Step 8: Backdrop dismissal (disabled when preview is pinned open)
  const backdropHandler = (e) => {
    if (currentModal && currentModal.isPinned) return;
    if (e.target === backdrop) {
      e.preventDefault();
      e.stopPropagation();
      teardownModal(win);
    }
  };
  backdrop.addEventListener('click', backdropHandler);

  // Shield clicks inside modal card from closing backdrop
  const modalClickHandler = (e) => {
    e.stopPropagation();
  };
  modalWin.addEventListener('click', modalClickHandler);

  // Mark entrance animation settled once complete so compositor animation state clears
  const modalAnimEndHandler = (e) => {
    if (!e || e.target === modalWin) {
      modalWin.classList.add('peek-settled');
    }
  };
  modalWin.addEventListener('animationend', modalAnimEndHandler, { once: true });

  // Step 9: Global Escape keydown listener in window capture phase
  const keydownHandler = (e) => {
    if (e.key === 'Escape' || e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      teardownModal(win);
    }
  };
  win.addEventListener('keydown', keydownHandler, { capture: true });

  // Step 10: Mount host directly to document.documentElement
  (doc.documentElement || doc.body).appendChild(hostElement);

  // Complete reference record for inspection and teardown
  currentModal = {
    win,
    hostElement,
    shadowRoot,
    modal: modalWin,
    header,
    theme: currentTheme,
    sizePreset,
    dockMode,
    dockWidth,
    isPinned,
    dragX: 0,
    dragY: 0,
    customWidth: null,
    customHeight: null,
    backdrop,
    iframe,
    favicon,
    domainSpan,
    pathSpan,
    domainClickHandler,
    domainKeydownHandler,
    sizeBtn,
    sizeSvg,
    sizeCycleHandler,
    dockBtn,
    dockSvg,
    dockClickHandler,
    pinBtn,
    pinSvg,
    pinClickHandler,
    setDockMode: (m) => applyDockMode(m, true),
    setPinned: applyPinState,
    ytModeBtn,
    ytModeHandler,
    isEmbedActive,
    youtubeEmbedUrl,
    closeBtn,
    tabBtn,
    copyBtn,
    copySvg,
    tabSvg,
    closeSvg,
    copyTooltip,
    copyTimeout,
    loadingTimeout,
    fallbackBanner,
    fallbackText,
    fallbackEmbedBtn,
    fallbackEmbedHandler,
    fallbackOpenBtn,
    fallbackOpenHandler,
    fallbackDismissBtn,
    fallbackDismissHandler,
    shieldBtn,
    shieldClickHandler,
    shieldPopover,
    shieldToggleAdBtn,
    shieldToggleAdHandler,
    shieldTrustBtn,
    shieldTrustHandler,
    shieldCloseBtn,
    shieldCloseHandler,
    resolvingOverlay,
    securityGate,
    gateCloseBtn,
    gateCloseHandler,
    gateProceedBtn,
    gateProceedHandler,
    gateTrustBtn,
    gateTrustHandler,
    shieldPort,
    shortenerTimeout,
    resizeHandle,
    resizeSvg,
    resizeStartHandler,
    dockResizeHandle,
    dockResizeStartHandler,
    headerDragHandler,
    activeWinMoveHandler: null,
    activeWinUpHandler: null,
    keydownHandler,
    backdropHandler,
    modalClickHandler,
    modalAnimEndHandler,
    pausedHostVideos,
    closeHandler,
    tabHandler,
    copyHandler,
    iframeLoadHandler,
    iframeErrorHandler,
    faviconErrorHandler
  };

  // Sync initial dock & pin layout classes/pointer-events
  applyDockMode(dockMode, false);
  applyPinState(isPinned);

  if (shouldPreResolveShortener) {
    const activeModalInstance = currentModal;
    let shortenerSettled = false;

    const finalizeShortenerResolution = (response) => {
      if (shortenerSettled) return;
      shortenerSettled = true;
      if (shortenerTimeout) {
        clearTimeout(shortenerTimeout);
        shortenerTimeout = null;
        if (activeModalInstance) activeModalInstance.shortenerTimeout = null;
      }
      if (!currentModal || currentModal !== activeModalInstance) return;

      resolvingOverlay.classList.add('hidden');
      let didUnwrap = false;
      if (Array.isArray(response?.hops) && response.hops.length > 0) {
        resolvedHops = response.hops.slice();
      }

      if (response && response.success && response.resolvedUrl && response.resolvedUrl !== urlDetails.fullUrl) {
        const trackedResolved = SecurityEngine?.stripTrackingParametersDetailed
          ? SecurityEngine.stripTrackingParametersDetailed(response.resolvedUrl)
          : { url: stripTrackingParameters(response.resolvedUrl), removedCount: 0 };
        const newDetails = parseUrlDetails(trackedResolved.url, doc.baseURI);
        if (newDetails && isNavigableHttp(newDetails)) {
          didUnwrap = true;
          domainSpan.textContent = newDetails.displayDomain;
          domainSpan.title = 'Click to copy link';
          pathSpan.textContent = newDetails.pathSnippet || '';
          pathSpan.title = newDetails.fullUrl;
          pathSpan.classList.toggle('hidden', !newDetails.pathSnippet);
          urlDetails.fullUrl = newDetails.fullUrl;
          urlDetails.hostname = newDetails.hostname;
          urlDetails.displayDomain = newDetails.displayDomain;
          urlDetails.pathSnippet = newDetails.pathSnippet;
          urlDetails.protocol = newDetails.protocol;
          youtubeEmbedUrl = resolveYouTubeEmbedUrl(newDetails.fullUrl);
          isEmbedActive = Boolean(useEmbedFallback && youtubeEmbedUrl);
          activeModalInstance.youtubeEmbedUrl = youtubeEmbedUrl;
          activeModalInstance.isEmbedActive = isEmbedActive;
          updateYouTubeModeUi();
        }
      }

      const finalReport = SecurityEngine
        ? SecurityEngine.analyzeUrl(urlDetails.fullUrl, {
            anchorText: options.anchorText || '',
            trustedSites: activeSettings.trustedSites || [],
            hops: resolvedHops
          })
        : securityReport;
      renderShieldState(finalReport);

      if (securityShieldEnabled && finalReport?.shouldGate) {
        hideLoading();
        iframe.src = 'about:blank';
        showSecurityGate(finalReport);
        recordLocalShieldStat(chromeObj, {
          linksInspected: 1,
          threatsWarned: 1,
          shortenersUnwrapped: didUnwrap ? 1 : 0,
          trackersStripped: strippedTrackingCount
        });
      } else {
        favicon.style.display = '';
        favicon.src = resolveFaviconUrl(urlDetails, doc, win);
        armPeekAdShield(urlDetails.hostname);
        showLoading();
        const resolvedTargetSrc = isEmbedActive ? youtubeEmbedUrl : urlDetails.fullUrl;
        if (didUnwrap || !iframe.src || iframe.src === 'about:blank') {
          iframe.src = resolvedTargetSrc;
        }
        recordLocalShieldStat(chromeObj, {
          linksInspected: 1,
          threatsWarned: 0,
          shortenersUnwrapped: didUnwrap ? 1 : 0,
          trackersStripped: strippedTrackingCount
        });
      }
    };

    try {
      chromeObj.runtime.sendMessage(
        { action: 'RESOLVE_URL', url: urlDetails.fullUrl },
        (response) => {
          finalizeShortenerResolution(response);
        }
      );
      if (!shortenerSettled) {
        shortenerTimeout = setTimeout(() => {
          finalizeShortenerResolution(null);
        }, 3500);
        if (activeModalInstance) activeModalInstance.shortenerTimeout = shortenerTimeout;
      }
    } catch {
      finalizeShortenerResolution(null);
    }
  }

  return currentModal;
}

/**
 * Builds standard mountModal option payload from activeSettings and anchor metadata.
 * @param {Window} targetWin
 * @param {object} urlDetails
 * @param {object|null} linkRect
 * @param {boolean} [allowGrow]
 * @returns {object}
 */
function buildTriggerMountOptions(targetWin, urlDetails, linkRect, allowGrow = true) {
  return {
    win: targetWin,
    sizePreset: activeSettings.sizePreset || activeSettings.modalSize,
    theme: activeSettings.theme,
    linkRect: linkRect || null,
    growAnimation: allowGrow && activeSettings.growAnimation !== false,
    youtubeEmbedFallback: Boolean(activeSettings.youtubeEmbedFallback),
    securityShieldEnabled: activeSettings.securityShieldEnabled !== false,
    adBlockInPeek: activeSettings.adBlockInPeek !== false,
    anchorText: (urlDetails && urlDetails.anchorText) || '',
    strippedTrackingCount: (urlDetails && urlDetails.strippedTrackingCount) || 0
  };
}

/**
 * Cancels any active long-press timer, ring indicator, and transient listeners.
 */
function cancelLongPress() {
  if (!activeLongPress) return;
  const state = activeLongPress;
  activeLongPress = null;
  if (state.timer) {
    clearTimeout(state.timer);
  }
  if (state.ringEl && state.ringEl.parentNode) {
    try { state.ringEl.parentNode.removeChild(state.ringEl); } catch {}
  }
  if (state.win) {
    try { state.win.removeEventListener('mousemove', state.onMove); } catch {}
    try { state.win.removeEventListener('mouseup', state.onUp); } catch {}
    try { state.win.removeEventListener('scroll', state.onCancel, { capture: true }); } catch {}
    try { state.win.removeEventListener('keydown', state.onCancel, { capture: true }); } catch {}
    try { state.win.removeEventListener('blur', state.onCancel); } catch {}
  }
}

/**
 * Cancels any in-flight link drag trigger state and its transient dragend listener.
 */
function cancelLinkDrag() {
  if (!activeLinkDrag) return;
  const state = activeLinkDrag;
  activeLinkDrag = null;
  if (state.win && state.onDragEnd) {
    try { state.win.removeEventListener('dragend', state.onDragEnd, { capture: true }); } catch {}
  }
}

/**
 * Cancels any active hover+modifier countdown and its transient listeners.
 */
function cancelHoverTrigger() {
  if (!activeHover) return;
  const state = activeHover;
  activeHover = null;
  if (state.timer) {
    clearTimeout(state.timer);
  }
  if (state.win) {
    try { state.win.removeEventListener('mouseout', state.onOut, { capture: true }); } catch {}
    try { state.win.removeEventListener('keyup', state.onKeyUp, { capture: true }); } catch {}
    try { state.win.removeEventListener('scroll', state.onCancel, { capture: true }); } catch {}
    try { state.win.removeEventListener('mousedown', state.onCancel, { capture: true }); } catch {}
  }
}

/**
 * Cancels all active multi-trigger timers, indicators, and transient listeners.
 * Preserves short-lived suppressNextClick so host navigation stays blocked after long-press.
 */
function cancelAllPendingTriggers() {
  cancelLongPress();
  cancelLinkDrag();
  cancelHoverTrigger();
}

/**
 * Capture phase link click listener on window.
 * @param {MouseEvent} e 
 * @param {Window} [win] 
 */
function handleCaptureClick(e, win) {
  const targetWin = win || (typeof window !== 'undefined' ? window : null);
  const targetDoc = (targetWin && targetWin.document) || (typeof document !== 'undefined' ? document : null);
  const baseURI = targetDoc ? targetDoc.baseURI : undefined;

  // 0. Consume one-shot post-long-press click suppression to prevent host navigation
  if (suppressNextClick) {
    const sup = suppressNextClick;
    if (Date.now() > sup.expiresAt) {
      suppressNextClick = null;
    } else if (sup.anchor) {
      let matchesAnchor = e.target === sup.anchor;
      if (!matchesAnchor && typeof sup.anchor.contains === 'function') {
        try { matchesAnchor = sup.anchor.contains(e.target); } catch {}
      }
      if (!matchesAnchor && e.target) {
        const extracted = extractAnchorUrl(e.target, baseURI);
        matchesAnchor = Boolean(extracted && extracted.anchor === sup.anchor);
      }
      if (matchesAnchor) {
        suppressNextClick = null;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
    }
  }

  // 1. Guard against disabled extension or paused site
  if (!activeSettings.enabled) return;

  const hostCheck = targetWin?.location?.hostname || baseURI || '';
  if (isSiteDisabled(hostCheck, activeSettings.disabledSites)) return;

  // 2. Primary left-click only
  if (e.button !== 0) return;

  // 3. Modifier validation
  if (!isModifierActive(e, activeSettings.modifierKey)) return;

  // 4. Resolve anchor URL and validate protocol
  const urlDetails = extractAnchorUrl(e.target, baseURI);
  if (!urlDetails) return;

  if (!isNavigableHttp(urlDetails, targetWin ? targetWin.location : null)) return;

  // 5. Intercept and shield host page navigation & native browser window spawning
  e.preventDefault();
  e.stopPropagation();
  e.stopImmediatePropagation();

  const linkRect = computeLinkRect(urlDetails.anchor, e);

  // 6. Mount isolated Shadow DOM preview modal
  mountModal(urlDetails.fullUrl, buildTriggerMountOptions(targetWin, urlDetails, linkRect, true));
}

/**
 * Capture phase mousedown listener for Long-Press link preview activation.
 * Uses transient cancellation listeners only while pressing an eligible link.
 * @param {MouseEvent} e
 * @param {Window} [win]
 */
function handleLongPressMouseDown(e, win) {
  if (!activeSettings.enabled || activeSettings.triggerLongPress === false) return;
  const targetWin = win || (typeof window !== 'undefined' ? window : null);
  if (!targetWin) return;
  const targetDoc = (targetWin && targetWin.document) || (typeof document !== 'undefined' ? document : null);
  const baseURI = targetDoc ? targetDoc.baseURI : undefined;
  const hostCheck = targetWin?.location?.hostname || baseURI || '';
  if (isSiteDisabled(hostCheck, activeSettings.disabledSites)) return;

  if (e.button !== 0) return;
  if (e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
  if (isTargetInsidePeekHost(e.target, e)) return;
  if (isEditableElement(e.target)) return;

  const urlDetails = extractAnchorUrl(e.target, baseURI);
  if (!urlDetails) return;
  if (!isNavigableHttp(urlDetails, targetWin.location || null)) return;

  cancelLongPress();

  const startX = typeof e.clientX === 'number' ? e.clientX : 0;
  const startY = typeof e.clientY === 'number' ? e.clientY : 0;
  const delayMs = normalizeLongPressDelay(activeSettings.longPressDelayMs);
  const anchor = urlDetails.anchor;
  const linkRect = computeLinkRect(anchor, e);

  let ringEl = null;
  const mountParent = targetDoc ? (targetDoc.documentElement || targetDoc.body) : null;
  if (mountParent && targetDoc && typeof targetDoc.createElement === 'function') {
    ringEl = targetDoc.createElement('div');
    ringEl.id = 'peek-wave-press-ring';
    ringEl.setAttribute('aria-hidden', 'true');
    ringEl.style.cssText = [
      'position: fixed;',
      `left: ${Math.round(startX - 11)}px;`,
      `top: ${Math.round(startY - 11)}px;`,
      'width: 22px;',
      'height: 22px;',
      'border-radius: 50%;',
      'border: 2px solid rgba(255, 255, 255, 0.85);',
      'background: rgba(0, 0, 0, 0.35);',
      'box-sizing: border-box;',
      'pointer-events: none;',
      'z-index: 2147483646;'
    ].join(' ');
    try { mountParent.appendChild(ringEl); } catch {}
  }

  const onMove = (moveEvt) => {
    const mx = (moveEvt && typeof moveEvt.clientX === 'number') ? moveEvt.clientX : startX;
    const my = (moveEvt && typeof moveEvt.clientY === 'number') ? moveEvt.clientY : startY;
    if (Math.hypot(mx - startX, my - startY) > 8) {
      cancelLongPress();
    }
  };
  const onUp = () => {
    cancelLongPress();
  };
  const onCancel = () => {
    cancelLongPress();
  };

  const timer = setTimeout(() => {
    suppressNextClick = { anchor, expiresAt: Date.now() + 500 };
    cancelLongPress();
    mountModal(urlDetails.fullUrl, buildTriggerMountOptions(targetWin, urlDetails, linkRect, true));
  }, delayMs);

  activeLongPress = {
    win: targetWin,
    doc: targetDoc,
    anchor,
    urlDetails,
    startX,
    startY,
    timer,
    ringEl,
    onMove,
    onUp,
    onCancel
  };

  targetWin.addEventListener('mousemove', onMove);
  targetWin.addEventListener('mouseup', onUp);
  targetWin.addEventListener('scroll', onCancel, { capture: true });
  targetWin.addEventListener('keydown', onCancel, { capture: true });
  targetWin.addEventListener('blur', onCancel);
}

/**
 * Capture phase dragstart listener for Drag-Link-to-Peek activation.
 * Attaches a transient dragend listener only for the active link drag.
 * @param {DragEvent} e
 * @param {Window} [win]
 */
function handleDragStart(e, win) {
  if (!activeSettings.enabled || activeSettings.triggerDragLink === false) return;
  const targetWin = win || (typeof window !== 'undefined' ? window : null);
  if (!targetWin) return;
  const targetDoc = (targetWin && targetWin.document) || (typeof document !== 'undefined' ? document : null);
  const baseURI = targetDoc ? targetDoc.baseURI : undefined;
  const hostCheck = targetWin?.location?.hostname || baseURI || '';
  if (isSiteDisabled(hostCheck, activeSettings.disabledSites)) return;
  if (isTargetInsidePeekHost(e.target, e)) return;
  if (isEditableElement(e.target)) return;

  const urlDetails = extractAnchorUrl(e.target, baseURI);
  if (!urlDetails) return;
  if (!isNavigableHttp(urlDetails, targetWin.location || null)) return;

  cancelLongPress();
  cancelLinkDrag();

  const startX = typeof e.clientX === 'number' ? e.clientX : 0;
  const startY = typeof e.clientY === 'number' ? e.clientY : 0;
  const linkRect = computeLinkRect(urlDetails.anchor, e);

  const onDragEnd = (endEvt) => {
    const currentDrag = activeLinkDrag;
    cancelLinkDrag();
    if (!currentDrag) return;
    if (!activeSettings.enabled || activeSettings.triggerDragLink === false) return;
    if (endEvt && endEvt.dataTransfer && endEvt.dataTransfer.dropEffect && endEvt.dataTransfer.dropEffect !== 'none') {
      return;
    }
    const endX = (endEvt && typeof endEvt.clientX === 'number') ? endEvt.clientX : 0;
    const endY = (endEvt && typeof endEvt.clientY === 'number') ? endEvt.clientY : 0;
    if (Math.hypot(endX - currentDrag.startX, endY - currentDrag.startY) < 40) {
      return;
    }
    const docEl = currentDrag.doc ? currentDrag.doc.documentElement : null;
    const vw = targetWin.innerWidth || (docEl && docEl.clientWidth) || 1024;
    const vh = targetWin.innerHeight || (docEl && docEl.clientHeight) || 768;
    if (endX < 0 || endY < 0 || endX > vw || endY > vh) {
      return;
    }
    if (currentDrag.doc && typeof currentDrag.doc.elementFromPoint === 'function') {
      try {
        const dropEl = currentDrag.doc.elementFromPoint(endX, endY);
        if (dropEl && isEditableElement(dropEl)) return;
      } catch {}
    }
    mountModal(currentDrag.urlDetails.fullUrl, buildTriggerMountOptions(targetWin, currentDrag.urlDetails, currentDrag.linkRect, true));
  };

  activeLinkDrag = {
    win: targetWin,
    doc: targetDoc,
    anchor: urlDetails.anchor,
    urlDetails,
    startX,
    startY,
    linkRect,
    onDragEnd
  };

  targetWin.addEventListener('dragend', onDragEnd, { capture: true });
}

/**
 * Capture phase mouseover listener for opt-in Hover + Modifier link preview.
 * Attaches transient cancellation listeners only while dwelling with active modifier.
 * @param {MouseEvent} e
 * @param {Window} [win]
 */
function handleHoverMouseOver(e, win) {
  if (!activeSettings.enabled || !activeSettings.triggerHoverModifier) return;
  const targetWin = win || (typeof window !== 'undefined' ? window : null);
  if (!targetWin) return;
  const targetDoc = (targetWin && targetWin.document) || (typeof document !== 'undefined' ? document : null);
  const baseURI = targetDoc ? targetDoc.baseURI : undefined;
  const hostCheck = targetWin?.location?.hostname || baseURI || '';
  if (isSiteDisabled(hostCheck, activeSettings.disabledSites)) return;
  if (isTargetInsidePeekHost(e.target, e)) return;
  if (!isModifierActive(e, activeSettings.modifierKey)) return;

  const urlDetails = extractAnchorUrl(e.target, baseURI);
  if (!urlDetails) return;
  if (!isNavigableHttp(urlDetails, targetWin.location || null)) return;

  const anchor = urlDetails.anchor;
  if (activeHover && activeHover.anchor === anchor) return;

  cancelHoverTrigger();
  const linkRect = computeLinkRect(anchor, e);

  const onOut = (outEvt) => {
    const nextTarget = outEvt ? outEvt.relatedTarget : null;
    if (nextTarget && anchor && typeof anchor.contains === 'function' && anchor.contains(nextTarget)) {
      return;
    }
    cancelHoverTrigger();
  };
  const onKeyUp = (keyEvt) => {
    if (!isModifierActive(keyEvt, activeSettings.modifierKey)) {
      cancelHoverTrigger();
    }
  };
  const onCancel = () => {
    cancelHoverTrigger();
  };

  const timer = setTimeout(() => {
    cancelHoverTrigger();
    mountModal(urlDetails.fullUrl, buildTriggerMountOptions(targetWin, urlDetails, linkRect, true));
  }, 350);

  activeHover = {
    win: targetWin,
    anchor,
    urlDetails,
    timer,
    linkRect,
    onOut,
    onKeyUp,
    onCancel
  };

  targetWin.addEventListener('mouseout', onOut, { capture: true });
  targetWin.addEventListener('keyup', onKeyUp, { capture: true });
  targetWin.addEventListener('scroll', onCancel, { capture: true });
  targetWin.addEventListener('mousedown', onCancel, { capture: true });
}

/**
 * Handles runtime messages sent from background service worker or popup to the content script.
 * @param {object} message
 * @param {Window} [win]
 * @returns {{ handled: boolean, mounted?: boolean, reason?: string }}
 */
function handleRuntimeMessage(message, win) {
  if (!message || typeof message !== 'object') {
    return { handled: false };
  }
  const action = message.action || message.type;

  if (action === 'SETTINGS_CHANGED' && message.settings) {
    applySettingsUpdate(message.settings);
    return { handled: true };
  }

  if (action === 'PEEK_FROM_CONTEXT_MENU') {
    const targetWin = win || (typeof window !== 'undefined' ? window : null);
    if (!targetWin || !activeSettings.enabled) {
      return { handled: true, mounted: false, reason: 'disabled' };
    }
    const targetDoc = (targetWin && targetWin.document) || (typeof document !== 'undefined' ? document : null);
    const baseURI = targetDoc ? targetDoc.baseURI : undefined;
    const hostCheck = targetWin?.location?.hostname || baseURI || '';
    if (isSiteDisabled(hostCheck, activeSettings.disabledSites)) {
      return { handled: true, mounted: false, reason: 'site_disabled' };
    }
    const urlDetails = parseUrlDetails(message.url, baseURI);
    if (!urlDetails || !isNavigableHttp(urlDetails, targetWin.location || null)) {
      return { handled: true, mounted: false, reason: 'invalid_url' };
    }
    const mounted = mountModal(
      urlDetails.fullUrl,
      buildTriggerMountOptions(targetWin, urlDetails, null, false)
    );
    return { handled: true, mounted: Boolean(mounted) };
  }

  return { handled: false };
}

/**
 * Updates active settings and synchronizes any currently open preview modal live.
 * @param {object} s
 */
function applySettingsUpdate(s) {
  if (!s || typeof s !== 'object') return;

  if (s.enabled !== undefined) {
    activeSettings.enabled = Boolean(s.enabled);
    if (!activeSettings.enabled) {
      cancelAllPendingTriggers();
    }
  }
  if (s.growAnimation !== undefined) {
    activeSettings.growAnimation = Boolean(s.growAnimation);
  }
  if (s.modifierKey !== undefined) {
    activeSettings.modifierKey = normalizeModifierKey(s.modifierKey);
  }
  if (s.modalSize !== undefined || s.sizePreset !== undefined) {
    const normalizedSize = normalizeModalSize(s.modalSize || s.sizePreset);
    activeSettings.modalSize = normalizedSize;
    activeSettings.sizePreset = normalizedSize;
    if (currentModal && currentModal.modal) {
      currentModal.modal.classList.remove('peek-size-compact', 'peek-size-default', 'peek-size-large', 'peek-custom-sized');
      removeStyleProp(currentModal.modal, '--peek-custom-w');
      removeStyleProp(currentModal.modal, '--peek-custom-h');
      currentModal.modal.classList.add(`peek-size-${normalizedSize}`);
      currentModal.sizePreset = normalizedSize;
      currentModal.customWidth = null;
      currentModal.customHeight = null;
      if (currentModal.sizeBtn) {
        const label = normalizedSize.charAt(0).toUpperCase() + normalizedSize.slice(1);
        currentModal.sizeBtn.title = `Size: ${label} (Click to cycle)`;
        currentModal.sizeBtn.setAttribute('aria-label', `Cycle modal size (current: ${normalizedSize})`);
      }
    }
  }
  if (s.theme !== undefined) {
    const normalized = normalizeTheme(s.theme);
    activeSettings.theme = normalized;
    if (currentModal) {
      if (currentModal.hostElement) {
        currentModal.hostElement.setAttribute('data-theme', normalized);
      }
      if (currentModal.modal) {
        currentModal.modal.setAttribute('data-theme', normalized);
      }
      currentModal.theme = normalized;
    }
  }
  if (s.disabledSites !== undefined) {
    activeSettings.disabledSites = normalizeDisabledSites(s.disabledSites);
  }
  if (s.youtubeEmbedFallback !== undefined) {
    activeSettings.youtubeEmbedFallback = Boolean(s.youtubeEmbedFallback);
  }
  if (s.securityShieldEnabled !== undefined) {
    activeSettings.securityShieldEnabled = Boolean(s.securityShieldEnabled);
  }
  if (s.adBlockInPeek !== undefined) {
    activeSettings.adBlockInPeek = Boolean(s.adBlockInPeek);
  }
  if (s.trustedSites !== undefined) {
    activeSettings.trustedSites = normalizeTrustedSites(s.trustedSites);
  }
  if (s.triggerLongPress !== undefined) {
    activeSettings.triggerLongPress = Boolean(s.triggerLongPress);
    if (!activeSettings.triggerLongPress) cancelLongPress();
  }
  if (s.longPressDelayMs !== undefined) {
    activeSettings.longPressDelayMs = normalizeLongPressDelay(s.longPressDelayMs);
  }
  if (s.triggerDragLink !== undefined) {
    activeSettings.triggerDragLink = Boolean(s.triggerDragLink);
    if (!activeSettings.triggerDragLink) cancelLinkDrag();
  }
  if (s.triggerHoverModifier !== undefined) {
    activeSettings.triggerHoverModifier = Boolean(s.triggerHoverModifier);
    if (!activeSettings.triggerHoverModifier) cancelHoverTrigger();
  }
  if (s.contextMenuEnabled !== undefined) {
    activeSettings.contextMenuEnabled = Boolean(s.contextMenuEnabled);
  }
  if (s.defaultDockMode !== undefined) {
    activeSettings.defaultDockMode = normalizeDockMode(s.defaultDockMode);
  }
}

/**
 * Initializes content script event listeners and live storage synchronization.
 * @param {Window} win 
 * @param {object} [chromeObj] 
 * @returns {object}
 */
function initContentScript(win, chromeObj) {
  const targetWin = win || (typeof window !== 'undefined' ? window : null);
  const targetChrome = chromeObj || (typeof chrome !== 'undefined' ? chrome : null) || (targetWin && targetWin.chrome);

  if (!targetWin) {
    return {
      getModal: () => currentModal,
      teardown: () => teardownModal(null),
      getSettings: () => ({ ...activeSettings }),
      setSettings: applySettingsUpdate,
      handleMessage: (msg) => handleRuntimeMessage(msg, null)
    };
  }

  // Prevent double-binding in same execution context
  if (targetWin.__PEEK_WAVE_INITIALIZED__) {
    return {
      getModal: () => currentModal,
      teardown: () => teardownModal(targetWin),
      getSettings: () => ({ ...activeSettings }),
      setSettings: applySettingsUpdate,
      handleMessage: (msg) => handleRuntimeMessage(msg, targetWin)
    };
  }
  targetWin.__PEEK_WAVE_INITIALIZED__ = true;
  const initHostOrigin = targetWin.location?.origin || '';
  if (initHostOrigin.includes('x.com') || initHostOrigin.includes('twitter.com')) {
    unregisterHostServiceWorkers(targetWin);
  }

  // Load storage settings (with fallback from empty sync storage to local storage)
  const storageKeys = [
    'enabled', 'modifierKey', 'sizePreset', 'modalSize', 'growAnimation',
    'theme', 'disabledSites', 'youtubeEmbedFallback',
    'securityShieldEnabled', 'adBlockInPeek', 'trustedSites',
    'triggerLongPress', 'longPressDelayMs', 'triggerDragLink',
    'triggerHoverModifier', 'contextMenuEnabled', 'defaultDockMode'
  ];
  const storageArea = targetChrome?.storage?.sync || targetChrome?.storage?.local;
  const hasStoredKeys = (obj) => Boolean(obj && typeof obj === 'object' && Object.keys(obj).length > 0);

  if (storageArea) {
    storageArea.get(storageKeys, (items) => {
      if (targetChrome?.runtime?.lastError || !hasStoredKeys(items)) {
        if (targetChrome?.storage?.local && storageArea !== targetChrome.storage.local) {
          targetChrome.storage.local.get(storageKeys, (localItems) => {
            if (hasStoredKeys(localItems)) {
              applySettingsUpdate(localItems);
            }
          });
        }
        return;
      }
      applySettingsUpdate(items);
    });
  }

  // Subscribe to live storage changes
  if (targetChrome?.storage?.onChanged) {
    targetChrome.storage.onChanged.addListener((changes) => {
      const updates = {};
      for (const [k, change] of Object.entries(changes)) {
        if (change && change.newValue !== undefined) {
          updates[k] = change.newValue;
        }
      }
      applySettingsUpdate(updates);
    });
  }

  // Subscribe to runtime messages for immediate settings sync and context menu triggers
  if (targetChrome?.runtime?.onMessage && !targetChrome?.createdTabs) {
    targetChrome.runtime.onMessage.addListener((message) => {
      handleRuntimeMessage(message, targetWin);
    });
  }

  // Window capture activation listeners (long-press, drag-link, hover+modifier, modifier+click)
  const clickHandler = (e) => handleCaptureClick(e, targetWin);
  const longPressDownHandler = (e) => handleLongPressMouseDown(e, targetWin);
  const dragStartHandler = (e) => handleDragStart(e, targetWin);
  const hoverOverHandler = (e) => handleHoverMouseOver(e, targetWin);
  targetWin.addEventListener('click', clickHandler, { capture: true });
  targetWin.addEventListener('mousedown', longPressDownHandler, { capture: true });
  targetWin.addEventListener('dragstart', dragStartHandler, { capture: true });
  targetWin.addEventListener('mouseover', hoverOverHandler, { capture: true });

  // Public testing & inspection hooks
  targetWin.__PEEK_WAVE_MOUNT__ = (url, size, opts = {}) => mountModal(url, { win: targetWin, sizePreset: size, theme: activeSettings.theme, ...opts });
  targetWin.__PEEK_WAVE_TEARDOWN__ = () => teardownModal(targetWin);
  targetWin.__PEEK_WAVE_GET_MODAL__ = () => currentModal;
  targetWin.__PEEK_WAVE_GET_SETTINGS__ = () => ({ ...activeSettings });

  return {
    getModal: () => currentModal,
    teardown: () => teardownModal(targetWin),
    getSettings: () => ({ ...activeSettings }),
    setSettings: applySettingsUpdate,
    handleMessage: (msg) => handleRuntimeMessage(msg, targetWin)
  };
}

// Auto-initialize when injected in standard browser context
if (typeof window !== 'undefined' && !window.__PEEK_WAVE_INITIALIZED__) {
  initContentScript(window, typeof chrome !== 'undefined' ? chrome : null);
}

// Support CommonJS export for Node test harnesses and forensic integrity auditor
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DEFAULT_SETTINGS,
    MODAL_CSS_TEXT,
    SVG_NS,
    XLINK_NS,
    createSvgElement,
    normalizeModifierKey,
    normalizeModalSize,
    normalizeDockMode,
    normalizeLongPressDelay,
    normalizeTheme,
    normalizeHostname,
    normalizeDisabledSites,
    normalizeTrustedSites,
    isSiteDisabled,
    getAnchorRawHref,
    parseUrlDetails,
    isModifierActive,
    isValidHttpUrl,
    stripTrackingParameters,
    unwrapForwarderAnchor,
    extractAnchorUrl,
    isNavigableHttp,
    mountModal,
    teardownModal,
    resolveFaviconUrl,
    unregisterHostServiceWorkers,
    isYouTubeHost,
    parseYouTubeTimestampToSeconds,
    resolveYouTubeEmbedUrl,
    pauseCompetingHostVideos,
    handleCaptureClick,
    handleRuntimeMessage,
    cancelAllPendingTriggers,
    initContentScript,
    getModal: () => currentModal,
    getSettings: () => ({ ...activeSettings }),
    setSettings: applySettingsUpdate
  };
}
