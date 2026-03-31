# input-form-auto-fill-agent
功能概述

- 自动识别页面上的所有输入控件：包括 input、textarea、select，以及基于 contenteditable/role="textbox"/"combobox" 的“伪输入框”
- 全页面扫描：遍历主文档、iframe（所有 frame）、以及可访问的 Shadow DOM（open）节点
- 动态键值建模：为每个控件生成稳定 key（优先级 name > id > autocomplete > label > placeholder > selector），用于跨会话/跨页面匹配
- 一键填充：根据保存的配置（key → value）批量写入表单，并正确触发 input/change 事件；支持 checkbox、radio、select 的专有行为
- 多配置管理：在弹窗中创建、编辑、删除配置，通过 chrome.storage.sync 持久化
使用方式

- 在目标页面打开扩展弹窗
  - 点击“扫描”收集当前页面所有可编辑控件并展示
  - 点击“新建/编辑”基于扫描结果为每个 key 填写要注入的值并保存
  - 选择配置后点击“填充”，表单自动写入
架构与模块

- 内容脚本（DOM 层）：负责扫描与填充，不包含业务状态
  - 文件： detector.ts
- 后台脚本（业务中枢）：统一路由 scan/fill、跨 frame 广播、管理存储
  - 文件： background.ts
- 弹窗 UI（交互层）：配置管理、触发扫描与填充、结果预览
  - 文件： popup.tsx
- 类型与协议（契约层）：定义 DetectedField、Profile、消息结构，保证模块解耦
  - 文件： types.ts
核心能力细节

- 扫描覆盖
  - input/textarea/select；contenteditable 与常见 ARIA 输入角色
  - 递归遍历 open ShadowRoot；跨 frame 收集并去重
- 填充策略
  - text/textarea：直接赋值并分发事件
  - checkbox：根据布尔/值匹配设置 checked
  - radio：按同名分组选择匹配值
  - select：按 option 文本或 value 匹配
- 去耦与可扩展
  - UI ↔ 后台 ↔ 内容脚本只通过类型化消息通信
  - key 生成策略可按需扩展或自定义站点规则
权限与适用范围

- 权限：storage、tabs、activeTab、scripting、webNavigation；host_permissions 覆盖 http/https
- 不可注入页面（如 chrome://newtab）无法扫描；Google 等站点中大量控件为 contenteditable/ShadowDOM/iframe，当前实现已覆盖常见路径
适合场景

- 快速在不同网站上批量填充资料（个人/公司/测试数据）
- 动态表单或自定义组件较多的页面（例如 Google、部分企业后台）也能尽量识别输入控件