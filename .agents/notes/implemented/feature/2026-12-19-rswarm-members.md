# rswarm team permissions and the DSH 0.3 tool API

English | [中文](2026-12-19-rswarm-members.zh.md)

## Scope

An Antigravity teammate uses the native ACP bypass switch only when its saved template explicitly grants full access and the current session records full access with approvals disabled. A lead can select Full Access in its own DSH conversation. Together checks the latest logged selection after the boot preset, its position outside the inherited history, the current preset and both permission settings. A restore marker leaves the selection intact. New sessions skip remembered Full Access. Catalog probes and read-only sessions cannot enable this path. An unexpected ACP permission request is cancelled. Workspace-write templates for Antigravity and Claude Code can ask the operator. Codex retains its native mapping.

Full access lets the selected agent use the credentials, files and network reachable by its process. Use an isolated account with public material and only the credentials required for the study. The provider may run native tools or subagents without notifying DSH. The team recursion setting only governs Together.

## Conversation language

Lead turns, handoffs and teammates request English for replies, progress, tool explanations and notes. The shared tool catalog uses the English client titles. The language preference applies to future turns. Existing transcripts and user content stay intact.

## Study lead context

For an Antigravity lead in rswarm-study, each turn gets the current routes, up to four direct teammates with activity, task counts, note availability and short signatures for published team tools. The summary omits note text, task bodies and other conversations. The lead can use those tools directly and skip routine narration. Both managed skill descriptions skip routine study turns with a summary so the native skill catalog agrees with the lead prompt. Missing state stays unknown. Check a follow-up after a member returns to exercise the scoped agent registry. Keep normal skill discovery for other presets and child sessions.

## Tool discovery

DSH 0.3.0-rc.4 uses ToolStep. Capture the owning agent's declarations once, share the permitted subset and pass the same step to host execution. Replaced definitions, a different agent or a different service cannot acquire the original turn's access. Keep the resolve API on hosts that expose it. A registry with neither API publishes no shared registry tools.

## Registry permissions and session history

Under Full Access, the native process flag and permissions for DSH tools are separate. Together checks the saved exact registry grant before declining an unavailable approval request. The deny list still wins, and neither an action pattern nor a model verdict can grant a call with approvals disabled. A configured member must also have a Full Access template. Keep the task-only and delegation guards in place.

The rswarm profile admits `dsh_session_query` both in the registry and in the exact grant list. It configures DSH's SQLite search backend to open in memory on the first search. This fork limits both search and direct reads by ID to the caller's workspace. Test a fresh chat, a restored conversation, a real search hit in a scratch workspace and an unavailable ID from a different workspace.

## Build and checks

Run `bash scripts/pack-rswarm.sh OUTPUT_DIRECTORY` from the checkout to make a private Web tarball with npm and Node. This runtime build omits type declarations. The regular build still emits them. Run the ACP provider, member, permission and ToolStep tests. The legacy session tests use the DSH session API at 07a4a1713a. Check the released Web host separately with local stand-ins for the lead and member. List team templates over MCP, spawn a member, retrieve its answer and check its file in the scratch workspace.

Test the same conversation after a restart and check that a fresh one retains the deployment default. Stop if a lead receives bypass without selecting Full Access, a member loses its requested permissions or the published team controls are missing. Recheck before any host upgrade and by 2027-01-02 if the signed-in trial is pending.

## Trusted Study dispatch

The marked lead persona uses the current turn for its roster and tool signatures. A lead that can share the exact request may pass `task="@request"` to `spawn_team_member`. Together expands it before the regular tool pipeline so the route and permission checks see the full assignment. The source is a single plain user message on this turn. No history lookup occurs. Mixed messages, attachments, handoff, feedback, plan mode, steering and isolated review require an explicit brief.

Use an offline lead and a worker in a disposable checkout. Check that the worker receives the original assignment, runs the check and commits the fix. The model's report alone cannot establish that the change landed.
