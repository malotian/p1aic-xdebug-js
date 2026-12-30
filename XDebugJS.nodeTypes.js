/**
 * ============================================================
 * CUSTOM NODE: XDebugJS  v1
 * ============================================================
 *
 * NODE CONFIGURATION (set these in the Node Designer UI):
 * ─────────────────────────────────────────────────────────
 * Name:        XDebugJS
 * Description: Headless node that exposes window.nodeState in
 *              the browser console. No UI. Tap into nodeState
 *              to debug, view and update via JS console.
 *              Journey pauses until nodeState.submit() or
 *              nodeState.dismiss() is called, or autoSubmitSeconds elapses.
 * Category:    Developer Tools
 * Tags:        debug, developer, console, nodestate
 *
 * PROPERTIES (define in Node Designer):
 * ─────────────────────────────────────────────────────────
 *   Name              : enabled
 *   Label             : Enable
 *   Type              : Boolean
 *   Required          : No
 *   Default           : true
 *   Description       : When false, passes through immediately. No-op.
 *
 *   Name              : autoSubmitSeconds
 *   Label             : Auto Submit (seconds)
 *   Type              : Number
 *   Required          : No
 *   Default           : 0
 *   Description       : Seconds to wait before auto-submitting.
 *                       0 = wait forever for manual nodeState.submit().
 *
 * OUTCOMES: true
 * SETTINGS: Error Outcome enabled
 *
 * HOW IT WORKS
 * ─────────────────────────────────────────────────────────
 * 1. First pass  — serialises nodeState into hidden divs,
 *                  injects client script, pauses journey.
 * 2. Console use — developer calls nodeState.putShared(),
 *                  remove(), submit() etc from browser DevTools.
 * 3. Second pass — reads mutation callbacks, applies each
 *                  via putShared / putTransient / remove,
 *                  then exits via "true" outcome.
 *
 * CONSOLE API (window.nodeState)
 * ─────────────────────────────────────────────────────────
 *   nodeState.get(key)                → value or null
 *   nodeState.getObject(key)          → deep merged value
 *   nodeState.isDefined(key)          → boolean
 *   nodeState.keys()                  → array of all keys
 *   nodeState.putShared(key, value)   → this (chainable)
 *   nodeState.putTransient(key, val)  → this (chainable)
 *   nodeState.mergeShared({...})      → this (chainable)
 *   nodeState.mergeTransient({...})   → this (chainable)
 *   nodeState.remove(key)             → this (chainable)
 *   nodeState.dump()                  → console.table of state
 *   nodeState.staged()                → log pending mutations
 *   nodeState.submit()                → apply + advance journey
 *   nodeState.dismiss()               → discard + advance journey
 * ============================================================
 */

// ── Cookie-based allow-list check ────────────────────────────────────────────
// Cookie: XDebugJS-allow=all | none | NodeA,NodeB,...
// nodeName property identifies this node instance.
var _XDebugJSAllowed = (function() {
    if (properties.enabled === false) return false;
    var _XDebugJSCookieVal = null;
    try {
        if (typeof requestCookies !== 'undefined' && requestCookies) {
            _XDebugJSCookieVal = requestCookies.get('XDebugJS-allow');
        }
    } catch(e) {}
    if (!_XDebugJSCookieVal) return true;           // no cookie → always active
    var _XDebugJSAllow = String(_XDebugJSCookieVal).trim();
    if (_XDebugJSAllow === 'none') return false;
    if (_XDebugJSAllow === 'all')  return true;
    var _XDebugJSMyName = String(properties.nodeName || '').trim();
    var _XDebugJSList = _XDebugJSAllow.split(',');
    for (var _XDebugJSI = 0; _XDebugJSI < _XDebugJSList.length; _XDebugJSI++) {
        var _XDebugJSEntry = _XDebugJSList[_XDebugJSI].trim();
        if (!_XDebugJSEntry) continue;
        if (_XDebugJSEntry === _XDebugJSMyName) return true;
        if (_XDebugJSEntry.charAt(0) === '*' || _XDebugJSEntry.charAt(_XDebugJSEntry.length - 1) === '*') {
            var _XDebugJSPattern = _XDebugJSEntry.replace(/\*/g, '');
            if (_XDebugJSMyName.indexOf(_XDebugJSPattern) !== -1) return true;
        }
    }
    return false;
})();

