/**
 * chrome_mock.js - Complete Manifest V3 chrome.* API simulation for Peek Wave E2E testing
 * Pure Node.js implementation without external dependencies.
 */

class StorageArea {
  constructor(name, globalEmitter) {
    this.name = name;
    this._data = new Map();
    this._emitter = globalEmitter;
    this.simulateQuotaError = false;
  }

  get(keys, callback) {
    return new Promise((resolve, reject) => {
      const result = {};
      if (keys === null || keys === undefined) {
        for (const [k, v] of this._data.entries()) {
          result[k] = JSON.parse(JSON.stringify(v));
        }
      } else if (typeof keys === 'string') {
        if (this._data.has(keys)) {
          result[keys] = JSON.parse(JSON.stringify(this._data.get(keys)));
        }
      } else if (Array.isArray(keys)) {
        for (const k of keys) {
          if (this._data.has(k)) {
            result[k] = JSON.parse(JSON.stringify(this._data.get(k)));
          }
        }
      } else if (typeof keys === 'object') {
        for (const [k, defaultVal] of Object.entries(keys)) {
          result[k] = this._data.has(k)
            ? JSON.parse(JSON.stringify(this._data.get(k)))
            : defaultVal;
        }
      }
      if (typeof callback === 'function') callback(result);
      resolve(result);
    });
  }

  set(items, callback) {
    return new Promise((resolve, reject) => {
      if (this.simulateQuotaError) {
        const err = new Error('QUOTA_BYTES_PER_ITEM quota exceeded');
        if (typeof callback === 'function') callback();
        return reject(err);
      }
      const clone = (val) => val !== undefined ? JSON.parse(JSON.stringify(val)) : undefined;
      const changes = {};
      for (const [k, v] of Object.entries(items)) {
        const oldRaw = this._data.get(k);
        const oldValue = clone(oldRaw);
        const newValue = clone(v);
        if (newValue !== undefined) {
          this._data.set(k, newValue);
        } else {
          this._data.delete(k);
        }
        changes[k] = { oldValue, newValue };
      }
      this._emitter._notifyChanges(changes, this.name);
      if (typeof callback === 'function') callback();
      resolve();
    });
  }

  remove(keys, callback) {
    return new Promise((resolve) => {
      const keysArray = Array.isArray(keys) ? keys : [keys];
      const changes = {};
      for (const k of keysArray) {
        if (this._data.has(k)) {
          const oldValue = JSON.parse(JSON.stringify(this._data.get(k)));
          this._data.delete(k);
          changes[k] = { oldValue, newValue: undefined };
        }
      }
      this._emitter._notifyChanges(changes, this.name);
      if (typeof callback === 'function') callback();
      resolve();
    });
  }

  clear(callback) {
    return new Promise((resolve) => {
      const changes = {};
      for (const [k, v] of this._data.entries()) {
        changes[k] = { oldValue: v, newValue: undefined };
      }
      this._data.clear();
      this._emitter._notifyChanges(changes, this.name);
      if (typeof callback === 'function') callback();
      resolve();
    });
  }
}

class StorageChangeEmitter {
  constructor() {
    this._listeners = new Set();
  }

  addListener(listener) {
    if (typeof listener === 'function') {
      this._listeners.add(listener);
    }
  }

  removeListener(listener) {
    this._listeners.delete(listener);
  }

  _notifyChanges(changes, areaName) {
    if (Object.keys(changes).length === 0) return;
    for (const listener of this._listeners) {
      try {
        listener(changes, areaName);
      } catch (err) {
        console.error('Error in chrome.storage.onChanged listener:', err);
      }
    }
  }
}

class RuntimeEmitter {
  constructor() {
    this._listeners = new Set();
  }

  addListener(listener) {
    if (typeof listener === 'function') {
      this._listeners.add(listener);
    }
  }

  removeListener(listener) {
    this._listeners.delete(listener);
  }

  _dispatch(message, sender, sendResponse) {
    let responded = false;
    const responseCallback = (res) => {
      responded = true;
      sendResponse(res);
    };

    for (const listener of this._listeners) {
      try {
        const asyncHandled = listener(message, sender, responseCallback);
        if (asyncHandled === true) {
          return true;
        }
      } catch (err) {
        console.error('Error in chrome.runtime.onMessage listener:', err);
      }
    }
    return responded;
  }
}

class SimpleEventEmitter {
  constructor() {
    this._listeners = new Set();
  }

  addListener(fn) {
    if (typeof fn === 'function') {
      this._listeners.add(fn);
    }
  }

  removeListener(fn) {
    this._listeners.delete(fn);
  }

  async _emitAsync(...args) {
    for (const fn of this._listeners) {
      await fn(...args);
    }
  }

  _emit(...args) {
    for (const fn of this._listeners) {
      try { fn(...args); } catch {}
    }
  }
}

