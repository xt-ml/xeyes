# [xeyes](https://xt-ml.github.io/xeyes/)

[![ShadowClaw](https://img.shields.io/badge/Github-xt--ml%2Fshadow--claw-red.svg)](https://github.com/xt-ml/shadow-claw)
[![xeyes](https://img.shields.io/badge/Github-xt--ml%2Fxeyes-green.svg)](https://github.com/xt-ml/xeyes)
[![Ask DeepWiki](https://img.shields.io/badge/DeepWiki-xt--ml%2Fxeyes-blue.svg)](https://deepwiki.com/xt-ml/xeyes)

[![xeyes](pages/resources/assets/screenshots/xeyes-screenshot.png)](https://xt-ml.github.io/xeyes/)

The classic X11 `xeyes` application running as a [ShadowClaw](https://github.com/xt-ml/shadow-claw) WebVM kiosk. The application itself runs inside Alpine Linux in the browser; it is not a remote desktop and does not use an external application server.

## Try it

1. Open [the xeyes kiosk](https://xt-ml.github.io/xeyes/).
2. Wait for ShadowClaw to boot Alpine Linux, provision the recipe, and map the X11 application window.
3. Move the pointer around the window; the pupils track pointer movement.

The first start installs the pinned Alpine `v3.25` `aarch64` package closure.
Provisioning tries the static APK cache at
[`xt-ml.github.io/xeyes-assets`](https://xt-ml.github.io/xeyes-assets/) first
and falls back to the existing Alpine mirrors for cache misses or service
failures. Later starts reuse the persistent browser-side VM disk, which can
contain provisioned packages without exposing runtime network access.

## What the kiosk provides

- **Real Alpine Linux in the browser.** ShadowClaw runs the guest with [Unkernel](https://github.com/pithings/unkernel).
- **Real X11 application.** The recipe launches the upstream `xeyes` executable; X11 output and input are forwarded to a responsive browser canvas.
- **Two-phase networking.** Package access is enabled only during provisioning. Runtime networking is disabled. The Pages cache contains the pinned Alpine indexes and APKs; the generator and lock file live in the [xeyes-assets repository](https://github.com/xt-ml/xeyes-assets).
- **Persistent appliance storage.** Packages and recipe state survive reloads in the `shadow-claw-xeyes` data disk.
- **Installable PWA.** The site has xeyes-specific manifest metadata and icons.
- **Kiosk controls.** The X11 window is frameless and maximized. Click the corner reveal control to show the maximize, fullscreen, and exit controls.
- **Agent/WebMCP access.** The VM status and live X11 window can be inspected, photographed, and controlled programmatically.
- **Automatic relaunch.** If the primary kiosk process exits, ShadowClaw follows the kiosk restart policy and launches the recipe entrypoint again.

## Leave and reopen the kiosk

Because the kiosk locks normal ShadowClaw navigation, leave it with either:

- the hidden/auto-revealed **Open ShadowClaw** exit control;
- `Ctrl` + `Shift` + `Alt` + `K`; or
- `https://xt-ml.github.io/xeyes/?kiosk=0`.

The fallback page is the normal ShadowClaw interface for this appliance. Select **the kiosk** to return to a running xeyes window or launch it again without reloading the page.

## Runtime and network lifecycle

| Phase       | State                                                                |
| ----------- | -------------------------------------------------------------------- |
| Check       | Validate the persistent disk and recipe version.                     |
| Provision   | Temporarily permit Alpine package access and install `xeyes`.        |
| Sync/reboot | Save the guest disk and restart with runtime networking disabled.    |
| Launch      | Run `xeyes` detached with the configured X11 display.                |
| Ready       | Wait for an X11 window to map, then dismiss the boot overlay.        |
| Self-heal   | Re-provision once if a later boot finds the required binary missing. |

The kiosk enables only VM/X11 tools. It does not enable Chat, Tasks, Files, Pages, or a general shell in its initial tool profile. Audio is disabled and the guest has no runtime internet access.

## WebMCP and X11 automation

ShadowClaw exposes these browser-side tools by default:

| Tool                  | Purpose                                                                            |
| --------------------- | ---------------------------------------------------------------------------------- |
| `vm_status`           | Inspect VM readiness, backend, networking, persistence, and X11 state.             |
| `x11_list_windows`    | Return live window IDs, titles, geometry, mode, and active state.                  |
| `x11_wait_for_window` | Wait for a matching `xeyes` window without polling manually.                       |
| `x11_screenshot`      | Capture the eyes canvas as PNG/JPEG and optionally save it.                        |
| `x11_interact`        | Click, double-click, move, scroll, type, send key combinations, or close a window. |

With a WebMCP-capable browser or the ShadowClaw polyfill, these tools are available through `document.modelContext` (or `navigator.modelContext`). The Model Context Tool Inspector or browser DevTools can list and execute them.

The following console example finds the live window and captures a screenshot:

```js
const modelContext = document.modelContext ?? navigator.modelContext;
if (!modelContext?.executeTool) throw new Error("WebMCP is unavailable");

const tools = await modelContext.getTools();
const list = tools.find((tool) => tool.name === "x11_list_windows");
const screenshot = tools.find((tool) => tool.name === "x11_screenshot");
if (!list || !screenshot) throw new Error("X11 tools are not registered yet");

const unwrap = (result) => {
  if (typeof result === "string") {
    try {
      return unwrap(JSON.parse(result));
    } catch {
      return result;
    }
  }
  if (result?.structuredContent) return result.structuredContent;
  const text = Array.isArray(result?.content)
    ? result.content.find((block) => block.type === "text")?.text
    : undefined;
  if (!text) return result;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const run = async (tool, input = {}) => {
  try {
    return unwrap(await modelContext.executeTool(tool, input));
  } catch {
    return unwrap(await modelContext.executeTool(tool, JSON.stringify(input)));
  }
};

const { windows = [] } = (await run(list)) ?? {};
const xWindow = windows.find((candidate) => candidate.active) ?? windows[0];
if (!xWindow) throw new Error("The xeyes window has not opened yet");

await run(screenshot, {
  window_id: xWindow.windowId,
  format: "png",
  max_width: 800,
});
```

Moving the virtual pointer through the window drives the eyes:

```js
const interact = tools.find((tool) => tool.name === "x11_interact");
await run(interact, {
  action: "move",
  window_id: xWindow.windowId,
  x: xWindow.width / 2,
  y: xWindow.height / 2,
});
```

For a complete circular animation, see [rolling xeyes with WebMCP](https://gist.github.com/kherrick/4f43da385120051069d92f4fbcbd6878). The gist demonstrates repeated pointer movement, result normalization, resizing-aware geometry, and support for both object and JSON-string WebMCP inputs.

## Browser notes

The Unkernel backend requires a modern browser with the WebAssembly features needed by the guest. First provision can take longer because package assets must be downloaded. The app has been demonstrated on desktop and mobile browsers, including running xeyes in mobile Safari on an iPad. See [Running Linux inside the browser](https://karlherrick.com/2026/12/05/running-linux-inside-the-browser/) for the background, screenshots, and video.

## Configuration

[`shadow-claw.config.json`](shadow-claw.config.json) declares:

- eager Unkernel boot with automatic memory/offline cache selection;
- the `shadow-claw-xeyes` persistent data disk;
- `packages` provisioning and `off` runtime networking;
- TCP X11 forwarding without audio or a desktop backdrop;
- hidden, auto-revealed kiosk titlebar controls; and
- the five enabled VM/X11 tools above.

The portable recipe is [`.well-known/recipes/xeyes.recipe.json`](.well-known/recipes/xeyes.recipe.json). It declares Alpine `v3.25` on `aarch64`, the exact package-version pins, repositories, minimum memory, required X11 display, executable check, entrypoint, and X11 health check. Update the recipe and xeyes-assets lock together when intentionally refreshing packages; the generator validates index identity and APK SHA-256 values before publishing.

## Local development

```bash
npm install
npm test
npx shadow-claw recipe validate ./.well-known/recipes/xeyes.recipe.json
npx shadow-claw dev --open
```

Build the production site:

```bash
npx shadow-claw build --prod \
  --origin https://xt-ml.github.io/xeyes/ \
  --base-path /xeyes/
```

## Deployment

Pushes to `main` run [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml). The workflow installs Node 24, builds `dist/public/` with the selected ShadowClaw CLI version, and deploys it to GitHub Pages. A workflow dispatch accepts a specific ShadowClaw version or uses `latest`.

## Project layout

```text
.github/workflows/deploy-pages.yml         GitHub Pages build and deployment
.well-known/agent-skills/index.json        agent-skill discovery metadata
.well-known/recipes/xeyes.recipe.json      portable Alpine recipe and entrypoint
pages/main/index.html                      fallback/reopen-kiosk page
pages/resources/                           PWA resources, icons, 404, and llms.txt
shadow-claw.config.json                    kiosk, branding, PWA, and X11 policy
test/pages.test.mjs                        configuration, theme, and asset checks
```

## Related

- [ShadowClaw documentation](https://xt-ml.github.io/shadow-claw/)
- [Published projects](https://xt-ml.github.io/)
- [Running Linux inside the browser](https://karlherrick.com/2026/12/05/running-linux-inside-the-browser/)
- [xcalc kiosk](https://xt-ml.github.io/xcalc/)
- [Rolling xeyes with WebMCP](https://gist.github.com/kherrick/4f43da385120051069d92f4fbcbd6878)
