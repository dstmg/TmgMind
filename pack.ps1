#requires -Version 7.0
[CmdletBinding()]
param([switch]$RefreshIcons)

$ErrorActionPreference = 'Stop'

function Write-TmgMindIcons {
    Add-Type -AssemblyName System.Drawing
    $assetDir = Join-Path $PSScriptRoot 'assets'
    [void][IO.Directory]::CreateDirectory($assetDir)
    $sizes = @(16, 32, 48, 64, 128, 256)
    $images = foreach ($size in $sizes) {
        $bitmap = [Drawing.Bitmap]::new($size, $size)
        $graphics = [Drawing.Graphics]::FromImage($bitmap)
        $brush = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(40, 120, 248))
        $pen = [Drawing.Pen]::new([Drawing.Color]::White, 4)
        try {
            $graphics.SmoothingMode = 'AntiAlias'
            $graphics.PixelOffsetMode = 'Half'
            $graphics.Clear([Drawing.Color]::Transparent)
            $graphics.ScaleTransform($size / 64.0, $size / 64.0)
            $graphics.FillRectangle($brush, 1, 12, 62, 40)
            $graphics.FillRectangle($brush, 12, 1, 40, 62)
            foreach ($x in 1, 39) {
                foreach ($y in 1, 39) { $graphics.FillEllipse($brush, $x, $y, 24, 24) }
            }
            $graphics.DrawRectangle($pen, 12, 14, 19, 13)
            $graphics.DrawRectangle($pen, 33, 37, 19, 13)
            $graphics.DrawArc($pen, 20, 25, 18, 18, 90, 95)
            $graphics.DrawLine($pen, 29, 43, 33, 43)
            $file = Join-Path $assetDir "icon-$size.png"
            $bitmap.Save($file, [Drawing.Imaging.ImageFormat]::Png)
            [pscustomobject]@{ Size = $size; Bytes = [IO.File]::ReadAllBytes($file) }
        } finally {
            $graphics.Dispose()
            $bitmap.Dispose()
            $brush.Dispose()
            $pen.Dispose()
        }
    }
    # Windows ICO stores one PNG for each scale. The byte value 0 denotes 256 px.
    $writer = [IO.BinaryWriter]::new([IO.File]::Create((Join-Path $PSScriptRoot 'desktop/logo.ico')))
    try {
        $writer.Write([uint16]0)
        $writer.Write([uint16]1)
        $writer.Write([uint16]$images.Count)
        $offset = 6 + 16 * $images.Count
        foreach ($frame in $images) {
            $length = [byte]($frame.Size % 256)
            $writer.Write([byte[]]@($length, $length, 0, 0))
            $writer.Write([uint16]1)
            $writer.Write([uint16]32)
            $writer.Write([uint32]$frame.Bytes.Length)
            $writer.Write([uint32]$offset)
            $offset += $frame.Bytes.Length
        }
        foreach ($frame in $images) { $writer.Write([byte[]]$frame.Bytes) }
    } finally {
        $writer.Dispose()
    }
}

function Resolve-TmgWebViewPackage {
    [xml]$project = Get-Content -LiteralPath 'desktop/TmgMind2.csproj' -Raw
    $version = ($project.Project.ItemGroup.PackageReference | Where-Object Include -eq 'Microsoft.Web.WebView2').Version
    if (-not $version) { throw 'Missing Microsoft.Web.WebView2 package version' }
    $cache = Join-Path $PSScriptRoot '.dotnet/.nuget/packages'
    $package = Join-Path $cache "microsoft.web.webview2/$version"
    $files = @(
        'lib/net462/Microsoft.Web.WebView2.Core.dll',
        'lib/net462/Microsoft.Web.WebView2.WinForms.dll',
        'runtimes/win-x64/native/WebView2Loader.dll',
        'LICENSE.txt',
        'NOTICE.txt'
    )
    $missing = $files | Where-Object { -not (Test-Path -LiteralPath (Join-Path $package $_) -PathType Leaf) }
    if ($missing) {
        $sdk = Get-Command dotnet.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
        $dotnet = if ($sdk) { $sdk.Source } else { Join-Path $PSScriptRoot '../dotnet/dotnet.exe' }
        if (-not (Test-Path -LiteralPath $dotnet -PathType Leaf)) {
            throw 'Install .NET SDK 10 to restore Microsoft.Web.WebView2, or populate the .dotnet/.nuget/packages cache.'
        }
        & $dotnet restore desktop/TmgMind2.csproj --packages $cache | Out-Host
        if ($LASTEXITCODE) { throw 'WebView2 restore failed' }
    }
    foreach ($item in $files) {
        if (-not (Test-Path -LiteralPath (Join-Path $package $item) -PathType Leaf)) { throw "Missing WebView2 file $item" }
    }
    return $package
}

function Write-TmgReleaseArchive([string]$Folder, [string]$Archive, [string[]]$Files) {
    # Never include a map, screenshot or other file someone saved next to the executable.
    $folderName = Split-Path -Path $Folder -Leaf
    $compression = if ([Enum]::IsDefined([IO.Compression.CompressionLevel], "SmallestSize")) { [IO.Compression.CompressionLevel]::SmallestSize } else { [IO.Compression.CompressionLevel]::Optimal }
    $stream = [IO.File]::Create($Archive)
    try {
        $zip = [IO.Compression.ZipArchive]::new($stream, [IO.Compression.ZipArchiveMode]::Create)
        try {
            foreach ($file in $Files) {
                $src = Join-Path $Folder $file
                [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $src, "$folderName/$file", $compression)
            }
        } finally {
            $zip.Dispose()
        }
    } finally {
        $stream.Dispose()
    }
}

