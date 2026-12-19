using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Runtime.Serialization.Json;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Xml;
using System.Xml.Linq;

// This endpoint is private to the editor's WebView. No local HTTP server is started.
sealed class ChatBridge : IDisposable
{
    internal const string Home = "https://editor.tmgmind.invalid/";
    internal const string Endpoint = Home + "api/chat";
    internal const int MaxRequest = 256 * 1024;
    internal const int MaxResponse = 2 * 1024 * 1024;
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false, true);
    readonly HttpClient client;
    readonly CancellationTokenSource lifetime = new CancellationTokenSource();
    int busy;

    internal sealed class Reply
    {
        internal readonly int Status;
        internal readonly byte[] Bytes;

        internal Reply(int status, byte[] data = null)
        {
            Status = status;
            Bytes = data ?? Utf8.GetBytes("{\"error\":\"request_failed\"}");
        }
    }

    internal ChatBridge(bool smoke)
    {
        HttpMessageHandler transport;
        if (smoke) transport = new SmokeTransport();
        else {
#if !NETCOREAPP
            // Old Framework defaults may omit TLS 1.2. Leave SystemDefault untouched.
            if ((int)ServicePointManager.SecurityProtocol != 0)
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
#endif
            transport = new HttpClientHandler {
                AllowAutoRedirect = false,
                UseCookies = false,
                UseDefaultCredentials = false,
                UseProxy = false
            };
        }
        client = new HttpClient(transport) { Timeout = Timeout.InfiniteTimeSpan };
    }

    public void Dispose()
    {
        lifetime.Cancel();
        client.Dispose();
        lifetime.Dispose();
    }

    // Require an editor-initiated, same-origin fetch. The optional browser headers
    // may be omitted by WebView2, but contradictory values are always rejected.
    internal static bool Allowed(string document, string method, string origin, string referer,
                                 string site, string marker, string mediaType)
    {
        if (document != Home || method != "POST" || marker != "1") return false;
        if (origin != Home.TrimEnd('/') && referer != Home) return false;
        if (!String.IsNullOrEmpty(origin) && origin != Home.TrimEnd('/')) return false;
        if (!String.IsNullOrEmpty(referer) && referer != Home) return false;
        if (!String.IsNullOrEmpty(site) && site != "same-origin") return false;
        return String.Equals((mediaType ?? "").Split(';')[0].Trim(), "application/json",
                             StringComparison.OrdinalIgnoreCase);
    }

    internal static bool ValidDestination(string value, out Uri url)
    {
        url = null;
        if (String.IsNullOrEmpty(value) || value.Length > 2048 ||
            value.IndexOfAny(new[] { '?', '#', '\\', '@', '{', '}' }) >= 0 ||
            value.Any(c => Char.IsControl(c) || Char.IsWhiteSpace(c)) ||
            !Uri.TryCreate(value, UriKind.Absolute, out url) ||
            String.IsNullOrEmpty(url.Host) || url.Port < 1 ||
            url.UserInfo.Length != 0 || url.Query.Length != 0 || url.Fragment.Length != 0 ||
            !url.AbsolutePath.EndsWith("/chat/completions", StringComparison.Ordinal)) return false;
        if (url.Scheme == Uri.UriSchemeHttps) return true;
        if (url.Scheme != Uri.UriSchemeHttp) return false;
        IPAddress ip;
        return url.Host.Equals("localhost", StringComparison.OrdinalIgnoreCase) ||
               (IPAddress.TryParse(url.Host.Trim('[', ']'), out ip) && IPAddress.IsLoopback(ip));
    }

    static XElement ReadJson(byte[] data, int limit)
    {
        var quotas = new XmlDictionaryReaderQuotas {
            MaxDepth = 32, MaxArrayLength = 65536, MaxStringContentLength = limit,
            MaxNameTableCharCount = 16384, MaxBytesPerRead = 8192
        };
        using (var reader = JsonReaderWriterFactory.CreateJsonReader(data, 0, data.Length, Utf8, quotas, null))
            return XElement.Load(reader);
    }

    static bool IsKind(XElement element, string type)
    {
        return element != null && (string)element.Attribute("type") == type;
    }

    static bool TryRequest(byte[] data, out Uri url, out byte[] body)
    {
        url = null;
        body = null;
        var root = ReadJson(data, MaxRequest);
        var address = root.Element("url");
        var payload = root.Element("payload");
        if (!IsKind(root, "object") || root.Elements().Count() != 2 ||
            !IsKind(address, "string") || !ValidDestination(address.Value, out url) ||
            !IsKind(payload, "object")) return false;
        if (payload.Elements().GroupBy(x => x.Name).Any(g => g.Count() != 1)) return false;
        var model = payload.Element("model");
        var messages = payload.Element("messages");
        var stream = payload.Element("stream");
        if (!IsKind(model, "string") || String.IsNullOrWhiteSpace(model.Value) || model.Value.Length > 512 ||
            !IsKind(messages, "array") || !messages.HasElements || messages.Elements().Count() > 128 ||
            !IsKind(stream, "boolean") || stream.Value != "false") return false;
        foreach (var message in messages.Elements()) {
            var role = message.Element("role");
            if (!IsKind(message, "object") || !IsKind(role, "string") ||
                String.IsNullOrWhiteSpace(role.Value) || !IsKind(message.Element("content"), "string")) return false;
        }
        // The envelope has exactly one string (URL, no braces) and one object.
        // Send the original object, retaining vendor-specific fields and precision.
        string envelope = Utf8.GetString(data).Trim();
        int first = envelope.IndexOf('{', 1);
        int last = envelope.LastIndexOf('}', envelope.Length - 2);
        if (first < 1 || last <= first) return false;
        body = Utf8.GetBytes(envelope.Substring(first, last - first + 1));
        return true;
    }

    internal async Task<Reply> Handle(Stream source, string authorization)
    {
        if (source == null) return new Reply(400);
        if (!String.IsNullOrEmpty(authorization) &&
            (authorization.Length <= 7 || authorization.Length > 4103 ||
             !authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ||
             authorization.Skip(7).Any(c => c < 33 || c > 126 || c == ','))) return new Reply(400);
        if (Interlocked.CompareExchange(ref busy, 1, 0) != 0) return new Reply(429);
        try {
            // Get the small, bounded request body while still on WebView2's STA.
            byte[] envelope;
            using (var buffer = new MemoryStream()) {
                var chunk = new byte[16384];
                int read;
                while ((read = source.Read(chunk, 0, chunk.Length)) > 0) {
                    if (buffer.Length + read > MaxRequest) return new Reply(413);
                    buffer.Write(chunk, 0, read);
                }
                envelope = buffer.ToArray();
            }
            if (envelope.Length == 0) return new Reply(400);
            using (var cancel = CancellationTokenSource.CreateLinkedTokenSource(lifetime.Token)) {
                cancel.CancelAfter(TimeSpan.FromSeconds(90));
                return await Task.Run(() => Forward(envelope, authorization, cancel.Token)).ConfigureAwait(false);
            }
        } catch {
            return new Reply(400);
        } finally {
            Interlocked.Exchange(ref busy, 0);
        }
    }

    async Task<Reply> Forward(byte[] envelope, string authorization, CancellationToken token)
    {
        Uri destination;
        byte[] payload;
        try {
            if (!TryRequest(envelope, out destination, out payload)) return new Reply(400);
        } catch { return new Reply(400); }

        try {
            using (var request = new HttpRequestMessage(HttpMethod.Post, destination)) {
                request.Content = new ByteArrayContent(payload);
                request.Content.Headers.ContentType = new MediaTypeHeaderValue("application/json");
                if (!String.IsNullOrEmpty(authorization))
                    request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", authorization.Substring(7));
                using (var response = await client.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, token))
                using (token.Register(response.Dispose)) {
                    int status = (int)response.StatusCode;
                    if (status < 200 || status > 299)
                        return new Reply(status >= 400 && status < 600 ? status : 502);
                    if (response.Content == null) return new Reply(502);
                    if (response.Content.Headers.ContentLength > MaxResponse) return new Reply(413);
                    using (var stream = await response.Content.ReadAsStreamAsync())
                    using (var output = new MemoryStream()) {
                        byte[] chunk = new byte[16384];
                        int read;
                        while ((read = await stream.ReadAsync(chunk, 0, chunk.Length, token)) > 0) {
                            if (output.Length + read > MaxResponse) return new Reply(413);
                            output.Write(chunk, 0, read);
                        }
                        token.ThrowIfCancellationRequested();
                        var data = output.ToArray();
                        var json = ReadJson(data, MaxResponse);
                        var choices = json.Element("choices");
                        if (!IsKind(json, "object") || !IsKind(choices, "array") || !choices.HasElements ||
                            (json.Element("error") != null && !IsKind(json.Element("error"), "null"))) return new Reply(502);
                        if (!String.IsNullOrEmpty(authorization) && authorization.Length >= 15 &&
                            json.Value.Contains(authorization.Substring(7))) return new Reply(502);
                        return new Reply(200, data);
                    }
                }
            }
        } catch { return new Reply(token.IsCancellationRequested ? 504 : 502); }
    }

    // The smoke client has no network handler. Even an unexpected request cannot
    // leave the process. Production requests never enter this code path.
    sealed class SmokeTransport : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            await Task.Delay(25, token);
            if (request.RequestUri.AbsoluteUri != "https://mock.invalid/v1/chat/completions" ||
                request.Method != HttpMethod.Post ||
                request.Headers.Authorization == null ||
                request.Headers.Authorization.ToString() != "Bearer offline-test" ||
                (await request.Content.ReadAsStringAsync()) != ProbePayload)
                return new HttpResponseMessage(HttpStatusCode.BadRequest);
            return new HttpResponseMessage(HttpStatusCode.OK) {
                Content = new StringContent("{\"choices\":[{\"message\":{\"content\":\"ok\"}}]}", Utf8, "application/json")
            };
        }
    }

    internal const string ProbePayload = "{\"model\":\"demo\",\"messages\":[{\"role\":\"user\",\"content\":\"模拟\"}],\"stream\":false,\"temperature\":0}";
    internal const string ProbeScript = @"
      window.__tmgChatResult = 'pending';
      (async () => {
        const payload = " + ProbePayload + @";
        const probe = (url, marker = '1') => fetch('/api/chat', {
          method:'POST',
          headers:{'Content-Type':'application/json','Authorization':'Bearer offline-test','X-Tmg-Chat':marker},
          body:JSON.stringify({url,payload})
        });
        const ok = await probe('https://mock.invalid/v1/chat/completions');
        const bad = await probe('http://mock.invalid/v1/chat/completions');
        const noIntent = await probe('https://mock.invalid/v1/chat/completions','0');
        window.__tmgChatResult = ok.status === 200 && (await ok.json()).choices[0].message.content === 'ok'
          && bad.status === 400 && noIntent.status === 403 ? 'ok' : [ok.status,bad.status,noIntent.status].join('-');
      })().catch(() => window.__tmgChatResult = 'failed');
      void 0;";
}

