#import "Desktop.h"
#include <stdlib.h>
#include <string.h>

typedef void (^Reply)(id, NSString *);
extern void TMGChat(id body, Reply reply);
extern void TMGCancelChat(void);

static NSMenu *submenu(NSMenu *bar, NSString *name) {
    NSMenu *menu = [[NSMenu alloc] initWithTitle:name];
    NSMenuItem *item = [NSMenuItem new];
    [bar addItem:item];
    item.submenu = menu;
    return menu;
}

static void menus(NSApplication *app) {
    NSMenu *bar = [NSMenu new];
    NSMenu *primary = submenu(bar, @"TmgMind");
    [primary addItemWithTitle:@"隐藏 TmgMind" action:@selector(hide:) keyEquivalent:@"h"];
    [primary addItem:[NSMenuItem separatorItem]];
    [primary addItemWithTitle:@"退出 TmgMind" action:@selector(terminate:) keyEquivalent:@"q"];
    // WKWebView delivers ordinary key events to the editor. Native paste also
    // delivers files and images through the real DOM paste event.
    NSMenu *edit = submenu(bar, @"编辑");
    [edit addItemWithTitle:@"剪切文本" action:@selector(cut:) keyEquivalent:@""];
    [edit addItemWithTitle:@"复制文本" action:@selector(copy:) keyEquivalent:@""];
    [edit addItemWithTitle:@"粘贴" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"全选文本" action:@selector(selectAll:) keyEquivalent:@""];
    NSMenu *window = submenu(bar, @"窗口");
    [window addItemWithTitle:@"最小化" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [window addItemWithTitle:@"切换全屏" action:@selector(toggleFullScreen:) keyEquivalent:@""];
    [window addItemWithTitle:@"关闭窗口" action:@selector(performClose:) keyEquivalent:@"w"];
    app.mainMenu = bar;
}

@interface Editor : NSObject <NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate,
                               WKUIDelegate, WKScriptMessageHandlerWithReply>
@property(strong) NSWindow *window;
@property(strong) WKWebView *web;
@property(strong) NSURL *home;
@property(strong) NSURL *destination;
@property(strong) NSMutableData *pending;
@property NSUInteger expected;
@property BOOL choosing, smoke;
@end

@implementation Editor
- (void)fail {
    if (_smoke) exit(2);
    NSAlert *alert = [NSAlert new];
    alert.messageText = @"未能打开思维导图";
    alert.informativeText = @"请确认已完整解压 TmgMind，或使用随附的离线网页版。";
    [alert runModal];
    [[NSApplication sharedApplication] terminate:nil];
}

- (void)applicationDidFinishLaunching:(NSNotification *)note {
    _home = [[NSBundle mainBundle] URLForResource:@"editor" withExtension:@"html"];
    if (!_home) { [self fail]; return; }
    menus([NSApplication sharedApplication]);
    NSSize screen = [NSScreen mainScreen].visibleFrame.size;
    NSRect frame = {{0, 0}, {screen.width, screen.height - 32}};
    _window = [[NSWindow alloc] initWithContentRect:frame
        styleMask:NSWindowStyleMaskTitled | NSWindowStyleMaskClosable |
            NSWindowStyleMaskResizable | NSWindowStyleMaskMiniaturizable
        backing:NSBackingStoreBuffered defer:0];
    [_window setReleasedWhenClosed:0];
    _window.title = @"电商腿毛哥 · 思维导图 2.9.2   Mac 预览版";
    _window.contentMinSize = (NSSize){1050, 680};
    _window.delegate = self;
    WKWebViewConfiguration *cfg = [WKWebViewConfiguration new];
    if (_smoke) cfg.websiteDataStore = [WKWebsiteDataStore nonPersistentDataStore];
    WKUserContentController *user = cfg.userContentController;
    [user addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"tmgSave"];
    [user addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"tmgChat"];
    _web = [[WKWebView alloc] initWithFrame:_window.contentView.bounds configuration:cfg];
    _web.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    _web.navigationDelegate = self;
    _web.UIDelegate = self;
    _window.contentView = _web;
    [_window center];
    [_window makeKeyAndOrderFront:nil];
    [_window makeFirstResponder:_web];
    [[NSApplication sharedApplication] activateIgnoringOtherApps:1];
    [_web loadFileURL:_home allowingReadAccessToURL:_home];
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)app { return 1; }
- (BOOL)windowShouldClose:(id)window { return !_pending && !_choosing; }
- (NSApplicationTerminateReply)applicationShouldTerminate:(NSApplication *)app {
    return (_pending || _choosing) ? NSTerminateCancel : NSTerminateNow;
}
- (void)applicationWillTerminate:(NSNotification *)note { TMGCancelChat(); }

// WKWebView can return an absolute URL while NSBundle returns a URL with
// a base. Compare the local resource path, keeping other files out.
- (BOOL)isEditor:(NSURL *)url {
    return url.isFileURL && (!url.host.length || [url.host isEqualToString:@"localhost"]) &&
        [url.URLByStandardizingPath.path isEqualToString:_home.URLByStandardizingPath.path];
}
- (void)webView:(WKWebView *)web decidePolicyForNavigationAction:(WKNavigationAction *)action
  decisionHandler:(void (^)(WKNavigationActionPolicy))decide {
    BOOL allow = web == _web && action.targetFrame.isMainFrame && [self isEditor:action.request.URL];
    decide(allow ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}
- (void)webView:(WKWebView *)web didFailProvisionalNavigation:(WKNavigation *)nav withError:(NSError *)error {
    if (error.code != -999 && !_web.URL) [self fail];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView *)web {
    _pending = nil;
    _destination = nil;
    _choosing = 0;
    TMGCancelChat();
    [self fail];
}
- (BOOL)trusted:(WKWebView *)web frame:(WKFrameInfo *)frame {
    return web == _web && frame.isMainFrame && [self isEditor:web.URL] && [self isEditor:frame.request.URL];
}

- (void)webView:(WKWebView *)web runOpenPanelWithParameters:(WKOpenPanelParameters *)params
    initiatedByFrame:(WKFrameInfo *)frame completionHandler:(void (^)(NSArray *))done {
    if (![self trusted:web frame:frame] || _choosing || _smoke) { done(nil); return; }
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.canChooseDirectories = 0;
    panel.canChooseFiles = 1;
    panel.allowsMultipleSelection = params.allowsMultipleSelection;
    _choosing = 1;
    [panel beginSheetModalForWindow:_window completionHandler:^(NSInteger result) {
        self.choosing = 0;
        done(result == NSModalResponseOK ? panel.URLs : nil);
    }];
}

// One save at a time. Only the native panel supplies a path. Check the total
// before atomic replacement, so cancellation never truncates an existing file.
- (void)save:(NSDictionary *)body reply:(Reply)reply {
    if (![body isKindOfClass:[NSDictionary class]]) { reply(nil, @"invalid"); return; }
    NSString *op = body[@"op"];
    if (![op isKindOfClass:[NSString class]]) { reply(nil, @"invalid"); return; }
    if ([op isEqualToString:@"begin"]) {
        NSString *name = body[@"name"];
        NSNumber *size = body[@"size"];
        if (_choosing || _pending || ![name isKindOfClass:[NSString class]] ||
            !name.length || name.length > 255 || ![name.lastPathComponent isEqualToString:name] ||
            [name hasPrefix:@"."] || [name containsString:@":"] || ![size isKindOfClass:[NSNumber class]] ||
            size.integerValue < 0 || size.integerValue > 128 * 1024 * 1024) {
            reply(nil, @"invalid"); return;
        }
        NSSavePanel *panel = [NSSavePanel savePanel];
        panel.nameFieldStringValue = name;
        _choosing = 1;
        [panel beginSheetModalForWindow:_window completionHandler:^(NSInteger result) {
            self.choosing = 0;
            if (result != NSModalResponseOK || !panel.URL) { reply(@"cancel", nil); return; }
            self.destination = panel.URL;
            self.expected = (NSUInteger)size.integerValue;
            self.pending = [NSMutableData new];
            reply(@"ok", nil);
        }];
        return;
    }
    if (!_pending || !_destination) { reply(nil, @"no save"); return; }
    if ([op isEqualToString:@"chunk"]) {
        NSString *chunk = body[@"data"];
        if ([chunk isKindOfClass:[NSString class]] && chunk.length <= 512 * 1024) {
            NSData *data = [[NSData alloc] initWithBase64EncodedString:chunk options:0];
            if (data.length && _pending.length + data.length <= _expected) {
                [_pending appendData:data];
                reply(@"ok", nil);
                return;
            }
        }
    }
    BOOL ok = [op isEqualToString:@"cancel"] || ([op isEqualToString:@"finish"] &&
        _pending.length == _expected && [_pending writeToURL:_destination options:NSDataWritingAtomic error:NULL]);
    _pending = nil;
    _destination = nil;
    if (ok) reply(@"ok", nil); else reply(nil, @"save failed");
}

- (void)userContentController:(WKUserContentController *)user didReceiveScriptMessage:(WKScriptMessage *)msg
    replyHandler:(Reply)reply {
    if (![self trusted:msg.webView frame:msg.frameInfo]) { reply(nil, @"blocked"); return; }
    if (_smoke) {
        if ([msg.body isEqual:@"ready"]) exit(0);
        reply(nil, @"test");
        return;
    }
    if ([msg.name isEqualToString:@"tmgChat"]) TMGChat(msg.body, reply);
    else if ([msg.name isEqualToString:@"tmgSave"]) [self save:msg.body reply:reply];
    else reply(nil, @"unknown");
}
- (void)webView:(WKWebView *)web didFinishNavigation:(WKNavigation *)nav {
    if (!_smoke) return;
    [web evaluateJavaScript:
        @"let tries=0; const check=setInterval(()=>{if(document.querySelector('[data-node]') && "
         "window.webkit.messageHandlers.tmgChat && window.__TMG_MAC__) {clearInterval(check);"
         "window.webkit.messageHandlers.tmgSave.postMessage('ready')}else if(++tries>100)clearInterval(check)},100)"
        completionHandler:nil];
}
@end

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        __attribute__((objc_precise_lifetime)) Editor *editor = [Editor new];
        editor.smoke = argc == 2 && strcmp(argv[1], "--smoke") == 0;
        app.delegate = editor;
        [app run];
    }
    return 0;
}
