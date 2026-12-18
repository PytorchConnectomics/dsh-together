<div align="center">

<img src="assets/together-color.svg" width="84" height="84" alt="DSH Together" />

# DSH Together

### **换引擎，不换对话 · 在一个界面里调度所有编程智能体**

把 **DeepSeek Harness、Codex、Claude Code、ZCode、GitHub Copilot、OpenCode、Antigravity、Cursor、Grok CLI、Kimi Code** 聚合到同一条对话里，共享生态、无缝接力、统一审批、组队协作。

<p>
  <strong>简体中文</strong> ·
  <a href="README.en.md">English</a> ·
  <a href="#news">最新动态</a> ·
  <a href="https://shkzhang.github.io/dsh-together/">项目官网</a> ·
  <a href="docs/README.zh.md">完整文档</a> ·
  <a href="https://github.com/shkzhang/dsh-together/issues/new/choose">反馈与求助</a>
</p>

<p>
  <a href="https://www.npmjs.com/package/dsh-harness-together"><img src="https://img.shields.io/npm/v/dsh-harness-together?style=flat-square&color=6366f1&label=npm" alt="npm version" /></a>
  <img src="https://img.shields.io/badge/DeepSeek%20Harness-Plugin-6366f1?style=flat-square" alt="DeepSeek Harness 插件" />
  <img src="https://img.shields.io/badge/Native%20Agents-10%20Engines-10b981?style=flat-square" alt="10 大原生智能体引擎" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=flat-square" alt="MIT 许可" /></a>
</p>

<br />

<img src="assets/working-harnesses.gif" alt="原生引擎专属工作动效轮播展示（跳动、旋转、呼吸）" width="92%" />

<br />
<br />

<img src="assets/demo-handoff.gif" alt="DSH Together 实录演示：在 DeepSeek Harness Desktop 同一条对话中切换引擎接力协作" width="100%" />

</div>

<br />

<a id="news"></a>

## 📢 最新动态

