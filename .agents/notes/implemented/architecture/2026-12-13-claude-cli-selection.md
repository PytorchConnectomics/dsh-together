# Agent Note: Claude Code executable selection

Status: implemented

English | [中文](2026-12-13-claude-cli-selection.zh.md)

The plugin pins the official Agent SDK. A single local `claudeRuntime` value selects the CLI independently of credentials. Only a missing setting selects the SDK default. System lookup excludes the managed directory as a fallback; managed mode reads only the active installation, and custom mode requires an absolute executable. Only an authenticated local settings request may change this choice. Discovery after a save does not run the file.

The SDK receives `pathToClaudeCodeExecutable` for external sources in both model probes and turns. Connection identity includes source, path and file revision so an idle connection can resume after an in-place upgrade. Pending native work keeps its original connection. For external MCP servers, Claude Code before 2.1.326 needs command-line delivery; newer versions receive the configuration during initialization. The managed installer verifies the staged CLI with a prompt-free SDK handshake in a temporary home before replacing the active marker.
