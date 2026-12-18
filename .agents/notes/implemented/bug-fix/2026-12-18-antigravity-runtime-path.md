# Agent Note: Checking the selected external runtime

Status: implemented

English | [中文](2026-12-18-antigravity-runtime-path.zh.md)

## Problem

With `ELECTRON_RUN_AS_NODE=1`, the Windows desktop app `Antigravity.exe` can report its embedded Node version. That does not identify an ACP server. Saving a different executable cannot fix discovery if the provider retains the startup path or a cached directory belongs to the previous CLI.

## Decision

Keep a saved `Antigravity.exe` path visible for correction, but reject it on writes and before launching a version check, model probe or turn. A profile pin takes precedence over user settings. Without a pin, the provider reads the saved selection for each new launch. The local settings route resolves the file without running it. The editor and the detection button submit the same draft. The client waits for the host to confirm the edit before checking the selected runtime.

For all six ACP engines, a generic version identifies neither the product nor the protocol. Quick setup requires a fresh, nonempty native model list. After `initialize`, Cursor first requests `cursor/list_available_models`; the other engines and Cursor's compatibility path use `session/new`. Report launch, initialization, session and model failures separately from authentication requests. ZCode reads a local registry, which does not establish that the core can start.

Desktop can stop waiting for an HTTP response while the host is still downloading a CLI. Each request waits up to 30 seconds and returns 202 if the installation is still running. The panel queries the result with the original engine and confirmation ticket instead of replaying the install request. The host retains only the most recent long installation per engine. Closing the panel stops the client wait, not the confirmed installation.

Kimi needs Git Bash on Windows. Installation checks and normal ACP launches use the same child environment. If the profile does not override `PATH` and the process lacks Git, append one verified local Git directory from the saved system and user paths without importing other directories.

## Alternatives considered

Do not silently substitute a different program for an explicit selection. Clearing the path restores [automatic discovery](2026-11-29-windows-cli-discovery.md) and [managed CLI selection](../architecture/2026-11-30-managed-cli-install.md). Reject the desktop basename rather than requiring every platform to use `agy.exe`: the managed Unix executable is named `antigravity`.

## Consequences

Active turns keep their process. ZCode retires a replaced core only after its last request finishes. For all nine external engines, model snapshots and pending probes belong to the selected path, runtime source or automatic discovery. Switching a Codex or Claude Code account clears that engine’s snapshots across selections. An older snapshot without a runtime key cannot verify a new selection, so the first check after upgrading may need to read the directory again.

The client discards old rows only for the engine whose path change the host confirmed. Quota reads and cached results cannot erase a failed manual check. A fallback list remains useful for selecting a model but cannot confirm that the program responded.