<table>
  <tr>
    <td width="64%" valign="top">
      <details open>
        <summary><strong>2026-12-18 · <a href="https://github.com/shkzhang/dsh-together/releases/tag/v0.1.20"><code>v0.1.20</code></a> · 新增 Kimi Code，修复手动修改引擎路径不生效的问题</strong></summary>
        <p><strong><a href="docs/README.zh.md#kimi-code">Kimi Code</a>（<a href="https://github.com/shkzhang/dsh-together/issues/6">#6</a>）</strong>：在「快速接入」检测或安装 <code>kimi</code>，在 CLI 中登录后，通过模型选择器或 <code>/harness kimi</code> 切换。Kimi 能接收当前对话的上下文，切回来时续接原生会话。你可以在 DSH 中审批工具请求；作为团队成员使用时，需在成员设置中明确选择「自动审批」。</p>
        <ul>
          <li><strong>模型信息</strong>：选择前就能查看 CLI 提供的上下文容量、输入能力和思考档位。固定开启思考的模型显示「始终思考」。</li>
          <li><strong>路径检测（<a href="https://github.com/shkzhang/dsh-together/issues/7">#7</a>）</strong>：编辑路径后点「检测并刷新」即可保存并检测新程序，新连接无需重启。Windows 上的 Antigravity 请选择 <code>agy.exe</code>，不要选择桌面程序 <code>Antigravity.exe</code>。</li>
          <li><strong>慢速下载</strong>：安装超过五分钟时，保持面板打开即可继续查看结果，无需重复下载。</li>
        </ul>
      </details>
      <hr />
      <details open>
        <summary><strong>2026-12-18 · <a href="https://github.com/shkzhang/dsh-together/releases/tag/v0.1.19"><code>v0.1.19</code></a> · 新增智能界面、快速接入引擎与工具审批修复</strong></summary>
        <p><strong>智能界面（<a href="https://www.npmjs.com/package/@harness-together/intelligent-ui"><code>@harness-together/intelligent-ui</code></a>）</strong>让你直接在回答里看图表、读 SVG 示意图，还能用滑块和按钮操作 OpenUI 或交互式 HTML。</p>
        <p>在<strong>设置 → 智能体引擎 → 扩展功能</strong>中安装并启用「智能界面」，然后试着问：</p>
        <blockquote><p>每月预算 1 万元，固定开支占 40%。请用环形图展示预算分配，给我一个滑块调整储蓄比例，实时显示还剩多少钱可以自由支配。</p></blockquote>
        <p>启用后，Together 会向外部引擎共享绘图提示和工具。查看回答自带的图表无需额外模型；为已有回答自动生成界面默认关闭。已安装旧版 GenUI 的用户请先停用旧版。</p>
        <ul>
          <li><strong>快速接入</strong>：在「智能体引擎 → 常规 → 使用向导」中检测已有组件，或确认版本后安装。下载时可查看进度、诊断各个来源并设置代理。新安装不再捆绑 Codex；兼容模式可按需准备固定版本。需要登录时，请在官方工具中完成，再回到向导重新检测。</li>
          <li><strong>可选扩展</strong>：除了智能界面，还可以按需安装侧边对话、智能标题和增强目标。</li>
          <li><strong>工具审批</strong>：修复 DSH 0.3 预设中的 <code>read</code>、<code>bash</code> 等原生工具被误判为第三方工具的问题。原生工具继续遵循宿主策略，同名覆盖和未分类的第三方工具仍需审查。感谢 <a href="https://github.com/sudomarcma">@sudomarcma</a> 提交 <a href="https://github.com/shkzhang/dsh-together/pull/5">PR #5</a>。</li>
        </ul>
        <p><a href="https://github.com/shkzhang/dsh-together/issues/new/choose">反馈问题、提出建议或获取帮助</a>。请先选择类别，用中文或英文填写，并移除日志和截图中的敏感信息。</p>
      </details>
      <hr />
      <details>
        <summary><strong>2026-12-16 · <code>v0.1.18</code></strong> · <strong>扩展功能上新「增强目标」与「智能标题」+ 富文本配图介绍</strong></summary>
        <p>前往 <strong>设置 → 智能体引擎 → 扩展功能</strong> 即可查看各扩展的<strong>富文本图文介绍</strong>（支持配图切换与放大预览）并一键安装或管理：</p>
        <ul>
          <li><strong>增强目标（<code>@harness-together/goal-plus</code>）</strong>：在原生 <code>/goal</code> 之外提供独立的 <code>/goal-plus</code>（<code>/增强目标</code>）自主模式。存在运行中的后台任务时<strong>自动让位等待且默认不消耗轮次</strong>；支持配置<strong>停止条件与独立隐藏验收助手</strong>（可选 DSH 原生或 Together 外置 Harness 模型，支持「提交完成时」或「每轮结束」触发，未通过自动携具体反馈唤醒主会话修复）；启用后自动向 Together 外置引擎注入增强目标工具，无需手动勾选。</li>
          <li><strong>智能标题（<code>@harness-together/smart-titles</code>）</strong>：一次辅助模型请求同步产出<strong>简明会话标题、可检索摘要描述与 24×24 单色 SVG 侧边栏图标</strong>（可按需关闭图标并自动精简提示词）；重命名弹窗自动给出 3 个不同视角的候选标题与图标预览；支持统一内嵌设置子视图实时调整模型、触发时机与提示词，原生兼容外置 Harness 对话。</li>
          <li><strong>扩展能力与兼容升级</strong>：主插件新增面向扩展的<strong>「始终可用工具」动态注册接口</strong>，统一扩展设置子视图，并修复首次安装扩展偶发回滚与 DSH <code>0.3.0-rc.x</code> 团队成员兼容问题。已在 <strong>macOS 与 Windows</strong> 双平台实测通过 <strong>DSH <code>0.2.2-rc.5</code> – <code>0.3.0-rc.3</code></strong>。</li>
        </ul>
      </details>
      <hr />
      <details>
        <summary><strong>2026-12-15 · <code>v0.1.13</code></strong> · <strong>扩展功能上线，首发「侧边对话」插件</strong></summary>
        <p>为了保持主插件轻量化、让可选能力按需解耦，新增 <strong>扩展功能</strong> 管理页（前往 <strong>设置 → 智能体引擎 → 扩展功能</strong> 即可一键安装、启用或停用官方扩展）。首批上线 <strong>「侧边对话（Side Chat）」</strong> 插件：可在主对话右侧随时开启伴随式侧边聊天，用来讨论想法、拆解任务或规划下一步，既可按需参考主对话进展，又不打断主对话节奏。</p>
      </details>
      <details>
        <summary><strong>2026-12-15 · <code>v0.1.13</code> – <code>v0.1.15</code></strong> · <strong>新增插件内自动检查与一键更新</strong></summary>
        <p>在 <strong>设置 → 智能体引擎</strong> 顶部新增更新检查与一键升级入口，能够更快发现并拉取最新版本，减少等待 DSH 默认更新源缓存刷新带来的延迟。</p>
      </details>
      <details>
        <summary><strong>2026-12-11 · <code>v0.1.10</code></strong> · <strong>新增模型收藏夹 &amp; 接入 DSH 官方智能体团队协作</strong></summary>
        <p>模型选择器新增 <strong>收藏夹</strong>，可将常用的跨引擎模型一键置顶收藏；同时正式接入 DSH 官方的 <strong>「官方智能体团队协作」</strong> 功能与界面（可在 <strong>设置 → 智能体引擎 → 团队成员 → 官方智能体团队协作</strong> 中选择 <strong>「启用」</strong> 自动开启，或选 <strong>「手动」</strong> 在模型选择器中按对话开关）。</p>
      </details>
    </td>
    <td width="36%" valign="top" align="center">
      <img src="assets/news-intelligent-ui-zh.png" alt="智能界面预算分配示例：月预算 1 万元，固定开支 40%，储蓄 35%，可自由支配 2500 元" width="100%" />
      <p align="center"><sub><strong>智能界面 · 预算分配</strong><br />在扩展示例中拖动滑块，查看可支配金额如何变化</sub></p>
      <br />
      <img src="assets/news-goal-plus.png" alt="增强目标（Goal Plus）扩展富文本图文介绍预览：后台任务自动让位与独立停止条件验收助手" width="100%" />
      <p align="center"><sub><strong>「增强目标」与扩展图文介绍预览</strong><br />后台任务让位 + 跨 Harness 独立验收助手</sub></p>
      <br />
      <img src="assets/news-side-chat.png" alt="侧边对话（Side Chat）扩展界面预览：在主对话旁伴随式讨论想法与拆解计划" width="100%" />
      <p align="center"><sub><strong>「侧边对话」扩展预览</strong><br />伴随主对话随时讨论想法、拆解问题与规划下一步</sub></p>
    </td>
  </tr>
