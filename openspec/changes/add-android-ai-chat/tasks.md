## 1. 项目结构与基础骨架

- [x] 1.1 创建 fftq/AI/index.html 基础骨架（引入 marked.js、highlight.js CDN，加载 style.css 与 app.js，包含对话区、输入区、相机 input、新建会话、会话列表、设置入口），并用浏览器直接打开验证页面渲染正常
- [x] 1.2 创建 fftq/AI/style.css，实现浏览器/WebView 视口基础布局（对话区可滚动、底部输入区、顶栏），并验证布局无明显错位
- [x] 1.3 创建 fftq/AI/app.js 空入口，初始化 IndexedDB 连接（库 aiChatHistory，object stores：sessions、messages），并验证页面加载后无 JS 报错且两个 store 被创建

## 2. 摄像头图片输入

- [x] 2.1 在输入区放置 <input type="file" accept="image/*" capture="environment">，点击调起系统相机拍摄一张图片，并验证图片被读入页面预览
- [x] 2.2 实现 FileReader 将拍摄图片转 base64 Data URL，并验证预览与发送用 base64 一致
- [x] 2.3 在输入区展示已拍图片缩略图与移除按钮，并验证移除后不再附带该图片

## 3. 设置面板与配置

- [x] 3.1 创建设置面板 UI（字段：endpoint、apiKey、model、temperature、maxTokens、streaming、上下文轮次），并验证面板可打开/关闭
- [x] 3.2 实现配置保存至 localStorage（aiChatConfig），页面加载时回填，并验证修改保存后重新打开面板显示新值
- [x] 3.3 实现设置面板中的字段校验（endpoint 必填、apiKey 必填、model 必填），并验证缺失时禁用发送并提示

## 4. 会话管理（新建/切换，无删除）

- [x] 4.1 实现“新建会话”功能：创建会话（id、createdAt、lastActivityAt、title）并存入 IndexedDB，成为当前会话，并验证新会话空白可开始对话
- [x] 4.2 实现会话列表（列出全部会话，显示标题与最后活动时间），点击切换为当前会话并渲染其消息，并验证切换后历史保留
- [x] 4.3 确认界面上无删除会话/消息的 UI，并验证代码与界面上均无删除入口
- [x] 4.4 实现内置特殊指令 /cleanup：发送时拦截，删除 lastActivityAt 早于 7 天的全部会话及其消息，返回“已清理 N 个会话”，并验证旧会话被删、近 7 天会话保留

## 5. AI 调用与对话上下文

- [x] 5.1 实现 sendChat()：从配置读取 endpoint/key/model，组装 OpenAI Chat Completions 请求（含当前会话最近 N 轮上下文、system prompt），调用 API，并验证请求体结构与 OpenAI API 文档一致
- [x] 5.2 实现图片附件转 OpenAI image_url content part，并验证含图片消息的请求体格式正确
- [x] 5.3 实现响应解析（JSON 或 SSE 流），提取 assistant 文本并显示，并验证回复正确渲染在对话区
- [x] 5.4 实现流式输出（streaming 开关）与增量渲染，并验证开关开/关两种模式下回复均正确显示
- [x] 5.5 实现错误处理（网络错误、4xx/5xx、无配置）展示用户友好提示，并验证错误场景界面有提示

## 6. Markdown 渲染

- [x] 6.1 用 marked.js 渲染回复中的 Markdown 文本、列表、表格、链接，并验证渲染结果正确
- [x] 6.2 实现代码块高亮（highlight.js）与一键复制，并验证代码块渲染与复制可用
- [x] 6.3 渲染 Markdown 中图片（![alt](url)）为 inline 图片，并验证图片显示

## 7. 对话历史存储与查阅

- [x] 7.1 实现消息写入 IndexedDB（role、timestamp、text、imageBlob、sessionId），并验证每次发送/回复均写入
- [x] 7.2 实现页面加载时恢复当前会话并渲染，并验证刷新/重启后历史可见
- [x] 7.3 实现历史列表视图（按会话列出，点击载入对应消息），并验证可浏览多会话历史

## 8. 导出

- [x] 8.1 实现导出 Markdown（含时间戳、角色、文本、图片引用）通过 Blob + a download，在浏览器环境验证文件生成内容正确
- [x] 8.2 实现导出图片文件（Blob）通过 a download，并验证图片文件可下载/打开
- [x] 8.3 在导出入口处理“无历史”场景，验证提示“无可导出内容”且不生成空文件

## 9. 集成与双环境验证

- [x] 9.1 端到端测试：新建会话 → 拍图+文字发送 → AI 回复渲染 → IndexedDB 留存 → 切换会话 → 导出 md/图片 → /cleanup 清理旧会话，全流程无错误
- [x] 9.2 验证浏览器环境无摄像头时 input capture 退化为文件选择器的行为符合标准 HTML 规范
- [x] 9.3 验证无配置/无效 endpoint 场景行为符合 spec 错误处理要求，并在设置中禁用发送并提示
