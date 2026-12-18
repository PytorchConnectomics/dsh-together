<div align="center">

<img src="assets/together-color.svg" width="84" height="84" alt="DSH Together" />

# DSH Together

### **Switch agents. Keep the conversation. Orchestrate every coding agent in one place.**

Unite **DeepSeek Harness, Codex, Claude Code, ZCode, GitHub Copilot, OpenCode, Antigravity, Cursor, Grok CLI, and Kimi Code** inside a single conversation — shared ecosystem, seamless handoff, unified approvals, and cross-engine teamwork.

<p>
  <a href="README.md">简体中文</a> ·
  <strong>English</strong> ·
  <a href="#news">News</a> ·
  <a href="https://shkzhang.github.io/dsh-together/en.html">Website</a> ·
  <a href="docs/README.md">Full Docs</a> ·
  <a href="https://github.com/shkzhang/dsh-together/issues/new/choose">Feedback &amp; help</a>
</p>

<p>
  <a href="https://www.npmjs.com/package/dsh-harness-together"><img src="https://img.shields.io/npm/v/dsh-harness-together?style=flat-square&color=6366f1&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/DeepSeek%20Harness-Plugin-6366f1?style=flat-square" alt="DeepSeek Harness Plugin" />
  <img src="https://img.shields.io/badge/Native%20Agents-10%20Engines-10b981?style=flat-square" alt="10 Native Agents" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT License" /></a>
</p>

<br />

<img src="assets/working-harnesses.gif" alt="Live working indicator animations across native harnesses" width="92%" />

<br />
<br />

<img src="assets/demo-handoff.gif" alt="DSH Together live demo — switching engines mid-conversation in DeepSeek Harness Desktop" width="100%" />

</div>

<br />

<a id="news"></a>

## 📢 News