</table>

<br />

## 核心特色

<table>
  <tr>
    <td width="50%" valign="top">
      <h3>🌐 一处调度所有智能体，共享 DSH 生态</h3>
      <p>在熟悉的 DeepSeek Harness 桌面端统一驾驭 <strong>10 大原生编程智能体</strong>。一键把 DSH 的插件、工具与技能共享给外部引擎，同时 100% 保留各家原生运行时、账号订阅、Hooks 与 MCP。</p>
    </td>
    <td width="50%" valign="top">
      <h3>🔗 多智能体无缝接力，上下文不断线</h3>
      <p>同一条对话随时换引擎——<strong>DeepSeek 定方案 → Codex 改代码跑测试 → Claude Code 做审查</strong>。智能交接摘要与跨引擎共享笔记自动接棒，每条回复独立保留引擎与模型徽标。</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <h3>🛡️ 统一权限边界与 AI 自动审批</h3>
      <p>一套安全策略管住全部引擎：高风险操作集中审批把关，常规读写、构建与测试由 AI 审查员自动放行，彻底告别不同终端里反复弹出的确认框。</p>
    </td>
    <td width="50%" valign="top">
      <h3>👥 跨引擎智能体团队协作</h3>
      <p>把不同引擎的最强模型配置成可复用职务（如 Codex 代码审稿、Claude 架构设计、DeepSeek 极速检索），主代理可跨 Harness 委派任务、多引擎协同推进。</p>
    </td>
  </tr>
</table>

<br />

## 支持的 10 大原生引擎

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

