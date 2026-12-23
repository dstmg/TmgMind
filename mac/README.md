# TmgMind 2.9.2 · Mac 预览版

与 Windows 共用 React 和 SVG 编辑器、导图文件、电商工具及 AI 对话。本机窗口由 AppKit 与 WKWebView 提供。目标为 macOS 13 及以上，通用应用包含 arm64 与 x86_64。按[使用说明](使用说明.txt)打开。旧版 Windows 包和导图不受影响。

## 本地构建

在仓库根目录使用 Node.js 24、Python 3.10 及以上。依赖安装与编辑器构建沿用根目录 README。构建脚本只使用 Python 标准库。

在 Mac 上准备 Xcode Command Line Tools，安装项目依赖后运行 `npm run build:mac`。该命令使用本机 SDK 和 clang，为应用做临时签名并调用系统 codesign 严格验证，启动独立的非持久化窗口，检查首屏节点与两个消息接口。原生启动检查需要图形会话。另运行 `node mac/chat-native.test.mjs` 检查 Foundation 模拟网络任务。

从 Windows 交叉构建时，先运行 `npm run build`，再运行以下命令。指定本机的 Zig 0.14.1 和 rcodesign 0.29.0。交叉编译使用小范围的接口声明与系统库名称，应用包中不分发 Apple SDK、编译器或浏览器。包内只含本项目编辑器、原生程序、图标与许可。

```powershell
python -X utf8 mac/package.py --zig zig.exe --rcodesign rcodesign.exe
python -X utf8 mac/verify.py
```

输出目录为 `交付/Mac-2.9.2-预览版`。ZIP 保留 Unix 可执行位，单文件 HTML 另放，供受限设备在 Chrome 或 Edge 中使用。验收脚本比对可执行文件的架构、链接项、最低系统版本、临时签名中的代码页和包资源摘要。未使用 Developer ID 证书，不含 CMS 身份签名，未提交苹果公证。请保留系统安全设置。参见 [Apple 对外部应用的说明](https://support.apple.com/zh-cn/102445)。

## 离线验证

- 使用 `npm test` 复测共用编辑器。运行 `npm run test:mac` 前先打包，准备 Chrome 和与项目 Playwright 匹配的 WebKit。通过环境变量 `TMG_TEST_WEBKIT=1` 可让快捷键测试也跑 WebKit。
- `mac/preview.test.mjs` 直接解压交付 ZIP 中的 HTML，并在隔离 WebKit 中用模拟的系统保存面板和模型回复检查编辑、重新打开、导出、XMind 回读、AI 对话和推广表格。测试不使用真实店铺或 API Key。
- `mac/files.test.mjs` 测试多段写入、取消、重试、文件名和并发。原生保存目标由 NSSavePanel 决定，最后校验长度再原子写入。渲染进程无法指定写入路径。大图栅格导出兼顾 WebKit 画布大小，系统不能编码 WebP 时使用正确后缀的 PNG。
- 预览版在 Windows 上完成交叉构建和受控验证。Mac 真机仍需检查解压启动、中文输入、快捷键、拖动、系统打开及保存面板、实际触控板、重启后恢复和对接真实模型。可在 Mac 上用系统 codesign 验证解压出的交付包，再用 `TmgMind.app/Contents/MacOS/TmgMind --smoke` 检查该包的 WebKit 启动，成功后进程退出。

## 文件和权限

页面只加载应用内的 editor.html，两个原生接口限制应用主窗口的本地页面。模型请求使用临时 URLSession，禁止跟随重定向，限定地址、请求和响应大小。未启动本地 HTTP 服务。日常编辑可离线完成，模型请求由使用者主动发起。正式使用请将重要导图另存为 .tmg.json，Windows 与 Mac 的本地缓存和字体库各自独立。
