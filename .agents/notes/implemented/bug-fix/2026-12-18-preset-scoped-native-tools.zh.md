# Agent Note：为预设作用域里的宿主工具保留原生豁免

Status: implemented

[English](2026-12-18-preset-scoped-native-tools.md) | 中文

## 问题

在 DSH 0.3 的 Web 与 Desktop 上，会话选中原版 `danger-full-access` 预设时，宿主自带工具的每次调用都以 `Error: This session cannot request approval.` 失败；同一个会话切到 `workspace-write` + `ask` 后，`read`、`glob`、`skill`、`bash` 又全部弹出审批。

门控只在无作用域视图提供定义时才把工具当作宿主管控：`ctx.tools.get(name)` 必须返回定义，并且 Agent 视图要解析出同一个对象。而 DSH 0.3 把一个 Agent 的工具组合在它所运行的预设作用域里，无作用域视图根本不提供它们。于是每个内置工具都被读成未分类的插件工具，进入强制审查，`AutoApproveReviewer.authorize()` 又因为该预设的审批策略是 `never` 而直接拒绝。

## 决定

按调用实际运行的定义来分类。门控读取 `exec.definition`（缺失时回退到 `ctx.tools.get(name, agent)`），当全局视图或 Agent 的任一祖先作用域——`scopeChainOf(agent)` 去掉 Agent 自身那一层——解析出同一个定义对象时，才视为宿主管控。Agent 自身层里的同名注册，以及名字不属于宿主管控的工具，仍然是未分类工具，保留强制审查与精确授权要求。查询抛错不再让调用失败，而是让该调用保持未分类。`@deepseek-ai/dsh-scope` 成为 peer 依赖，插件的测试里本就在用它。

## 影响

组合 Agent 的预设就是它的宿主组合，因此预设在宿主管控名字下注册的工具保留豁免。主动审查、`mcp__` 前缀门控、网络门控与审查员路径都不变：变的只是宿主管控名字的分类方式。

## 验证

针对已安装的 DSH 0.3.0-rc.3 `dsh-tools` 与 `dsh-scope` 的独立脚本确认：注册在预设作用域的 `read` 在旧规则下被判未分类、在新规则下判为宿主管控；该工具在 Agent 自身作用域的同名替换，以及预设里的第三方工具，仍然未分类；全局注册的工具行为不变；并且在提供缓存副本的执行宿主注册表之后，两项结论依然成立。仓库自带测试套件没有在此处运行：它的开发依赖链接到 DSH 单体仓库，而这份检出并不包含它。
