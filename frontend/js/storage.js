"use strict";

// Stores only non-sensitive session state & JWT bearer token (never passwords).
window.HBStorage = (() => {
    const sessionKey = "hallbook.session.api.v1";

    function supportedStore(name) {
        try {
            const store = window[name];
            const probe = "hallbook.probe." + Math.random();
            store.setItem(probe, "1");
            store.removeItem(probe);
            return store;
        } catch {
            return null;
        }
    }

    const session = supportedStore("sessionStorage");
    let memorySession = null;

    function getSession() {
        const raw = session ? session.getItem(sessionKey) : memorySession;
        if (!raw) return null;
        try {
            return JSON.parse(raw);
        } catch {
            return null;
        }
    }

    function setSession(value) {
        if (value === null) {
            if (session) session.removeItem(sessionKey);
            memorySession = null;
            return;
        }
        const raw = JSON.stringify(value);
        if (session) session.setItem(sessionKey, raw);
        else memorySession = raw;
    }

    function getToken() {
        return getSession()?.token || null;
    }

    return Object.freeze({
        getSession,
        setSession,
        getToken,
        persistent: Boolean(session)
    });
})();
