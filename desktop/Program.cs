using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Drawing;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("电商腿毛哥 · 思维导图")]
[assembly: AssemblyVersion("2.9.1.0")]
[assembly: AssemblyInformationalVersion("2.9.1")]
sealed class Editor : Form
{
    [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    readonly WebView2 web = new WebView2();
    readonly bool test;
    const string Home = ChatBridge.Home;
    Editor(bool smoke)
    {
        test = smoke;
        Text = "电商腿毛哥  ·  思维导图 2.9.1   预览版";
        StartPosition = FormStartPosition.CenterScreen;
        MinimumSize = new Size(1050,680);
        ClientSize = new Size(1500,900);
        if (!test) WindowState = FormWindowState.Maximized;
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        web.Dock = DockStyle.Fill;
        Controls.Add(web);
        Shown += Start;
    }
    static string Header(CoreWebView2HttpRequestHeaders headers, string name)
    {
        return headers.Contains(name) ? headers.GetHeader(name) : "";
    }
    static CoreWebView2WebResourceResponse ChatResponse(CoreWebView2Environment env, ChatBridge.Reply reply)
    {
        return env.CreateWebResourceResponse(new MemoryStream(reply.Bytes, false), reply.Status,
            reply.Status == 200 ? "OK" : "Request failed",
            "Content-Type: application/json; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
    }
    static byte[] ReadEditor()
    {
        using (var resource = Assembly.GetExecutingAssembly().GetManifestResourceStream("editor.html.gz"))
        using (var stream = new GZipStream(resource, CompressionMode.Decompress))
        using (var content = new MemoryStream(1024 * 1024))
        {
            stream.CopyTo(content);
            return content.ToArray();
        }
    }
    async void Start(object sender, EventArgs args)
    {
        try {
            var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"TmgMind2",test?"SelfTest29":"Profile29");
            var pageTask = Task.Run((Func<byte[]>)ReadEditor);
            var env = await CoreWebView2Environment.CreateAsync(null, folder);
            await web.EnsureCoreWebView2Async(env);
            var page = await pageTask;
            var core = web.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsZoomControlEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.NewWindowRequested += (s,e) => { e.Handled=true; };
            core.NavigationStarting += (s,e) => { if(e.Uri!=Home && !e.Uri.StartsWith("blob:"+Home))e.Cancel=true; };
            core.AddWebResourceRequestedFilter("https://*/*",CoreWebView2WebResourceContext.All);
            core.AddWebResourceRequestedFilter("http://*/*",CoreWebView2WebResourceContext.All);
            var bridge = new ChatBridge(test);
            FormClosed += (s,e) => bridge.Dispose();
            core.WebResourceRequested += async (s,e) => {
                if (e.Request.Uri == ChatBridge.Endpoint) {
                    // Keep a local response assigned even if the request is cancelled or the view closes.
                    e.Response = ChatResponse(env, new ChatBridge.Reply(403));
                    var deferral = e.GetDeferral();
                    try {
                        var req = e.Request;
                        var headers = req.Headers;
                        if ((e.ResourceContext != CoreWebView2WebResourceContext.Fetch &&
                             e.ResourceContext != CoreWebView2WebResourceContext.XmlHttpRequest) ||
                            !ChatBridge.Allowed(core.Source, req.Method, Header(headers,"Origin"), Header(headers,"Referer"),
                                Header(headers,"Sec-Fetch-Site"), Header(headers,"X-Tmg-Chat"), Header(headers,"Content-Type"))) return;
                        var reply = await bridge.Handle(req.Content, Header(headers, "Authorization"));
                        if (!IsDisposed && !Disposing && core.Source == Home) e.Response = ChatResponse(env, reply);
                    } catch {
                        // Do not echo request details, service output or exceptions to the document.
                    } finally {
                        try { deferral.Complete(); } catch (Exception) { /* The WebView was closed. */ }
                    }
                    return;
                }
                if(e.Request.Uri==Home)
                    e.Response=env.CreateWebResourceResponse(new MemoryStream(page, false),200,"OK","Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store");
                else e.Response=env.CreateWebResourceResponse(null,404,"Not Found","");
            };
            var saving = new System.Collections.Generic.List<CoreWebView2DownloadOperation>();
            CoreWebView2DownloadOperation smokeOutput = null;
            FormClosing += (s,e) => {
                if(!test && e.CloseReason==CloseReason.UserClosing && saving.Exists(x=>x.State==CoreWebView2DownloadState.InProgress)){
                    e.Cancel=true;
                    MessageBox.Show(this,"文件仍在写入，完成后再关闭窗口。",Text);
                }
            };
            core.DownloadStarting += (s,e) => {
                if (!e.DownloadOperation.Uri.StartsWith("blob:"+Home)){e.Cancel=true;return;}
                if(test){
                    e.ResultFilePath=Path.GetFullPath("desktop-smoke.xmind");
                    smokeOutput=e.DownloadOperation;
                    e.Handled=true;
                    return;
                }
                using(var save = new SaveFileDialog()){
                    save.FileName = Path.GetFileName(e.ResultFilePath);
                    save.OverwritePrompt = true;
                    if(save.ShowDialog(this)==DialogResult.OK){
                        e.ResultFilePath=save.FileName;e.Handled=true;
                        var op=e.DownloadOperation;
                        saving.Add(op);
                        op.StateChanged+=(downloadSender,changeArgs)=>{
                            if(op.State==CoreWebView2DownloadState.InProgress)return;
                            saving.Remove(op);
                            if(op.State==CoreWebView2DownloadState.Interrupted && !IsDisposed)
                                MessageBox.Show(this,"未能完整写入文件，请检查保存位置并重试。",Text);
                        };
                    }
                    else e.Cancel=true;
                }
            };
            if(test) core.NavigationCompleted += async (s,e) => {
                try {
                    await Task.Delay(750);
                    string count = await core.ExecuteScriptAsync("document.querySelectorAll('[data-node]').length");
                    File.WriteAllText("desktop-test.txt",core.Environment.BrowserVersionString+" build="+Application.ProductVersion+" nodes="+count);
                    using(var output=File.Create("desktop.png"))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,output);
                    if(count!="17") Environment.ExitCode=1;
                    await core.ExecuteScriptAsync(ChatBridge.ProbeScript);
                    string result = "";
                    for (int i = 0; i < 100; i++) {
                        await Task.Delay(60);
                        result = await core.ExecuteScriptAsync("window.__tmgChatResult");
                        if (result != "\"pending\"") break;
                    }
                    if (result != "\"ok\"") throw new IOException("Chat bridge self-test failed");
                    File.AppendAllText("desktop-test.txt"," ChatMock=OK");
                    var began=DateTime.UtcNow;
                    await core.ExecuteScriptAsync("document.querySelector('.exports .blue').click()");
                    await Task.Delay(150);
                    await core.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.innerText.trim()==='XMind 导图').click()");
                    string path=Path.GetFullPath("desktop-smoke.xmind");
                    for(int i=0; i<80 && (smokeOutput==null || smokeOutput.State==CoreWebView2DownloadState.InProgress); i++)await Task.Delay(100);
                    if(smokeOutput==null||smokeOutput.State!=CoreWebView2DownloadState.Completed)throw new IOException("XMind 自检下载未完成");
                    if(!File.Exists(path)||File.GetLastWriteTimeUtc(path)<began||new FileInfo(path).Length<100)throw new IOException("XMind 自检导出失败");
                    File.AppendAllText("desktop-test.txt"," XMind bytes="+new FileInfo(path).Length);
                }catch(Exception ex){Fail(ex);}
                Close();
            };
            core.Navigate(Home);
        } catch(Exception ex){Fail(ex);Close();}
    }
    void Fail(Exception ex){
        Environment.ExitCode=1;
        if(test)File.WriteAllText("desktop-test.txt",ex.ToString());
        else MessageBox.Show("无法启动，请使用离线网页版，或检查 Microsoft Edge WebView2 运行时。\n"+ex.Message,Text);
    }
    [STAThread] static void Main(string[] args){
        SetProcessDPIAware();
        Application.EnableVisualStyles();
        Application.Run(new Editor(args.Length==1 && args[0]=="--smoke"));
    }
}
