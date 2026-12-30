# XDebugJS Custom Node for PingOne AIC

Ever wished you could **inspect and mutate PingOne AIC `nodeState` straight from your browser DevTools console** without any overlay UI? XDebugJS makes that possible.

A headless, zero-UI custom node for PingOne Advanced Identity Cloud (AIC) that pauses a journey, exposes `window.nodeState` in the browser JavaScript console, and applies staged `putShared`, `putTransient`, `mergeShared`, `mergeTransient`, and `remove` mutations on resume.

## Overview

Drop XDebugJS into any journey, open your browser DevTools console, and work with `nodeState` using the exact same method names you write in server-side PingOne AIC scripts (`nodeState.get()`, `nodeState.putShared()`, `nodeState.remove()`, `nodeState.dump()`). When you are done inspecting or editing state, run `nodeState.submit()` to apply your mutations and advance the journey, or `nodeState.dismiss()` to discard changes and continue.

## Why Use XDebugJS?

- **Zero-UI Console Debugging** - Inspect and edit journey state directly from Chrome/Edge/Firefox DevTools without injecting an overlay onto custom-styled login pages
- **Familiar `nodeState` API** - Mirrors PingOne AIC's native `nodeState` methods (`get`, `getObject`, `isDefined`, `putShared`, `putTransient`, `mergeShared`, `mergeTransient`, `remove`) right in `window.nodeState`
- **Chainable JIT Mutations** - Stage multiple state edits in one line (`nodeState.putShared("authLevel", 2).remove("mfaRequired").submit()`)
- **Automated & Timed Runs** - Set `autoSubmitSeconds` to inspect state briefly and auto-advance without manual input
- **Multi-Developer Cookie Allow-List** - Scope pauses per browser using the `XDebugJS-allow` cookie (`none`, `all`, or glob patterns) so teammates on a shared dev tenant never block each other
- **100% Self-Contained** - Zero external library dependencies; uses only native Next-Gen PingOne AIC bindings

## Files

- **XDebugJS.nodeTypes.json** - Node type definition with properties and configuration
- **XDebugJS.nodeTypes.js** - Headless two-pass node implementation script

---

## Method 1: Import Using Frodo CLI

