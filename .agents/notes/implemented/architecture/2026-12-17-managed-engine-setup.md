# Agent Note: Preparing engines without managing sign-in

Status: Implemented

English | [中文](2026-12-17-managed-engine-setup.zh.md)

Quick setup focuses on one engine. General keeps manual paths and ordering. Network diagnostics checks public endpoints on demand, including the Cursor and Antigravity release metadata and package hosts. Only a confirmed local request installs a build. The installer downloads native packages without running npm or publisher install scripts. Windows discovery reports shell wrappers separately when no native executable is available. Codex compatibility profiles select a separate pinned build or a matching legacy package, so normal plugin installs need not fetch Codex. Claude Code retains its SDK companion by default.

The publisher owns authentication and account configuration. An authentication challenge during protocol verification leaves the previous selection active. A pending marker identifies the candidate, version and digest of the launch files. Rechecking requires a new local ticket, the same marker and files, and successful version and protocol checks. A model list or version is not evidence of account access.

Automatic downloads use the host proxy environment before fixed OS proxy settings. System, manual HTTP without credentials, and direct modes apply only to public downloads. This policy does not change native agent traffic. An npm mirror cannot choose an arbitrary executable: metadata needs a trusted npm signature over the package, version and integrity, redirects must match the expected object, and the archive must match the digest. The signature does not establish freshness. Key rotation requires reviewing the new npm signing key; a failed signature must not trigger an unverified install.

Source selection compares prefixes of the same npm build, never competing latest tags. Parallel ranges and retries share one proxy selection per transfer and require a full-file SHA-512 check. Cursor has no pinned digest here and uses a single stream. A signed mirror can replay an old release, so the installer compares numeric versions against the active managed copy before issuing an install ticket and again before activation, including after external sign-in. Older installations without a version record use a local version probe. Cursor build IDs are opaque and excluded from this comparison.