[Kimi Code 接入指南](docs/README.zh.md#kimi-code)：在「快速接入」检测或安装 `kimi`，在 CLI 中登录后，从模型选择器切换，或输入 `/harness kimi`。

---

## 界面亮点聚焦

### 1. 10 引擎统一选择器、侧边模型信息卡与悬停套餐额度
点开输入框右下角的统一选择器（或输入 `/harness`），即可在一处切换 10 大引擎、模型与思考深度；悬停任意模型自动弹出**侧边模型信息卡**（支持**综合 / 编程 / Agent / 文本**四类榜单排名与当前引擎内相对成本对比），移至底部额度环还能查看多窗口剩余百分比与精确重置日期。

<p align="center">
  <img src="assets/demo-picker-tour.gif" alt="原生引擎与侧边模型能力/相对成本信息卡巡礼演示" width="96%" />
</p>

<table>
  <tr>
    <td width="58%" valign="top">
      <img src="assets/focus-model-picker.png" alt="聚焦展示：GPT-6.2-Sol 侧边模型信息卡与 引擎统一选择器" width="100%" />
      <p align="center"><strong>10 引擎选择器与侧边模型信息卡</strong><br /><sub>同屏查看上下文窗口、四维能力榜单排名、相对成本与思考深度。</sub></p>
    </td>
    <td width="42%" valign="top">
      <img src="assets/focus-picker-quota.png" alt="聚焦展示：底部套餐额度环与悬停多窗口重置时间浮层" width="100%" />
      <p align="center"><strong>实时套餐额度与悬停重置明细</strong><br /><sub>悬停查看 5h / 7d 多池剩余额度进度条与精确重置日期。</sub></p>
    </td>
  </tr>
</table>

### 2. 同一条对话里的多引擎接力
Codex 完成源码修改并跑通 `npm test`，紧接着切回 DSH 在原对话无缝承接上下文、总结改动并更新文档——改动卡片、工具轨迹与各引擎徽标清晰留在同一时间线。

<p align="center">
  <img src="assets/focus-handoff-relay.png" alt="聚焦展示：Codex 改动文件卡片与 DSH 无缝接力总结" width="80%" />
</p>

### 3. AI 自动审批：风险评估透明、常规操作秒放行
内置 AI 审批审查员结合上下文判断工具调用影响：低风险命令自动批准并写明判断理由，高风险操作集中拦截提示。

<p align="center">
  <img src="assets/focus-auto-approve.png" alt="聚焦展示：AI 自动审批风险评估与批准理由" width="86%" />
</p>

### 4. 跨引擎智能体团队编排 & 外部子代理树兼容映射
既可以把 Claude Code、DSH、Codex 配置成可复用的跨引擎团队职务按需委派，也能自动将外部 Harness 原生派生的子代理与后台监控任务直接映射进 DSH 的任务管理树与后台任务栏。

<table>
  <tr>
    <td width="54%" valign="top">
      <img src="assets/focus-team-members.png" alt="聚焦展示：跨引擎智能体团队成员配置" width="100%" />
      <p align="center"><strong>跨引擎预设团队成员</strong><br /><sub>自由组合 Claude Code、DSH、Codex 专家职务、权限与并发上限。</sub></p>
    </td>
    <td width="46%" valign="top">
      <img src="assets/focus-subagent-tree.png" alt="聚焦展示：各 Harness 的原生子代理兼容映射显示为 DSH 任务管理树与后台任务" width="100%" />
      <p align="center"><strong>外部子代理映射为 DSH 任务树</strong><br /><sub>实时可视化追踪外部引擎子代理调用拓扑与后台任务耗时。</sub></p>
    </td>
  </tr>
</table>

### 5. 原生外观动效、引擎排序与 DSH 工具共享

智能体引擎设置页的标签和面板切换遵循 Style Plus 的动效偏好，未指定时跟随系统。启用「减少动态效果」会立即停止切换动画，不影响提示词草稿。

<table>
  <tr>
    <td width="34%" valign="top">
      <img src="assets/focus-appearance.png" alt="聚焦展示：额度样式、选择器布局与工作中 Logo 动效定制" width="100%" />
      <p align="center"><strong>外观、图表与工作动效</strong><br /><sub>自定义额度环/进度条、模型卡样式与跳动/旋转/呼吸动效。</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/focus-settings-engines.png" alt="聚焦展示：引擎启停与拖拽排序设置" width="100%" />
      <p align="center"><strong>引擎管理与拖拽排序</strong><br /><sub>一键启停 10 大引擎，拖拽调整展示顺序。</sub></p>
    </td>
    <td width="33%" valign="top">
      <img src="assets/focus-handoff-tools.png" alt="聚焦展示：交接策略与 DSH 工具共享目录" width="100%" />
      <p align="center"><strong>交接策略与工具共享</strong><br /><sub>支持自动/摘要/共享笔记交接，按需向外部引擎开放 DSH 工具。</sub></p>
    </td>
  </tr>
</table>

---

## 极简上手

完整功能要求 DSH `0.2.2-rc.5` 或兼容版本。Tools 服务可选；旧 Tools 缺少准入 API 时，普通外部对话仍可继续，但不开放注册表工具。详见[版本兼容说明](docs/README.zh.md#install)。

### 第一步：安装插件

**方式一：桌面端安装（推荐）**

打开 **DeepSeek Harness Desktop → 插件 → 添加插件**，输入包名 `dsh-harness-together` 安装并启用（如提示重启，重新打开 Desktop 即可）。

**方式二：已使用 DSH 命令行的用户**

```sh
dsh plugin add dsh-harness-together
# 如需指定 Profile（例如 web）：
dsh plugin --profile web add dsh-harness-together
```

### 第二步：接入一个引擎

1. 打开 **设置 → 智能体引擎 → 常规 → 使用向导 → 快速接入**，选择一张引擎卡片。已有组件可直接点击 **检测并刷新**。Claude Code 默认使用 SDK 配套版，ZCode 使用单独安装的桌面应用。
2. 缺少组件时，点击 **自动准备组件**，核对渠道和版本后 **确认安装**。Windows 和 macOS 会自动匹配平台包，无需先安装 Node.js、npm 或打开终端。Claude Code 如需独立安装，先选择 **Together 托管版**。
3. 如需登录，在对应的官方应用或工具中完成；Codex、Claude Code 也可用 [CC Switch](https://ccswitch.io) 配置供应商。返回点击 **检测并刷新**。若显示「组件已下载，等待外部配置」，点击 **重新检测并启用** 即可，无需再次下载。

组件验证不代表账号可用。Together 不代为登录。Windows 若只找到 `.cmd` 或 `.bat` 启动脚本，请选原生 `.exe` 或使用托管版。下载慢时可在向导中查看进度和速度，打开 **网络诊断** 分别检查各个来源；[下载源、代理和平台限制](docs/README.zh.md#install)见使用手册。

可选的独立插件 `dsh-cc-switch` 在 **设置 → CC Switch** 中切换宿主机的 Codex 或 Claude Code 直连配置，影响所有共用该配置的对话。Together 不依赖它。切换时若对应引擎有任务、待续接输出或探测，Together 会拒绝切换；空闲时会释放旧连接并清除该引擎的模型和额度缓存。在 CC Switch 中直接切换不会中断旧任务；插件联动时，Together 在下一次原生任务或模型查询前核对当前配置，变化后先释放旧连接。其他宿主进程和外部终端需要单独检查。

在 **设置 → 智能体引擎 → 扩展功能** 管理侧边对话、智能标题、增强目标和智能界面。扩展均为可选项。可选择可信本地目录或检查并确认注册表中的包，安装后手动启用。仅注册表安装且 DSH 标为可更新的插件支持稳定版更新；本地链接请更新原目录。兼容的 `dsh-side-chat` 仅为已关联的侧边对话提供主对话记录。可在「交接与工具」关闭 `main_session_records`，也可在提示词设置中为指定引擎关闭 `side-chat:assistant`。

**智能界面** 的扩展设置与插件详情页共用配置。启用插件后，「提示词」中的 `intelligent-ui:openui` 自动勾选并标记为「随插件启用」，不能单独关闭。外部引擎收到短指引，可按需读取 `intelligent-ui` 技能。Together 自动共享 `artifact`、`genui_validate` 和可用时的 `genui_preview`。停用插件即撤销注册，不改写个人设置。自动生成界面仍默认关闭。其他扩展可通过 `federatedHarness.registerExtensionPrompt({ id, label, text, alwaysShared: true })` 和 `federatedHarness.registerAlwaysSharedTools(names)` 注册提示词和工具，并用 `ctx.effect` 管理两者的注销函数。

### 第三步：在对话中随时切换
像平时一样发起对话，想换引擎时点开右下角模型选择器（或输入 `/harness`），选好目标引擎与模型，在**同一条对话**里发送下一条消息即可接力。

---

## 集成方式与责任说明

DSH Together 是一个独立的开源 Harness 集成插件，通过第三方 Harness 提供的 CLI、SDK、App Server 或受支持的 ACP 等接口接入其原生运行时，而非重新实现第三方 Harness。

本项目主要负责跨 Harness 会话切换、上下文共享、事件适配及 DSH 统一交互界面。模型调用、身份验证、工具执行及权限审批等核心能力仍由对应的原生 Harness 提供和管理，并尽可能保留其原有执行机制与使用体验。

各第三方服务仍受其自身的服务条款、使用政策、订阅计划及额度限制约束。用户应遵守相关规定，并对自身使用行为负责。

本项目为独立社区项目，与所涉及的第三方 Harness 及服务提供商不存在官方隶属、合作或背书关系。相关产品名称及商标归其各自权利人所有。

---

## 支持与反馈

<div align="center">
  <a href="https://github.com/shkzhang/dsh-together">
    <img src="assets/star-cta.gif" alt="喜欢 DSH Together？点个 Star 支持一下！" width="86%" />
  </a>
</div>

---

## 更多资源

- 📖 **[完整使用与技术参考](docs/README.zh.md)** — 交接策略、共享笔记、跨引擎团队角色、AI 自动审批与架构说明
- 🌍 **[English README](README.en.md)** · **[Full English Reference](docs/README.md)**
- 📄 基于 **[MIT License](LICENSE)** 开源
