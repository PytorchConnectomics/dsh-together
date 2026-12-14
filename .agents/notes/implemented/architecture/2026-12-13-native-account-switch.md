# Agent Note: Coordinating host account changes

Status: implemented

English | [中文](2026-12-13-native-account-switch.zh.md)

A CLI profile belongs to the host user, not a DSH session. The optional switcher owns the write. Together owns native work in this Host and exposes `withAccountSwitch` without importing the switcher. A per-engine gate rejects conflicts instead of cancelling turns or queuing an already confirmed change behind them. The gate does not cover external processes.

A returned model list does not mean its quota process has exited, and a completed Claude turn does not mean the connection is idle. Protect those processes, detached tasks and undelivered output before closing any idle connection. Prefer SDK membership snapshots to task edges because a missing terminal event must not leave a stale task after an empty snapshot.

[Catalogs](2026-11-28-model-catalog-cache.md) and [quota](2026-11-28-native-plan-quota.md) are keyed by engine rather than account. Discard them before the write because a lost response does not establish which identity is active. Only a verified change requests new models in the initiating window. A failed or unverified change invalidates displayed account data without probing.

The optional `watchAccount` reader supplies a fingerprint before each native turn or model lookup. Concurrent checks share a read. The first managed profile and subsequent changes invalidate old connections and caches before reuse. A busy engine rejects new work instead of stopping an existing task. A provider rename alone does not change the fingerprint.