if (!_XDebugJSAllowed) {
    action.goTo("true");
} else if (!callbacks.isEmpty()) {

    // ── Second pass: apply mutations ──────────────────────────
    var debugLogs = [];
    try {
        var toJava = function(val) {
            if (val === null || typeof val !== 'object') return val;
            if (typeof Java !== 'undefined' && typeof Java.asJSONCompatible === 'function') return Java.asJSONCompatible(val);
            return val;
        };

        var mutationsStr = null;
        var hiddenCallbacks = callbacks.getHiddenValueCallbacks();
        if (hiddenCallbacks) mutationsStr = hiddenCallbacks.get("nodeStateMutations");

        if (mutationsStr && mutationsStr.trim() !== '') {
            var mutations = JSON.parse(mutationsStr);
            debugLogs.push("Applying " + mutations.length + " mutation(s)");

            for (var j = 0; j < mutations.length; j++) {
                var mut = mutations[j];
                debugLogs.push(mut.action + " → " + mut.key);

                if (mut.action === 'putShared') {
                    if (mut.key.indexOf('.') !== -1) {
                        var parts = mut.key.split('.');
                        var rootKey = parts[0];
                        var currentObj = {};
                        try {
                            var ex = nodeState.get(rootKey);
                            if (ex) currentObj = typeof ex === 'string' ? JSON.parse(ex) : JSON.parse(JSON.stringify(ex));
                        } catch(e) {}
                        var temp = currentObj;
                        for (var p = 1; p < parts.length - 1; p++) {
                            if (!temp[parts[p]] || typeof temp[parts[p]] !== 'object') temp[parts[p]] = {};
                            temp = temp[parts[p]];
                        }
                        temp[parts[parts.length - 1]] = mut.value;
                        nodeState.putShared(rootKey, toJava(currentObj));
                    } else {
                        nodeState.putShared(mut.key, toJava(mut.value));
                    }
                } else if (mut.action === 'putTransient') {
                    if (mut.key.indexOf('.') !== -1) {
                        var parts = mut.key.split('.');
                        var rootKey = parts[0];
                        var currentObj = {};
                        try {
                            var ex = nodeState.get(rootKey);
                            if (ex) currentObj = typeof ex === 'string' ? JSON.parse(ex) : JSON.parse(JSON.stringify(ex));
                        } catch(e) {}
                        var temp = currentObj;
                        for (var p = 1; p < parts.length - 1; p++) {
                            if (!temp[parts[p]] || typeof temp[parts[p]] !== 'object') temp[parts[p]] = {};
                            temp = temp[parts[p]];
                        }
                        temp[parts[parts.length - 1]] = mut.value;
                        nodeState.putTransient(rootKey, toJava(currentObj));
                    } else {
                        nodeState.putTransient(mut.key, toJava(mut.value));
                    }
                } else if (mut.action === 'mergeShared') {
                    nodeState.putShared(mut.key, toJava(mut.value));
                } else if (mut.action === 'mergeTransient') {
                    nodeState.putTransient(mut.key, toJava(mut.value));
                } else if (mut.action === 'remove') {
                    if (mut.key.indexOf('.') !== -1) {
                        var parts = mut.key.split('.');
                        var rootKey = parts[0];
                        try {
                            var ex = nodeState.get(rootKey);
                            if (ex) {
                                var currentObj = typeof ex === 'string' ? JSON.parse(ex) : JSON.parse(JSON.stringify(ex));
                                var temp = currentObj;
                                for (var p = 1; p < parts.length - 1; p++) {
                                    if (temp[parts[p]]) temp = temp[parts[p]]; else { temp = null; break; }
                                }
                                if (temp) { delete temp[parts[parts.length - 1]]; nodeState.putShared(rootKey, toJava(currentObj)); }
                            }
                        } catch(e) {}
                    } else {
                        nodeState.remove(mut.key);
                    }
                }
            }
        } else {
            debugLogs.push("No mutations — passing through clean");
        }
    } catch(err) {
        debugLogs.push("Error: " + err);
        try { java.lang.System.out.println("XDebugJS Error: " + err); } catch(e) {}
    }
    try { java.lang.System.out.println("XDebugJS: " + JSON.stringify(debugLogs)); } catch(e) {}
    action.goTo("true");

} else {

    // ── First pass: serialise state + inject script ───────────

    // Shared state
    var sharedObj = {};
    try {
        var keys = nodeState.keys();
        var iterator = keys.iterator();
        while (iterator.hasNext()) {
            var key = iterator.next();
            var value = nodeState.get(key);
            if (value !== null && typeof value === 'object') {
                try { sharedObj[String(key)] = JSON.parse(JSON.stringify(value)); }
                catch(e) { sharedObj[String(key)] = String(value); }
            } else {
                sharedObj[String(key)] = value;
            }
        }
    } catch(err) { sharedObj = { "_error": String(err) }; }

    var autoSecs = (properties.autoSubmitSeconds && Number(properties.autoSubmitSeconds) > 0)
        ? Number(properties.autoSubmitSeconds) : 0;

    var LBL = 'display:inline-block;width:40px;flex-shrink:0;font-size:10px;font-weight:700;color:#888;text-transform:uppercase;letter-spacing:.06em;font-family:inherit;';
    var line = function(label, method, comment) {
        return '<div style="display:flex;align-items:baseline;line-height:1.9;">' +
            '<span style="' + LBL + '">' + label + '</span>' +
            '<span style="font-family:\'Courier New\',monospace;font-size:13px;white-space:nowrap;">' +
                '<span style="color:#0550ae;">nodeState</span>' +
                '<span style="color:#333;">.</span>' +
                '<span style="color:#6f42c1;">' + method + '</span>' +
            '</span>' +
            (comment ? '<span style="color:#57606a;font-size:12px;margin-left:8px;white-space:nowrap;">// ' + comment + '</span>' : '') +
        '</div>';
    };
    var sep = '<div style="border-top:1px solid #d0d7de;margin:4px 0;"></div>';

    var htmlContent =
        '<div id="nsc-shared"   style="display:none;">' + JSON.stringify(sharedObj) + '</div>' +
        '<div id="nsc-autosecs" style="display:none;">' + autoSecs + '</div>' +
        '<div id="nsc-wrapper" style="font-family:inherit;">' +

            /* ── DevTools hint ── */
            '<p style="font-size:13px;color:#333;margin:0 0 8px 0;text-align:left;">' +
                'Open DevTools &rarr; <strong>Console</strong> tab' +
                '<span style="display:block;font-size:11px;color:#666;margin-top:3px;">' +
                    'Windows / Linux: <kbd style="background:#444;color:#fff;border-radius:3px;padding:1px 5px;font-size:10px;font-family:monospace;border:none;">F12</kbd>' +
                    ' &nbsp;Mac: <kbd style="background:#444;color:#fff;border-radius:3px;padding:1px 5px;font-size:10px;font-family:monospace;border:none;">Cmd+Opt+I</kbd>' +
                    ' &nbsp;All: <kbd style="background:#444;color:#fff;border-radius:3px;padding:1px 5px;font-size:10px;font-family:monospace;border:none;">Ctrl+Shift+I</kbd>' +
                '</span>' +
            '</p>' +

            /* ── Command list ── */
            '<div style="background:#f6f8fa;border:1px solid #d0d7de;border-radius:6px;padding:8px 12px;text-align:left;">' +
                line('READ', 'dump()', 'console.table all state') +
                line('', 'get(\'key\')', 'value or null') +
                line('', 'keys()', 'all keys') +
                line('', 'isDefined(\'key\')', 'boolean') +
                sep +
                line('WRITE', 'putShared(\'key\', value)', '') +
                line('', 'putTransient(\'key\', value)', '') +
                line('', 'mergeShared({key: value})', '') +
                line('', 'remove(\'key\')', '') +
                sep +
                line('STAGE', 'staged()', 'preview pending') +
                line('', 'clear()', 'reset staged') +
                sep +
                line('GO', 'submit()', 'apply &amp; continue') +
                line('', 'dismiss()', 'discard &amp; continue') +
            '</div>' +

        '</div>';

    callbacksBuilder.textOutputCallback(0, htmlContent);
    callbacksBuilder.hiddenValueCallback("nodeStateMutations", "");

    var clientScript = `(function() {

    /* ── Read server data ── */
    var wrapper  = document.getElementById('nsc-wrapper');
    var shared   = JSON.parse(document.getElementById('nsc-shared').textContent   || '{}');
    var autoSecs = parseInt(document.getElementById('nsc-autosecs').textContent   || '0', 10);

    /* ── Working state (local copy mutations are applied to) ── */
    var state    = JSON.parse(JSON.stringify(shared));
    var pending  = [];
    var mutInput = null;
    var submitted = false;

    /* ── Resolve the hidden input on demand ── */
    function resolveMutInput() {
        if (mutInput) return;
        var inputs = document.querySelectorAll('input[type="hidden"]');
        for (var i = 0; i < inputs.length; i++) {
            var inp = inputs[i];
            if (inp.id === 'nodeStateMutations' || inp.name === 'nodeStateMutations') {
                mutInput = inp; return;
            }
        }
    }

    /* ── Sync pending mutations to hidden input ── */
    function syncInput() {
        if (!mutInput) resolveMutInput();
        if (!mutInput) return;
        mutInput.value = pending.length > 0 ? JSON.stringify(pending) : '';
    }

    /* ── Advance journey ── */
    function advance() {
        if (submitted) return;
        submitted = true;
        syncInput();
        try { delete window.nodeState; } catch(e) {}
        setTimeout(function() {
            var btn = document.getElementById('loginButton_0') ||
                      document.querySelector('button[type=submit]') ||
                      document.querySelector('input[type=submit]');
            if (btn) { btn.click(); return; }
            var form = wrapper ? wrapper.closest('form') : document.querySelector('form');
            if (form) {
                try {
                    var ev = new Event('submit', { cancelable: true, bubbles: true });
                    form.dispatchEvent(ev);
                    if (!ev.defaultPrevented) form.submit();
                } catch(e) { if (form) form.submit(); }
            }
        }, 80);
    }

    /* ── Deep merge helper ── */
    function deepMerge(target, source) {
        var result = JSON.parse(JSON.stringify(target));
        for (var k in source) {
            if (source[k] !== null && typeof source[k] === 'object' &&
                result[k] !== null && typeof result[k] === 'object') {
                result[k] = deepMerge(result[k], source[k]);
            } else {
                result[k] = source[k];
            }
        }
        return result;
    }

    /* ── Apply mutation locally ── */
    function applyLocal(action, key, value) {
        if (action === 'putShared' || action === 'putTransient' || action === 'mergeShared' || action === 'mergeTransient') {
            if (key.indexOf('.') !== -1) {
                var parts = key.split('.');
                var temp = state;
                for (var i = 0; i < parts.length - 1; i++) {
                    if (!temp[parts[i]] || typeof temp[parts[i]] !== 'object') temp[parts[i]] = {};
                    temp = temp[parts[i]];
                }
                if ((action === 'mergeShared' || action === 'mergeTransient') &&
                    typeof temp[parts[parts.length-1]] === 'object' && temp[parts[parts.length-1]] !== null &&
                    typeof value === 'object' && value !== null) {
                    temp[parts[parts.length-1]] = deepMerge(temp[parts[parts.length-1]], value);
                } else {
                    temp[parts[parts.length-1]] = value;
                }
            } else {
                if ((action === 'mergeShared' || action === 'mergeTransient') &&
                    typeof state[key] === 'object' && state[key] !== null &&
                    typeof value === 'object' && value !== null) {
                    state[key] = deepMerge(state[key], value);
                } else {
                    state[key] = value;
                }
            }
        } else if (action === 'remove') {
            if (key.indexOf('.') !== -1) {
                var parts = key.split('.');
                var temp = state;
                for (var i = 0; i < parts.length - 1; i++) {
                    if (temp && temp[parts[i]]) temp = temp[parts[i]]; else { temp = null; break; }
                }
                if (temp) delete temp[parts[parts.length-1]];
            } else {
                delete state[key];
            }
        }
    }

    /* ── Stage a mutation ── */
    function stage(action, key, value) {
        /* Replace existing mutation for same key+action */
        for (var i = 0; i < pending.length; i++) {
            if (pending[i].key === key && pending[i].action === action) {
                pending.splice(i, 1); break;
            }
        }
        pending.push({ action: action, key: key, value: value });
        applyLocal(action, key, value);
        syncInput();
    }

    /* ════════════════════════════════════════════════════════
       window.nodeState — mirrors NodeState Java API exactly
    ════════════════════════════════════════════════════════ */
    window.nodeState = {

        /* ── Reads ── */

        get: function(key) {
            if (key === undefined) { console.warn('[nodeState] get(key) requires a key'); return null; }
            if (key.indexOf('.') !== -1) {
                var parts = key.split('.');
                var temp = state;
                for (var i = 0; i < parts.length; i++) {
                    if (temp === null || temp === undefined || typeof temp !== 'object') return null;
                    temp = temp[parts[i]];
                }
                return temp !== undefined ? temp : null;
            }
            return state.hasOwnProperty(key) ? state[key] : null;
        },

        getObject: function(key) {
            /* In the real API this deep-merges transient+secure+shared.
               Here we only have shared, so same as get() but
               always returns an object or null. */
            var val = this.get(key);
            if (val === null || typeof val !== 'object') return val;
            return JSON.parse(JSON.stringify(val));
        },

        isDefined: function(key) {
            if (key === undefined) { console.warn('[nodeState] isDefined(key) requires a key'); return false; }
            return this.get(key) !== null;
        },

        keys: function() {
            return Object.keys(state);
        },

        /* ── Writes (all chainable, return this) ── */

        putShared: function(key, value) {
            if (!key) { console.warn('[nodeState] putShared(key, value) — key is required'); return this; }
            stage('putShared', key, value);
            console.log('[nodeState] putShared → ' + key, value);
            return this;
        },

        putTransient: function(key, value) {
            if (!key) { console.warn('[nodeState] putTransient(key, value) — key is required'); return this; }
            stage('putTransient', key, value);
            console.log('[nodeState] putTransient → ' + key, value);
            return this;
        },

        mergeShared: function(obj) {
            if (!obj || typeof obj !== 'object') { console.warn('[nodeState] mergeShared(obj) — obj must be an object'); return this; }
            var keys = Object.keys(obj);
            for (var i = 0; i < keys.length; i++) {
                stage('mergeShared', keys[i], obj[keys[i]]);
            }
            console.log('[nodeState] mergeShared', obj);
            return this;
        },

        mergeTransient: function(obj) {
            if (!obj || typeof obj !== 'object') { console.warn('[nodeState] mergeTransient(obj) — obj must be an object'); return this; }
            var keys = Object.keys(obj);
            for (var i = 0; i < keys.length; i++) {
                stage('mergeTransient', keys[i], obj[keys[i]]);
            }
            console.log('[nodeState] mergeTransient', obj);
            return this;
        },

        remove: function(key) {
            if (!key) { console.warn('[nodeState] remove(key) — key is required'); return this; }
            stage('remove', key, null);
            console.log('[nodeState] remove → ' + key);
            return this;
        },

        /* ── Console helpers ── */

        dump: function() {
            console.group('[nodeState] Current state (' + Object.keys(state).length + ' keys)');
            var rows = {};
            var keys = Object.keys(state);
            for (var i = 0; i < keys.length; i++) {
                var v = state[keys[i]];
                rows[keys[i]] = {
                    value: typeof v === 'object' ? JSON.stringify(v) : v,
                    type: v === null ? 'null' : typeof v
                };
            }
            console.table(rows);
            console.groupEnd();
            return this;
        },

        staged: function() {
            if (pending.length === 0) {
                console.log('[nodeState] No staged mutations');
            } else {
                console.group('[nodeState] Staged mutations (' + pending.length + ')');
                console.table(pending.map(function(m) {
                    return {
                        action: m.action,
                        key: m.key,
                        value: typeof m.value === 'object' ? JSON.stringify(m.value) : m.value
                    };
                }));
                console.groupEnd();
            }
            return this;
        },

        clear: function() {
            pending = [];
            state = JSON.parse(JSON.stringify(shared));
            syncInput();
            console.log('[nodeState] All staged mutations cleared — state reset to original');
            return this;
        },

        submit: function() {
            console.log('[nodeState] Submitting ' + pending.length + ' mutation(s) and advancing journey...');
            advance();
        },

        dismiss: function() {
            pending = [];
            syncInput();
            console.log('[nodeState] Dismissed — advancing journey with no changes');
            advance();
        }
    };

    /* ── Print console greeting ── */
    console.log('[XDebugJS] window.nodeState is ready. ' + Object.keys(state).length + ' key(s) loaded.');
    console.log('[XDebugJS] READS  : get(key), getObject(key), isDefined(key), keys()');
    console.log('[XDebugJS] WRITES : putShared(k,v), putTransient(k,v), mergeShared({}), mergeTransient({}), remove(k)');
    console.log('[XDebugJS] HELPERS: dump(), staged(), clear(), submit(), dismiss()');
    console.log('[XDebugJS] Call nodeState.dump() to inspect current state.');

    resolveMutInput();

    /* ── Intercept Next button to sync + cleanup before natural submit ── */
    var btn = document.getElementById('loginButton_0') ||
              document.querySelector('button[type=submit]') ||
              document.querySelector('input[type=submit]');
    if (btn) {
        btn.addEventListener('click', function() {
            if (!submitted) { syncInput(); try { delete window.nodeState; } catch(e) {} }
        }, true); /* capture phase — runs before Vue handlers */
    }

    /* ── Auto-submit countdown ── */
    if (autoSecs > 0) {
        var remaining = autoSecs;
        console.log('%c[nodeState] Auto-submit in ' + remaining + 's. Call nodeState.submit() to go now, nodeState.dismiss() to discard.',
            'color:#CE9178; background:#1F1F1F; font-family:monospace; font-size:11px;'
        );
        var countdown = setInterval(function() {
            remaining--;
            if (remaining <= 0) {
                clearInterval(countdown);
                console.log('%c[nodeState] Auto-submitting now...',
                    'color:#CE9178; background:#1F1F1F; font-family:monospace; font-size:11px;'
                );
                advance();
            } else if (remaining <= 5) {
                console.log('%c[nodeState] Auto-submit in ' + remaining + 's...',
                    'color:#CE9178; background:#1F1F1F; font-family:monospace; font-size:11px;'
                );
            }
        }, 1000);
        /* Expose cancel so dev can stop the countdown */
        window.nodeState._cancelAutoSubmit = function() {
            clearInterval(countdown);
            remaining = 0;
            console.log('[nodeState] Auto-submit cancelled');
        };
    }

})();`;

    callbacksBuilder.scriptTextOutputCallback(clientScript);
}