<table>
  <tr>
    <td width="64%" valign="top">
      <details open>
        <summary><strong>2026-12-18 · <a href="https://github.com/shkzhang/dsh-together/releases/tag/v0.1.20"><code>v0.1.20</code></a> · Kimi Code support and a fix for manual engine paths</strong></summary>
        <p><strong><a href="docs/README.md#kimi-code">Kimi Code</a> (<a href="https://github.com/shkzhang/dsh-together/issues/6">#6</a>)</strong>: Detect or install <code>kimi</code> in Quick setup, sign in through the CLI, then switch with the model picker or <code>/harness kimi</code>. Kimi receives the conversation context and resumes its native session when you return. Review tool requests in DSH. To use Kimi as a team member, explicitly select Automatic approval in its member settings.</p>
        <ul>
          <li><strong>Model details</strong>: See the context window, input capabilities and thinking levels reported by the CLI before choosing a model. Models with fixed thinking show “Always thinking”.</li>
          <li><strong>Path detection (<a href="https://github.com/shkzhang/dsh-together/issues/7">#7</a>)</strong>: Edit a path and choose Detect and refresh to save and check the new executable. New connections use it without a restart. For Antigravity on Windows, select <code>agy.exe</code>, not the desktop app <code>Antigravity.exe</code>.</li>
          <li><strong>Slow downloads</strong>: If installation takes more than five minutes, leave the panel open to see the result without starting another download.</li>
        </ul>
      </details>
      <hr />
      <details open>
        <summary><strong>2026-12-18 · <a href="https://github.com/shkzhang/dsh-together/releases/tag/v0.1.19"><code>v0.1.19</code></a> · Introducing Intelligent UI, quick setup and a tool approval fix</strong></summary>
        <p><strong>Intelligent UI (<a href="https://www.npmjs.com/package/@harness-together/intelligent-ui"><code>@harness-together/intelligent-ui</code></a>)</strong> puts charts and SVG diagrams right in your answers. Use sliders and buttons to explore OpenUI or interactive HTML without leaving the conversation.</p>
        <p>Install and enable Intelligent UI under <strong>Settings → Agent engines → Extensions</strong>, then try asking:</p>
        <blockquote><p>My monthly budget is ¥10,000 and fixed costs take 40%. Show the breakdown in a donut chart. Give me a slider to adjust my savings rate and show how much I have left to spend as I move it.</p></blockquote>
        <p>Together shares drawing instructions and tools with external engines when the extension is enabled. Viewing inline charts needs no extra model. Automatic generation for existing answers is off by default. If you use the older GenUI plugin, disable it first.</p>
        <ul>
          <li><strong>Quick setup</strong>: Open Agent engines → General → Setup guide to detect existing components or confirm a version to install. Track downloads, test individual sources and configure a proxy. New installations no longer bundle Codex. Prepare the pinned version on demand for compatibility mode. If sign-in is required, use the vendor’s tool and recheck in the guide.</li>
          <li><strong>Optional extensions</strong>: Side Chat, Smart Titles and Goal Plus are also available to install separately.</li>
          <li><strong>Tool approvals</strong>: Fixed DSH 0.3 preset tools such as <code>read</code> and <code>bash</code> being misclassified as third-party tools. Native tools follow host policy. Same-name overrides and unclassified third-party tools still require review. Thanks to <a href="https://github.com/sudomarcma">@sudomarcma</a> for <a href="https://github.com/shkzhang/dsh-together/pull/5">PR #5</a>.</li>
        </ul>
        <p><a href="https://github.com/shkzhang/dsh-together/issues/new/choose">Report a bug, suggest a feature or get help</a>. Choose a category and write in English or Chinese. Remove sensitive data from logs and screenshots before posting.</p>
      </details>
      <hr />
      <details>
        <summary><strong>2026-12-16 · <code>v0.1.18</code></strong> · <strong>New Extensions: Goal Plus &amp; Smart Titles + Rich Extension Overviews</strong></summary>
        <p>Open <strong>Settings → Agent engines → Extensions</strong> to browse <strong>rich-text overviews with zoomable theme-adaptive illustrations</strong> and install or configure official extensions in one click:</p>
        <ul>
          <li><strong>Goal Plus (<code>@harness-together/goal-plus</code>)</strong>: An independent <code>/goal-plus</code> (<code>/增强目标</code>) autonomous mode alongside native <code>/goal</code>. Automatically <strong>yields to running background jobs without spending rounds</strong> by default, and supports an optional <strong>independent hidden stop-condition verifier</strong> (using DSH native or Together external Harness models, triggered on completion or after every round, waking the main session with concrete feedback on rejection). Enabling Goal Plus automatically injects its tools into Together's always-available bridge for external Harnesses.</li>
          <li><strong>Smart Titles (<code>@harness-together/smart-titles</code>)</strong>: Generates a <strong>concise session title, searchable description, and optional 24×24 monochrome SVG sidebar icon</strong> in one auxiliary LLM call (toggling icons off automatically simplifies the prompt). Offers three perspective-distinct suggestions with icon previews in the rename dialog, hosts live-saving settings inside Together's Extensions tab, and works seamlessly with external-Harness threads.</li>
          <li><strong>Extension Platform &amp; Compatibility</strong>: Added a dynamic <strong>always-available tool registration API</strong> for companion extensions, unified in-place extension settings, fixed first-install rollback edge cases, and improved DSH <code>0.3.0-rc.x</code> Agent Teams compatibility. Verified on both <strong>macOS and Windows</strong> across <strong>DSH <code>0.2.2-rc.5</code> – <code>0.3.0-rc.3</code></strong>.</li>
        </ul>
      </details>
      <hr />
      <details>
        <summary><strong>2026-12-15 · <code>v0.1.13</code></strong> · <strong>Extensions Hub &amp; First Extension: Side Chat</strong></summary>
        <p>To keep the core plugin lightweight and decouple optional features, a new <strong>Extensions</strong> tab is now available under <strong>Settings → Agent engines → Extensions</strong> for one-click install and toggle. The first companion extension, <strong>Side Chat</strong>, lets you open a companion chat right next to your main thread to brainstorm, break down tasks, or plan next steps—referencing the main conversation on demand without interrupting it.</p>
      </details>
      <details>
        <summary><strong>2026-12-15 · <code>v0.1.13</code> – <code>v0.1.15</code></strong> · <strong>Built-in Update Check &amp; One-Click Updates</strong></summary>
        <p>Added an in-settings update check and one-click upgrade entry at the top of <strong>Settings → Agent engines</strong> so new releases reach you faster without waiting on DSH's default plugin registry cache delay.</p>
      </details>
      <details>
        <summary><strong>2026-12-11 · <code>v0.1.10</code></strong> · <strong>Favorite Models &amp; Official Agent Teams Integration</strong></summary>
        <p>Pin your go-to models across engines with <strong>Favorites</strong> in the model picker, and use DSH's built-in <strong>Official Agent Teams</strong> workflow and UI directly (open <strong>Settings → Agent engines → Team members → Official Agent Teams</strong> and choose <strong>Enabled</strong> to turn it on automatically, or <strong>Manual</strong> to toggle it per conversation in the model picker).</p>
      </details>
    </td>
    <td width="36%" valign="top" align="center">
      <img src="assets/news-intelligent-ui-en.png" alt="Intelligent UI budget example: ¥10,000 per month, 40% fixed costs, 35% savings and ¥2,500 left to spend" width="100%" />
      <p align="center"><sub><strong>Intelligent UI · Budget</strong><br />Move the slider in the extension preview to see how savings affect spending.</sub></p>
      <br />
      <img src="assets/news-goal-plus.png" alt="Goal Plus rich-text overview preview inside DSH Together Extensions tab" width="100%" />
      <p align="center"><sub><strong>Goal Plus &amp; Rich Extension Overview</strong><br />Job-aware yielding + cross-Harness independent verifier</sub></p>
      <br />
      <img src="assets/news-side-chat.png" alt="Side Chat extension preview: a companion conversation alongside the main thread" width="100%" />
      <p align="center"><sub><strong>Side Chat Extension Preview</strong><br />Brainstorm, break down tasks, and plan next steps beside your main thread</sub></p>
    </td>
  </tr>
</table>

<br />

## Highlights

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌐 Orchestrate Every Agent, Share the DSH Ecosystem</h3>
      <p>Drive <strong>10 native coding agents</strong> from one DeepSeek Harness Desktop surface. Share DSH plugins, tools, and skills with external agents in one click while keeping each agent's native runtime, subscription, hooks, and MCP intact.</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔗 Seamless Multi-Agent Handoff</h3>
      <p>Switch engines mid-thread — <strong>plan with DeepSeek → code &amp; test with Codex → review with Claude Code</strong>. Automatic handoff briefs and shared notes carry context cleanly, with per-reply engine &amp; model badges.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🛡️ Unified Permissions &amp; AI Auto Approval</h3>
      <p>One safety policy governs every agent: risky operations surface in a single approval flow, while routine edits, builds, and tests are reviewed and auto-approved by an AI reviewer.</p>
    </td>
    <td width="50%" valign="top">
      <h3>👥 Cross-Harness Agent Teamwork</h3>
      <p>Configure reusable specialist roles across different engines (such as a Codex reviewer, Claude architect, or DeepSeek fast researcher) so your lead agent can delegate across harnesses.</p>
    </td>
  </tr>
</table>

<br />

## 10 Supported Native Agents

<div align="center">
<table>
  <tr>
    <td align="center" width="96"><img src="assets/icons/dsh.svg" width="40" height="40" alt="DSH" /><br /><sub><strong>DSH</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/codex.svg" width="40" height="40" alt="Codex" /><br /><sub><strong>Codex</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/claude-color.svg" width="40" height="40" alt="Claude Code" /><br /><sub><strong>Claude</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/zcode.svg" width="40" height="40" alt="ZCode" /><br /><sub><strong>ZCode</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/copilot.svg" width="40" height="40" alt="GitHub Copilot" /><br /><sub><strong>Copilot</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/opencode.svg" width="40" height="40" alt="OpenCode" /><br /><sub><strong>OpenCode</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/antigravity.svg" width="40" height="40" alt="Antigravity" /><br /><sub><strong>Antigravity</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/cursor.svg" width="40" height="40" alt="Cursor" /><br /><sub><strong>Cursor</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/grok.svg" width="40" height="40" alt="Grok CLI" /><br /><sub><strong>Grok CLI</strong></sub></td>
    <td align="center" width="96"><img src="assets/icons/kimi.svg" width="40" height="40" alt="Kimi Code" /><br /><sub><strong>Kimi Code</strong></sub></td>
  </tr>
</table>
</div>

[Set up Kimi Code](docs/README.md#kimi-code): detect or install `kimi` in Quick setup, sign in through the CLI, then switch in the model picker or run `/harness kimi`.

---

## Visual Spotlight

### 1. Unified 10-Engine Picker, Side Model Cards & Hover Plan Quotas
Open the picker above the composer (or run `/harness`) to switch across all 10 engines, models, and reasoning effort — hover any model for a **side-by-side Model Information Card** (**Overall / Coding / Agent / Text** capability rankings + relative cost within the active harness), or hover the footer quota rings for multi-window remaining percentages and reset dates.

<p align="center">
  <img src="assets/demo-picker-tour.gif" alt="Live tour across native harnesses and side-by-side model capability/cost cards" width="96%" />
</p>

<table>
  <tr>
    <td width="58%" valign="top">
      <img src="assets/focus-model-picker.png" alt="Spotlight: GPT-6.2-Sol model capability &amp; relative cost card beside the engine picker" width="100%" />
      <p align="center"><strong>10-Engine Picker &amp; Model Info Card</strong><br /><sub>Inspect context window, 4 capability leaderboards, relative cost, and reasoning depth side by side.</sub></p>
    </td>
    <td width="42%" valign="top">
      <img src="assets/focus-picker-quota.png" alt="Spotlight: Picker footer quota rings with hover multi-window reset popover" width="100%" />
      <p align="center"><strong>Live Plan Quotas &amp; Hover Breakdown</strong><br /><sub>Hover to inspect 5h / 7d multi-pool remaining balances and exact reset dates.</sub></p>
    </td>
  </tr>
</table>

### 2. True Multi-Agent Relay in One Thread
Codex edits source files and passes `npm test`; DSH picks up the exact same thread to summarize changes and update docs — diff cards, tool traces, and engine badges all stay on one clean timeline.

<p align="center">
  <img src="assets/focus-handoff-relay.png" alt="Spotlight: Codex diff card and DSH handoff summary in one thread" width="80%" />
</p>

### 3. AI Auto Approval with Transparent Risk Reasoning
An AI reviewer evaluates tool calls in context — automatically approving low-risk commands with clear reasoning while keeping risky operations safely gated.

<p align="center">
  <img src="assets/focus-auto-approve.png" alt="Spotlight: AI auto-approval risk assessment and reasoning card" width="86%" />
</p>

### 4. Cross-Harness Team Roles & External Subagent Tree Projection
Configure reusable specialist roles across Claude Code, DSH, and Codex — while native subagents and background monitor jobs spawned by external harnesses automatically map into DSH's Task Management Tree and Background Jobs bar.

<table>
  <tr>
    <td width="54%" valign="top">
      <img src="assets/focus-team-members.png" alt="Spotlight: Cross-harness team member configuration" width="100%" />
      <p align="center"><strong>Cross-Harness Team Roles</strong><br /><sub>Combine Claude Code, DSH, and Codex specialists with custom permissions &amp; concurrency.</sub></p>
    </td>
    <td width="46%" valign="top">
      <img src="assets/focus-subagent-tree.png" alt="Spotlight: External harness subagents mapped into DSH Task Management Tree and Background Jobs" width="100%" />
      <p align="center"><strong>External Subagents Mapped to DSH Tree</strong><br /><sub>Track external harness subagent topology and background runtimes right inside DSH.</sub></p>
    </td>
  </tr>
</table>

### 5. Native Appearance, Engine Ordering & DSH Tool Sharing

Tabs and panels in Agent engines follow the Style Plus motion preference or, when unset, the system setting. Turning on reduced motion stops transitions immediately without discarding prompt drafts.

<table>
  <tr>
    <td width="34%" valign="top">
      <img src="assets/focus-appearance.png" alt="Spotlight: Quota styles, picker layouts, and working logo animations" width="100%" />
      <p align="center"><strong>Look, Charts &amp; Motion</strong><br /><sub>Customize quota rings/bars, model card charts, and Bounce/Spin/Breathe animations.</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/focus-settings-engines.png" alt="Spotlight: Engine management and drag-to-reorder settings" width="100%" />
      <p align="center"><strong>Engine Ordering</strong><br /><sub>Toggle &amp; drag to reorder all 10 engines with one click.</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/focus-handoff-tools.png" alt="Spotlight: Handoff strategies and DSH tool sharing catalog" width="100%" />
      <p align="center"><strong>Handoff &amp; Tool Sharing</strong><br /><sub>Pick automatic, summary, or notes handoff and share DSH tools in one click.</sub></p>
    </td>
  </tr>
</table>

---

## Quick Start

Full functionality requires DSH `0.2.2-rc.5` or a compatible version. Tools is optional; an older service without admission support keeps ordinary external conversations available but disables registry tool sharing. See [version compatibility](docs/README.md#install).

### 1. Install the Plugin

**Option A: Install in Desktop (recommended)**

In **DeepSeek Harness Desktop**, open **Plugins → Add plugin**, enter `dsh-harness-together`, install and enable it (restart Desktop if prompted).

**Option B: If you already use the DSH CLI**

```sh
dsh plugin add dsh-harness-together
# Or target a specific profile (e.g. web):
dsh plugin --profile web add dsh-harness-together
```

### 2. Connect an engine

1. In **Settings → Agent Engine → General → Setup guide → Quick setup**, select an engine card. If it is already installed, choose **Detect and refresh**. Claude Code defaults to the SDK companion CLI. ZCode uses its separately installed desktop app.
2. If a component is missing, choose **Prepare automatically**, review the channel and version, then **Install this version**. On Windows and macOS you do not need a terminal, Node.js or npm to prepare a supported build. For a separate Claude Code installation, select **Managed by Together** first.
3. If needed, sign in with the publisher’s app or tool. You can also configure a provider for Codex or Claude Code with [CC Switch](https://ccswitch.io). Return to **Detect and refresh**. If setup is waiting for your account, choose **Recheck and activate** without downloading again.

Component checks do not establish account access. Together does not sign you in. If Windows finds only a `.cmd` or `.bat` launcher, select a native `.exe` or a managed copy. For slow downloads, check progress and speed in the guide and open **Network diagnostics** to test each source. See the [download, proxy and platform notes](docs/README.md#install).

The optional `dsh-cc-switch` plugin switches host-wide Codex or Claude Code direct profiles under **Settings → CC Switch** for every conversation sharing that configuration. Together works without it. Active tasks, unclaimed output or probes on the affected engine block switching. When idle, Together releases old connections and clears that engine’s model and quota caches. Switching in CC Switch does not interrupt running tasks. With the plugin connected, Together checks the profile before the next native turn or model lookup and releases stale connections first. Check other host processes and external terminals separately.

Under **Settings → Agent engines → Extensions**, manage Side Chat, Smart Titles, Goal Plus and Intelligent UI. All are optional. Select a trusted local directory or inspect and confirm a registry package, then enable it. Stable updates are available for eligible registry installations only. Update linked copies in their original directory. Compatible `dsh-side-chat` versions offer main conversation records only to linked side chats. Disable `main_session_records` under Handoff & Tools or turn off `side-chat:assistant` for a specific engine under Prompts.

**Intelligent UI** shares one configuration across Extensions and the plugin detail page. While enabled, `intelligent-ui:openui` stays checked and locked under Prompts (Managed by plugin). External engines receive brief instructions and can load the `intelligent-ui` skill on demand. Together automatically shares `artifact`, `genui_validate` and, when available, `genui_preview`. Disabling the plugin removes these registrations without rewriting personal settings. Automatic generation remains off by default. Other extensions can use `federatedHarness.registerExtensionPrompt({ id, label, text, alwaysShared: true })` and `federatedHarness.registerAlwaysSharedTools(names)` with `ctx.effect` to scope both registrations to the plugin lifetime.

### 3. Switch Mid-Conversation
Start any conversation as usual. Whenever you want another engine, open the model picker (or type `/harness`), pick your target agent & model, and send your next message in the **same thread**.

---

## Integration & Responsibility Notice

DSH Together is an independent open-source integration plugin that connects to third-party coding agents through their official CLI, SDK, App Server, or supported ACP interfaces rather than reimplementing them.

This project focuses on cross-harness conversation switching, context sharing, event projection, and a unified DSH interface. Core capabilities — including model calls, authentication, tool execution, and permission enforcement — remain provided and governed by each native harness, preserving its original execution model and user experience wherever possible.

Each third-party service remains subject to its own Terms of Service, acceptable-use policies, subscription plans, and rate or quota limits. Users are responsible for complying with those terms and for their own usage.

DSH Together is an independent community project and is not affiliated with, endorsed by, or officially partnered with any third-party harness or service provider. All product names, logos, and trademarks belong to their respective owners.

---

## Support This Project

<div align="center">
  <a href="https://github.com/shkzhang/dsh-together">
    <img src="assets/star-cta.gif" alt="If DSH Together helps your workflow, give us a Star on GitHub!" width="86%" />
  </a>
</div>

---

## Resources

- 📖 **[Full Usage & Technical Reference](docs/README.md)** — Handoff modes, shared notes, cross-harness team members, AI auto approval, and architecture details
- 🇨🇳 **[简体中文 README](README.md)** · **[完整中文参考](docs/README.zh.md)**
- 📄 Released under the **[MIT License](LICENSE)**
