# Agent Note: keep the native exemption for preset-scoped host tools

Status: implemented

English | [中文](2026-12-18-preset-scoped-native-tools.zh.md)

## Problem

On DSH 0.3 Web and Desktop, every call of the host's own tools failed with `Error: This session cannot request approval.` while the Session ran under the stock `danger-full-access` preset, and the same Session prompted for `read`, `glob`, `skill` and `bash` under `workspace-write` + `ask`.

The gate classified a tool as host-governed only when the unscoped view offered it: `ctx.tools.get(name)` had to return a definition, and the agent's view had to resolve the same object. DSH 0.3 composes an Agent's tools inside the scope of the preset it runs under, so the unscoped view does not offer them at all. Every built-in tool therefore read as an unclassified plugin tool, entered mandatory review, and `AutoApproveReviewer.authorize()` denied it because the preset's approval policy is `never`.

## Decision

Classify a call by the definition it runs. The gate reads `exec.definition`, falling back to `ctx.tools.get(name, agent)`, and treats it as host-governed when the global view or any ancestor scope of the agent — `scopeChainOf(agent)` without the agent's own key — resolves the same definition object. A same-name registration in the agent's own layer, and every tool whose name is not host-governed, stay unclassified and keep their mandatory review and exact-grant requirement. A lookup that throws no longer fails the call; it leaves the call unclassified. `@deepseek-ai/dsh-scope` becomes a peer dependency, which the plugin already used in its tests.

## Consequences

The preset that composes an Agent is its host composition, so a tool it registers under a host-governed name keeps the exemption. Proactive review, the `mcp__` prefix gate, the network gate, and the reviewer paths are unchanged: only the classification of host-governed names changed.

## Verification

A standalone script against the installed DSH 0.3.0-rc.3 `dsh-tools` and `dsh-scope` confirmed that a `read` registered in a preset scope reads unclassified under the previous rule and host-governed under this one, that an agent-scope replacement of that tool and a third-party preset tool stay unclassified, that a globally registered tool is unchanged, and that both results hold behind an execution-host registry that offers cached copies. The repository suite was not run here: its dev dependencies link into the DSH monorepo, which this checkout does not carry.