[Frodo](https://github.com/rockcarver/frodo-cli) is a command-line tool for managing PingOne AIC configurations. Use it to import the XDebugJS custom node definition.

### Prerequisites

- Frodo CLI installed: `npm install -g @rockcarver/frodo-cli`
- Frodo authenticated with your PingOne AIC environment
- Access to this repository

### Import Steps

1. **Export existing node types** (optional, for backup):
   ```bash
   frodo node export
   ```

2. **Import the XDebugJS node type**:
   ```bash
   frodo node import -f XDebugJS.nodeTypes.json
   ```

3. **Verify import** (optional):
   ```bash
   frodo node list
   ```

The XDebugJS node will now appear in your custom nodes list in the Node Designer.

---

## Method 2: Manual Creation of Custom Node

If you prefer to create the custom node manually through the PingOne AIC UI, follow these steps based on the [PingOne AIC Node Designer Guide](https://docs.pingidentity.com/pingoneaic/journeys/node-designer.html):

### Step 1: Access Custom Nodes

1. In the Advanced Identity Cloud admin console, in either realm, go to **Journeys > Custom Nodes** and click **New Custom Node**.

   **Note:** Custom nodes are global objects and can be accessed from any realm.

---

### Step 2: Details Section

2. In the **Details** section, enter the node information:

   | Field | Value |
   |-------|-------|
   | **Name** | XDebugJS |
   | **Description** | Headless node that exposes `window.nodeState` in the browser console |
   | **Category** | (Optional) Developer Tools |
   | **Tags** | `Debug`, `utilities` |

---

### Step 3: Properties Section

3. In the **Properties** section, add the following properties:

   **Property 1: enabled**
   - **Name:** `enabled`
   - **Label:** `Enable`
   - **Type:** BOOLEAN
   - **Multi-Valued:** No
   - **Required:** Yes
   - **Description:** When false, passes through immediately. No-op.
   - **Provide Default Value:** `true`

   **Property 2: autoSubmitSeconds**
   - **Name:** `autoSubmitSeconds`
   - **Label:** `Auto Submit (seconds)`
   - **Type:** NUMBER
   - **Multi-Valued:** No
   - **Required:** No
   - **Description:** Seconds to wait before auto-submitting. `0` = wait indefinitely for manual `nodeState.submit()`.
   - **Provide Default Value:** `0`

---

### Step 4: Settings Section

4. In the **Settings** section, configure the node behavior:

   | Setting | Value |
   |---------|-------|
   | **Outcomes** | `true` |
   | **Require Script Inputs** | (Leave blank to allow access to all shared and transient state data) |
   | **Require Script Outputs** | (Leave blank to allow the node to write any state key) |
   | **Error Outcome** | (Optional) Leave disabled or enable if you want a `Script Error` path |

---

### Step 5: Script Section

5. In the **Script** section, paste the entire contents of `XDebugJS.nodeTypes.js` into the JavaScript editor.

   **Note:** Custom node scripts live inside the custom node definition and do not appear under **Scripts > Auth Scripts**.

---

### Step 6: Save Your Changes

6. Click **Save** to create the custom node. It will be available across all realms in the journey editor.

---

## Using XDebugJS in Browser DevTools

1. Drag **XDebugJS** onto your journey canvas and connect its `true` outcome to the next step.
2. Open your browser's **DevTools Console** and run through your journey.
3. When execution reaches XDebugJS, the journey pauses and exposes `window.nodeState`.

### Console API (`window.nodeState`)

| Method | Description |
|--------|-------------|
| `nodeState.get(key)` | Returns value for `key` (or `null`) |
| `nodeState.getObject(key)` | Returns deep-merged object value for `key` |
| `nodeState.isDefined(key)` | Returns `true` if `key` exists in state |
| `nodeState.keys()` | Returns array of all keys currently in state |
| `nodeState.putShared(key, value)` | Stages a shared-state update (chainable) |
| `nodeState.putTransient(key, value)` | Stages a transient-state update (chainable) |
| `nodeState.mergeShared({...})` | Stages a merge into shared state (chainable) |
| `nodeState.mergeTransient({...})` | Stages a merge into transient state (chainable) |
| `nodeState.remove(key)` | Stages removal of a state key (chainable) |
| `nodeState.dump()` | Prints a formatted `console.table` of current state |
| `nodeState.staged()` | Prints all pending staged mutations |
| `nodeState.submit()` | Applies staged mutations on Pass 2 and advances the journey |
| `nodeState.dismiss()` | Discards staged mutations and advances the journey |

### Example Console Session

```javascript
// Inspect everything currently in nodeState
nodeState.dump();

// Check a specific key
nodeState.get("username");

// Stage mutations and advance the journey in one chain
nodeState
  .putShared("authLevel", 2)
  .putShared("mfaCompleted", true)
  .remove("tempOtpError")
  .submit();
```

### Selective Activation with the `XDebugJS-allow` Cookie

On shared dev tenants, control which XDebugJS instances pause your browser via cookie:

| Cookie Value | Behavior |
|---|---|
| *(not set)* | Always active (when `enabled` is `true`) |
| `none` | Always skip (pass straight through to `true`) |
| `all` | Active for every XDebugJS node |
| `NodeA,NodeB,*MFA*` | Active only for listed node names (comma-separated, `*` wildcard supported) |

```javascript
document.cookie = "XDebugJS-allow=none; path=/";
```

### Best Practices

- **Use XDebugJS on custom-styled screens** - Because it injects no overlay UI, it will not clash with custom CSS or SPA layouts
- **Disable or remove before production** - Set `enabled` to `false` or remove XDebugJS nodes before promoting journeys to staging/production
- **Use `autoSubmitSeconds` for quick passive traces** - Set a short delay (e.g. `3`) to inspect `console.table` output without manually calling `nodeState.submit()`
- **Pair with `XDebug`** - Use [p1aic-xdebug](https://github.com/malotian/p1aic-xdebug) when you want a visual point-and-click inspector, and `XDebugJS` when you prefer scripting mutations in DevTools

---

## Reference Documentation

- [PingOne AIC Node Designer Guide](https://docs.pingidentity.com/pingoneaic/journeys/node-designer.html)
- [PingOne AIC Scripted Decision Node API](https://docs.pingidentity.com/pingoneaic/am-scripting/scripting-api-node.html)

---

## File Structure

```
p1aic-xdebug-js/
├── README.md
├── XDebugJS.nodeTypes.json    # Node definition
└── XDebugJS.nodeTypes.js      # Implementation script
```

---

## Troubleshooting

**`window.nodeState` is undefined in the console:**
- Confirm `enabled` is set to `true` on the XDebugJS node
- Check whether `XDebugJS-allow` cookie is set to `none`
- Make sure the journey actually reached the XDebugJS step

**`nodeState.submit()` does not advance the journey:**
- Verify your browser console for any CSP or script errors on the hosted page
- Check that no custom submit guard is intercepting the hidden callback submission

**Frodo import fails:**
- Verify Frodo authentication: `frodo info`
- Check JSON file is valid: `jq . XDebugJS.nodeTypes.json`

---

## Support

For issues or questions:
1. Check the [PingOne AIC documentation](https://docs.pingidentity.com/pingoneaic/)
2. Review node definition in `XDebugJS.nodeTypes.json`
3. Verify script implementation in `XDebugJS.nodeTypes.js`
