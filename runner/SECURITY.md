# Plugin security model

This document describes the controls currently implemented by Nodus Flow's plugin host and their limits. It is not a guarantee that third-party plugin code is safe.

## Trust and installation

- Installed plugins are scanned from the Nodus application data directory (`plugins/<manifest.id>`). A plugin whose directory name differs from its manifest ID is skipped.
- The scanner skips unreadable or invalid manifests and plugins that fail signature verification.
- The host verifies the plugin signature again immediately before spawning it. The canonical plugin directory must remain inside the installed plugins directory.
- `.signature.json` contains a SHA-256 digest and a minisign signature. The digest covers sorted relative file paths and file contents; `.signature.json` itself is excluded. The signature must verify with Nodus's embedded publisher public key. Editing a signed file invalidates the signature.
- The signing utility uses a publisher private key that is not included in the application. A valid signature authenticates the publisher and protects integrity; it does not prove that the plugin is harmless.

## Manifest and entry point

- The runner checks the plugin API version and requires the entry point to resolve to a file inside the canonical plugin directory. A path that escapes that directory is rejected.
- A plugin's `usageProperties` declares the node properties supplied to `onLoad`. Calls to change node properties are separately checked against this allowlist.
- The plugin panel displays the manifest's publisher, description, tags, permissions, and declared property descriptions. Treat these as publisher-provided metadata, not as a security review.

## Process boundary and handshake

- Each plugin instance is run in the separate `plugin-runner` sidecar process rather than in the Tauri webview.
- The host creates a random 256-bit, per-launch token and records it as a pending spawn. The runner must connect to the host's loopback listener, present the token, and use the supported IPC protocol version. Unknown tokens and protocol mismatches are rejected.
- The host waits at most 15 seconds for the runner handshake. Plugin destruction requests a graceful shutdown and kills the sidecar if it does not exit shortly afterward.
- The host watches for missed heartbeats and terminates an unresponsive sidecar. Rendering requests are bounded to 4096 by 4096 pixels and time out after 10 seconds. Sidecar output is rate-limited to 100 lines per second and each logged line is truncated to 4096 bytes.

## Permission-gated host APIs

The manifest's permission list controls the APIs made available to the plugin, and the host checks permissions again when dispatching privileged IPC calls:

- `node`: allows the documented node API. Property writes must use a key declared in `usageProperties`.
- `network`: allows HTTP(S) fetches only when the manifest declares a matching `allowedHosts` entry. Requests have a 15-second timeout.
- `assets` and `channels`: names exist in the protocol, but their host operations are not implemented. They do not currently provide usable access.

Plugins do not receive direct access to Nodus account credentials through these APIs. Network permission is still a data-exfiltration capability for the hosts the manifest permits; grant it only to plugins whose publisher you trust.

## Runtime restrictions and limitations

The runner attempts to revoke Deno file read/write permissions and, after opening its IPC connection, network permissions. It also removes browser storage globals, blocks `Deno.connect()`, and removes the global `Deno` reference before invoking plugin lifecycle handlers. These are defense-in-depth measures, not an operating-system sandbox.

In particular, the runner reads and imports the plugin entry point before those revocations. The effective permissions of the packaged runner depend on how that sidecar binary was built. The plugin and runner also execute as the same operating-system user. Do not rely on the current implementation to isolate a malicious plugin from the user's files, processes, or network beyond the explicit host-API checks.

The signature check is repeated at launch, but it does not make arbitrary signed plugin code safe. Review the publisher, requested permissions, `allowedHosts`, and property descriptions before assigning a plugin to a node. Stop Nodus to terminate running plugin instances; remove a plugin directory only to prevent future scans and launches.

## Not yet provided

- No marketplace, automatic plugin install/update service, or plugin uninstall command is implemented yet.
- There is no per-plugin consent prompt or user-editable permission policy beyond the manifest and host checks.
- There is no complete OS-level sandbox, resource quota for arbitrary plugin computation, or guarantee that all runtime permissions were removed.
- A future plugin marketplace is planned; marketplace availability will not replace signature checks or user review.
