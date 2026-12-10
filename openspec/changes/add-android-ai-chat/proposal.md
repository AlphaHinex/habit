## Why

需要在 `fftq/AI/` 下构建一个面向 Android WebView 嵌入的纯 Vanilla JS AI 对话界面：支持文字与摄像头拍摄图片（唯一图片输入方式）发送，可配置 OpenAI Chat Completions 兼容接口，响应 Markdown 渲染；同时用 IndexedDB 本地留存完整对话历史（含图片）供监管与后续导出。不再依赖 GitHub 上传。当前缺少该能力，无法在受控 App 环境中轻量使用 AI 对话。

## What Changes

- 在 `fftq/AI/` 下新建单页应用（index.html + app.js + style.css），纯 Vanilla JS 实现，无框架依赖，浏览器与 WebView 双环境可用
- 支持文字与摄像头拍摄图片（`<input type="file" accept="image/*" capture="environment">`）混合输入，图片转 base64 发送；无文件选择/拖拽/粘贴路径
- 提供应用内设置面板，手填并保存 AI endpoint、API key、model 等配置（localStorage）
- 调用 OpenAI Chat Completions 兼容协议，响应 Markdown 渲染（文本、代码块、图片、表格等）
- 支持**新建会话**与在会话间**切换查看**（页面保留历史）
- 对话历史（时间戳 + 文字 + 图片）写入 IndexedDB 本地留存，支持监管查阅
- **不提供**直接删除单个会话/对话内容的 UI；清理一周前会话仅通过一条**内置特殊指令**触发
- 支持将历史对话导出为 Markdown 文档、导出图片文件，供监管方获取
- 无 GitHub 集成，无后端依赖，全部逻辑在前端完成

## Capabilities

### New Capabilities

- `ai-chat-ui`: AI 对话界面，支持文字/摄像头图片输入、可配置 AI 接口、Markdown 响应渲染、多轮对话上下文、会话切换
- `conversation-history`: 多会话本地留存（IndexedDB，含图片），支持新建/切换/监管查阅，内置特殊指令清理一周前会话，导出 md + 图片

### Modified Capabilities

（无）

## Impact

- 新增 `fftq/AI/` 目录下的前端文件（HTML/JS/CSS）
- 新增对 OpenAI 兼容 API 的外部依赖
- 无后端服务依赖
- 不影响仓库中现有其他目录与文件
- 嵌入 Android App 时，宿主 WebView 需允许文件系统访问与 IndexedDB；`<input capture>` 调起系统相机需要 WebView/系统权限支持
