# Agent Note: Native Kimi Code sessions and approval requests

Status: Implemented

English | [中文](2026-12-18-kimi-code-acp.zh.md)

A model API cannot continue a Kimi Code thread or use its CLI tools and account. Together starts `kimi acp` over stdio and uses the same handoff receipts and per-turn MCP bridge as other ACP engines. Prefer `session/resume` over `session/load` when both are available: loading replays history DSH already recorded. Do not replace a failed resume with a new session. Kimi persists even empty sessions, so a model probe may delete only the thread it just created in its temporary directory and only when the CLI advertises deletion.

Follow the [native ACP approval policy](2026-11-28-acp-native-approvals.md). Kimi’s `Auto` and `YOLO` can resolve actions before the client sees them. Require `Default` after applying model and thinking options, including on resume. In the pending call, Kimi can put arguments in a single JSON text block and supply `rawInput` only after approval. Recover those arguments before displaying the call. Never treat later tool output as input or select a persistent grant.

An ordinary delegated session starts with approval disabled. Only a user-selected automatic approval preset can answer Kimi requests in that session. Reject incompatible launches rather than raising permissions. This preset cannot sandbox Kimi’s native tools or intercept operations the CLI does not submit for review.

ACP reports `thought_level` for the active model only. Switching models in a probe can carry the previous level into the next selector, so it cannot identify the next model’s supported levels. Keep ACP’s visible aliases and order. Match `kimi provider list --json` by exact alias for the other models’ thinking levels and defaults, context sizes, and known capabilities. Never log or cache the raw report: it can include provider credentials. Confirm explicit model and level changes over ACP before sending the prompt.