class ChromeMock {
  constructor(initialSettings = {}) {
    this._storageEmitter = new StorageChangeEmitter();
    this.storage = {
      sync: new StorageArea('sync', this._storageEmitter),
      local: new StorageArea('local', this._storageEmitter),
      onChanged: this._storageEmitter
    };

    // Initialize default settings in sync storage
    const defaultSettings = {
      enabled: true,
      modifierKey: 'shift',
      sizePreset: 'default',
      ...initialSettings
    };
    for (const [k, v] of Object.entries(defaultSettings)) {
      this.storage.sync._data.set(k, v);
    }

    this.createdTabs = [];
    this.sentTabMessages = [];
    this.tabs = {
      create: (createProperties, callback) => {
        return new Promise((resolve) => {
          const tab = {
            id: Math.floor(Math.random() * 10000) + 1,
            url: createProperties.url,
            active: createProperties.active ?? true,
            windowId: 1
          };
          this.createdTabs.push(tab);
          if (typeof callback === 'function') callback(tab);
          resolve(tab);
        });
      },
      sendMessage: (tabId, message, callback) => {
        this.sentTabMessages.push({
          tabId,
          message: JSON.parse(JSON.stringify(message))
        });
        const response = { received: true };
        if (typeof callback === 'function') callback(response);
        return Promise.resolve(response);
      },
      onRemoved: new SimpleEventEmitter(),
      onUpdated: new SimpleEventEmitter()
    };

    this.contextMenus = {
      _items: [],
      create: (props, callback) => {
        this.contextMenus._items.push(JSON.parse(JSON.stringify(props)));
        if (typeof callback === 'function') callback();
      },
      removeAll: (callback) => {
        this.contextMenus._items = [];
        if (typeof callback === 'function') callback();
        return Promise.resolve();
      },
      onClicked: new SimpleEventEmitter()
    };

    const connectEmitter = new SimpleEventEmitter();
    const installedEmitter = new SimpleEventEmitter();
    const startupEmitter = new SimpleEventEmitter();

    this.runtime = {
      lastError: null,
      onInstalled: installedEmitter,
      onStartup: startupEmitter,
      onMessage: new RuntimeEmitter(),
      onConnect: connectEmitter,
      connect: (connectInfo = {}) => {
        let disconnected = false;
        const clientOnMsg = new SimpleEventEmitter();
        const clientOnDisc = new SimpleEventEmitter();
        const serverOnMsg = new SimpleEventEmitter();
        const serverOnDisc = new SimpleEventEmitter();

        const serverPort = {
          name: connectInfo.name || '',
          sender: { id: 'peek-wave-test-ext', tab: { id: connectInfo._tabId ?? 1 } },
          onMessage: serverOnMsg,
          onDisconnect: serverOnDisc,
          postMessage: (msg) => {
            if (!disconnected) clientOnMsg._emit(msg);
          },
          disconnect: () => {
            if (disconnected) return;
            disconnected = true;
            clientOnDisc._emit(clientPort);
          }
        };

        const clientPort = {
          name: connectInfo.name || '',
          onMessage: clientOnMsg,
          onDisconnect: clientOnDisc,
          postMessage: (msg) => {
            if (!disconnected) serverOnMsg._emit(msg);
          },
          disconnect: () => {
            if (disconnected) return;
            disconnected = true;
            serverOnDisc._emit(serverPort);
          }
        };

        connectEmitter._emit(serverPort);
        return clientPort;
      },
      sendMessage: (message, responseCallback) => {
        return new Promise((resolve) => {
          const sender = { id: 'peek-wave-test-ext', tab: { id: 1 } };
          let asyncFlag = false;
          let settled = false;

          const finish = (response) => {
            if (settled) return;
            settled = true;
            if (typeof responseCallback === 'function') responseCallback(response);
            resolve(response);
          };

          // Route to registered listeners (simulating background worker)
          asyncFlag = this.runtime.onMessage._dispatch(message, sender, finish);
          if (!asyncFlag && !settled) {
            finish({ received: true });
          }
        });
      },
      getURL: (path) => `chrome-extension://peek-wave-test-id/${path.replace(/^\//, '')}`
    };

    this.declarativeNetRequest = {
      _staticRules: [],
      _sessionRules: [],
      setStaticRules: (rules) => {
        this.declarativeNetRequest._staticRules = rules;
      },
      updateEnabledRulesets: () => Promise.resolve(),
      updateSessionRules: (options = {}) => {
        const removeIds = new Set(Array.isArray(options.removeRuleIds) ? options.removeRuleIds : []);
        const addRules = Array.isArray(options.addRules) ? options.addRules : [];
        const remaining = this.declarativeNetRequest._sessionRules.filter((r) => !removeIds.has(r.id));
        const addIds = new Set(addRules.map((r) => r.id));
        const deduped = remaining.filter((r) => !addIds.has(r.id));
        this.declarativeNetRequest._sessionRules = deduped.concat(
          addRules.map((r) => JSON.parse(JSON.stringify(r)))
        );
        return Promise.resolve();
      },
      getSessionRules: () => {
        return Promise.resolve(this.declarativeNetRequest._sessionRules.map((r) => JSON.parse(JSON.stringify(r))));
      },
      testMatch: (url, resourceType) => {
        // Evaluates whether sub_frame rule strips headers
        const matchedRules = [];
        for (const rule of this.declarativeNetRequest._staticRules) {
          if (rule.condition && rule.condition.resourceTypes) {
            if (rule.condition.resourceTypes.includes(resourceType)) {
              matchedRules.push(rule);
            }
          }
        }
        return matchedRules;
      }
    };

    this.browsingData = {
      _removed: [],
      remove: (options, dataToRemove, callback) => {
        this.browsingData._removed.push({ options, dataToRemove });
        if (typeof callback === 'function') callback();
        return Promise.resolve();
      }
    };
  }
}

function createChromeMock(initialSettings = {}) {
  return new ChromeMock(initialSettings);
}

module.exports = {
  ChromeMock,
  createChromeMock
};
