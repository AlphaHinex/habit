## Context

fftq/AI/ 目录需从零构建一个纯 Vanilla JS 单页应用，同时满足**浏览器直接使用与调试**和 **Android WebView 嵌入**。约束：无框架、无构建步骤、无后端；图片仅能经摄像头拍摄；配置由应用内面板手填；对话历史本地留存于 IndexedDB（含图片）；支持新建/切换会话，无删除 UI；清理一周前会话仅通过内置特殊指令。参考 proposal.md - Why。

## Goals / Non-Goals

**Goals:**
- 极少文件（index.html + app.js + style.css）即可运行，浏览器直接打开可用与调试
- 同一套代码满足 Android WebView 嵌入（input capture 相机、IndexedDB、download 导出在双环境可用）
- 图片输入仅限 input capture 调起系统相机（无文件选择/拖拽/粘贴）
- 设置面板手填并持久化 AI endpoint/key/model（localStorage）
- 支持新建会话、会话列表切换，历史按会话存储
- **无删除会话/消息 UI**；清理一周前会话仅通过一条内置特殊指令（如输入“/cleanup”）触发
- 对话历史写入 IndexedDB（文本 + 图片 Blob/base64），刷新后恢复
- 导出 Markdown 文档与图片文件

**Non-Goals:**
- 不实现 GitHub/后端/服务端代理
- 不实现用户删除单个会话/消息的 UI
- 不做移动端响应式深度优化（适配 WebView 视口即可）
- 不实现复杂重试队列（简单重试）

## Decisions

### 1. 纯 Vanilla JS 单页结构
- 选择：index.html + app.js + style.css，CDN 引入 marked.js、highlight.js
- 原因：零构建、浏览器直接打开即可调试、便于 App 打包静态资源
- 备选：ES Module 分文件（但单文件更轻量）

### 2. 摄像头图片输入
- 选择：单个 <input type="file" accept="image/*" capture="environment" id="cameraInput">，点击调起系统相机
- 原因：纯 Web 标准，浏览器与 WebView 均可用
- 备选：JSBridge 调原生相机（需宿主配合，已弃）

### 3. 图片数据格式
- 选择：FileReader 转 base64 Data URL 用于发送；Blob 存入 IndexedDB 用于历史与导出
- 原因：base64 满足 OpenAI vision 格式；Blob 便于原样导出

### 4. 配置管理（设置面板）
- 选择：设置面板手填 endpoint/apiKey/model/temperature/maxTokens/streaming/contextTurns，保存 localStorage（aiChatConfig）
- 原因：无 config.json 打包风险；用户可即时改
- 注意：API key 明文存 localStorage，UI 提示风险

### 5. 会话与历史存储（IndexedDB）
- 选择：IndexedDB 库 aiChatHistory，两个 object store：
  - `sessions`：{ id, createdAt, lastActivityAt, title }
  - `messages`：{ id(auto), sessionId, role, timestamp, text, imageBlob, imageUrl }
- 会话 ID 生成：时间戳 + 随机数；标题取首条消息前 20 字
- 原因：可存二进制、查询灵活；按 sessionId 隔离会话

### 6. 会话管理（新建/切换，无删除）
- 选择：顶栏提供“新建会话”按钮；侧边/下拉列出会话，点击切换。无删除按钮。
- 原因：满足监管要求——保留全部历史，不允许用户手动删除

### 7. 清理一周前会话（特殊指令）
- 选择：用户在输入框发送特殊指令 `/cleanup`（不发送到 AI），前端拦截并删除 lastActivityAt 早于 7 天的所有会话及其消息，返回“已清理 N 个会话”
- 原因：唯一删除入口，用户可见操作，监管可预期
- 备选：JSBridge 调用原生清理（需宿主配合，已弃）

### 8. 导出机制
- 选择：Blob + URL.createObjectURL + <a download>；浏览器直接下载；WebView 需宿主实现 WebChromeClient 下载处理
- 导出内容：按会话导出 md（含时间戳/角色/文本/图片引用）+ 图片文件；或导出全部历史
- 风险：纯 WebView 未处理下载时不可用 → 文档说明宿主要求

### 9. 消息历史管理（对话上下文）
- 选择：内存维护当前会话消息数组，发送时携带最近 N 轮（可配置）
- 原因：符合 OpenAI API；控制 token 成本

## Risks / Trade-offs

- API key 明文存 localStorage → UI 明确提示风险，建议 App 侧配置私有代理 endpoint
- 图片 base64 入对话上下文 → 限制单张/会话图片数与压缩，避免 token 超限
- 导出在 WebView 依赖宿主 WebChromeClient → 文档说明宿主需实现下载处理
- 摄像头 input capture 在部分旧 WebView 行为不一致 → 建议 Android 5.0+，文档标注
- 历史无限增长 → 仅特殊指令清理一周前，无其他删除入口，监管方需定期使用该指令
- 浏览器与 WebView 相机行为差异 → 浏览器桌面无摄像头时会退化为文件选择器，这是标准 HTML 行为

## Open Questions

- 特殊指令内容是否固定为 `/cleanup`？（当前设计固定，文档中说明；如需可配置再改）
- 清理时“一周前”按最后活动时间（lastActivityAt）判断，是否合适？（当前按此）
- 导出图片时是否同时导出 md 与图片目录？（当前设计同时生成）