Push-Location -LiteralPath $PSScriptRoot
$oldHome = $env:DOTNET_CLI_HOME
try {
    if (-not $IsWindows) { throw 'Use Windows PowerShell 7 for desktop builds. npm run build produces the portable HTML on other platforms.' }
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) { throw 'The x64 .NET Framework C# compiler is required.' }
    $env:DOTNET_CLI_HOME = Join-Path $PSScriptRoot '.dotnet'
    $pkg = Resolve-TmgWebViewPackage
    $missingIcons = 16,32,48,64,128,256 | Where-Object { -not (Test-Path -LiteralPath "assets/icon-$_.png") }
    if ($RefreshIcons -or $missingIcons -or -not (Test-Path -LiteralPath 'desktop/logo.ico')) { Write-TmgMindIcons }
    npm run build
    if ($LASTEXITCODE) { throw 'Browser build failed' }

    $version = '2.9.2'
    $out = Join-Path $PSScriptRoot "交付/TmgMind-$version"
    [void][IO.Directory]::CreateDirectory($out)
    $core = 'Microsoft.Web.WebView2.Core.dll'
    $forms = 'Microsoft.Web.WebView2.WinForms.dll'
    $loader = 'WebView2Loader.dll'
    Copy-Item -LiteralPath "$pkg/lib/net462/$core", "$pkg/lib/net462/$forms", "$pkg/runtimes/win-x64/native/$loader" -Destination $out
    $arguments = @(
        '/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/codepage:65001',
        '/win32icon:desktop\logo.ico', "/out:$out\TmgMind2.exe",
        "/reference:$out\$core", "/reference:$out\$forms",
        '/reference:System.Net.Http.dll', '/reference:System.Runtime.Serialization.dll', '/reference:System.Xml.Linq.dll',
        '/resource:dist\index.html.gz,editor.html.gz', 'desktop\Program.cs', 'desktop\ChatBridge.cs'
    )
    & $compiler @arguments
    if ($LASTEXITCODE) { throw 'Desktop build failed' }
    if ([Reflection.AssemblyName]::GetAssemblyName("$out/TmgMind2.exe").Version.ToString(3) -ne $version) {
        throw 'Desktop assembly version mismatch'
    }
    Copy-Item -LiteralPath dist/index.html -Destination "交付/电商腿毛哥-思维导图$version.html"
    Copy-Item -LiteralPath "$pkg/LICENSE.txt" -Destination "$out/WebView2-LICENSE.txt"
    Copy-Item -LiteralPath "$pkg/NOTICE.txt" -Destination "$out/WebView2-NOTICE.txt"
    Copy-Item -LiteralPath LICENSE, THIRD_PARTY_NOTICES.md -Destination $out

    $guide = @"
电商腿毛哥 · 思维导图 $version 预览版

使用许可
个人店主和公司运营可免费用于日常工作，禁止靠软件本身或改版收费。详见同目录 LICENSE 文件或「联系作者 → 使用许可」。

首次使用
请完整解压，双击 TmgMind2.exe，保留同目录的三个 DLL。
需要 Windows x64、.NET Framework 4.6.2 或更高版本和 Microsoft Edge WebView2 运行时。
如果使用单文件离线版，请用 Chrome 或 Edge 打开 HTML。

打开与备份
Ctrl+O 打开 .tmg.json 或 .xmind 文件。Ctrl+S 另存可编辑副本。
与 2.9 共享本机缓存。升级前请先另存 .tmg.json，避免两个版本同时编辑同一份导图。
自动保存和历史版本不能替代独立备份。请核对导出的图片、备注与经营数据后再分享。

画布操作
左键拖动空白处框选，Ctrl+A 全选。右键拖动或空格+左键平移，单点右键打开菜单。底部可切换框选与平移。
顶部「展开」「收起」「层级」控制当前画布。Ctrl+0 查看全图。
顶部「字体」可仅改字体或应用作者推荐样式，支持 Ctrl+Z 撤销。默认保留原文件样式。
选用其他字体时，先单独解压字体包，再点「添加本机字体」并选中 OTF 或 TTF 文件，无需安装到系统。
双击编辑，Tab 添加子主题，Enter 添加同级，Ctrl+Z 撤销，Ctrl+Y 重做。
普通逻辑图和架构图可直接拖动分支保留层级。Shift 拖到空白处转自由主题，Esc 取消。
平移模式下可用 Shift 拖动空白处框选。选中节点后可用浮动工具条设置样式与跳转。
F8 演示，方向键翻页，Esc 退出。

电商工具
AI 对话是可选联网功能，发送前请检查目标服务、已选内容和历史消息。请勿分享 API Key。
从左边栏打开「电商工具」，可用「Excel 表格」中的模拟示例练习导入。
确认导入或刷新前，请核对日期、商品编号、合计行和成交归因。
全店支付与推广归因成交不能直接相加。利润试算仅反映已录入的成本。
多画布、图片、公式和跳转请用 .tmg.json 留存，Excel 和 XMind 用于交换数据。
"@
    Set-Content -LiteralPath "$out/使用说明.txt" -Value $guide -Encoding utf8BOM
    $files = @(
        'TmgMind2.exe', $core, $forms, $loader, 'WebView2-LICENSE.txt',
        'WebView2-NOTICE.txt', 'LICENSE', 'THIRD_PARTY_NOTICES.md', '使用说明.txt'
    )
    $archive = Join-Path $PSScriptRoot "交付/TmgMind-$version-Windows-x64-预览版.zip"
    Write-TmgReleaseArchive -Folder $out -Archive $archive -Files $files
    Get-Item -LiteralPath $archive, "交付/电商腿毛哥-思维导图$version.html" | Select-Object Name, Length
} finally {
    $env:DOTNET_CLI_HOME = $oldHome
    Pop-Location
}
