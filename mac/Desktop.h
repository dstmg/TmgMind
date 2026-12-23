#pragma once
// macOS builds use the full SDK. The Windows cross-build needs only this
// 64-bit API surface. All implementations are provided by macOS frameworks.
#if __has_include(<WebKit/WebKit.h>)
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#else
#import "ChatFoundation.h"
typedef struct { double x, y; } NSPoint;
typedef struct { double width, height; } NSSize;
typedef struct { NSPoint origin; NSSize size; } NSRect;
typedef NSInteger WKNavigationActionPolicy;
typedef NSUInteger NSApplicationTerminateReply;
enum { NSTerminateNow = 1, NSTerminateCancel = 0 };
enum { WKNavigationActionPolicyAllow = 1, WKNavigationActionPolicyCancel = 0,
       NSModalResponseOK = 1, NSBackingStoreBuffered = 2,
       NSWindowStyleMaskTitled = 1, NSWindowStyleMaskClosable = 2,
       NSWindowStyleMaskMiniaturizable = 4, NSWindowStyleMaskResizable = 8,
       NSViewWidthSizable = 2, NSViewHeightSizable = 16, NSDataWritingAtomic = 1,
       NSApplicationActivationPolicyRegular = 0 };
@class NSNotification, NSWindow, NSMenu, NSView, WKNavigation;
@protocol NSApplicationDelegate @end
@protocol NSWindowDelegate @end
@protocol WKUIDelegate @end
@protocol WKNavigationDelegate @end
@protocol WKScriptMessageHandlerWithReply @end

@interface NSObject (Construction)
+ (instancetype)alloc;
- (BOOL)isEqual:(id)other;
@end
@interface NSString (Names)
@property(readonly) NSString *lastPathComponent;
@end
@interface NSURLRequest (Navigation)
@property(readonly) NSURL *URL;
@end
@interface NSURL (LocalPath)
@property(readonly,getter=isFileURL) BOOL fileURL;
@property(readonly) NSURL *URLByStandardizingPath;
@end
@interface NSData (Files)
- (instancetype)initWithBase64EncodedString:(NSString *)s options:(NSUInteger)options;
- (BOOL)writeToURL:(NSURL *)path options:(NSUInteger)options error:(NSError **)error;
@end
@interface NSBundle : NSObject
+ (instancetype)mainBundle;
- (NSURL *)URLForResource:(NSString *)name withExtension:(NSString *)ext;
@end
@interface NSApplication : NSObject
+ (instancetype)sharedApplication;
@property(assign) id delegate;
@property(strong) NSMenu *mainMenu;
- (BOOL)setActivationPolicy:(NSInteger)policy;
- (void)activateIgnoringOtherApps:(BOOL)flag;
- (void)run;
- (void)terminate:(id)sender;
@end
@interface NSMenuItem : NSObject
+ (instancetype)separatorItem;
@property(strong) NSMenu *submenu;
@end
@interface NSMenu : NSObject
- (instancetype)initWithTitle:(NSString *)title;
- (void)addItem:(NSMenuItem *)item;
- (NSMenuItem *)addItemWithTitle:(NSString *)title action:(SEL)action keyEquivalent:(NSString *)key;
@end
@interface NSScreen : NSObject
+ (instancetype)mainScreen;
@property(readonly) NSRect visibleFrame;
@end
@interface NSView : NSObject
@property NSUInteger autoresizingMask;
@property(readonly) NSRect bounds;
@end
@interface NSWindow : NSObject
- (instancetype)initWithContentRect:(NSRect)rect styleMask:(NSUInteger)mask backing:(NSUInteger)b defer:(BOOL)flag;
@property(copy) NSString *title;
@property(strong) NSView *contentView;
@property NSSize contentMinSize;
@property(assign) id delegate;
- (void)setReleasedWhenClosed:(BOOL)flag;
- (void)center;
- (void)makeKeyAndOrderFront:(id)sender;
- (BOOL)makeFirstResponder:(id)responder;
- (void)performClose:(id)sender;
- (void)performMiniaturize:(id)sender;
- (void)toggleFullScreen:(id)sender;
@end
@interface NSSavePanel : NSObject
+ (instancetype)savePanel;
@property(copy) NSString *nameFieldStringValue;
@property(readonly) NSURL *URL;
- (void)beginSheetModalForWindow:(NSWindow *)w completionHandler:(void (^)(NSInteger))handler;
@end
@interface NSOpenPanel : NSSavePanel
+ (instancetype)openPanel;
@property BOOL allowsMultipleSelection, canChooseDirectories, canChooseFiles;
@property(readonly) NSArray *URLs;
@end
@interface NSAlert : NSObject
@property(copy) NSString *messageText, *informativeText;
- (NSInteger)runModal;
@end
@interface WKContentWorld : NSObject
+ (instancetype)pageWorld;
@end
@interface WKUserContentController : NSObject
- (void)addScriptMessageHandlerWithReply:(id)handler contentWorld:(WKContentWorld *)world name:(NSString *)name;
@end
@interface WKWebsiteDataStore : NSObject
+ (instancetype)nonPersistentDataStore;
@end
@interface WKWebViewConfiguration : NSObject
@property(readonly) WKUserContentController *userContentController;
@property(strong) WKWebsiteDataStore *websiteDataStore;
@end
@interface WKWebView : NSView
- (instancetype)initWithFrame:(NSRect)frame configuration:(WKWebViewConfiguration *)config;
@property(assign) id navigationDelegate, UIDelegate;
@property(readonly) NSURL *URL;
- (WKNavigation *)loadFileURL:(NSURL *)url allowingReadAccessToURL:(NSURL *)allowed;
- (void)evaluateJavaScript:(NSString *)script completionHandler:(void (^)(id,NSError *))block;
@end
@interface WKFrameInfo : NSObject
@property(readonly,getter=isMainFrame) BOOL mainFrame;
@property(readonly) NSURLRequest *request;
@end
@interface WKNavigationAction : NSObject
@property(readonly) NSURLRequest *request;
@property(readonly) WKFrameInfo *targetFrame;
@end
@interface WKScriptMessage : NSObject
@property(readonly) WKFrameInfo *frameInfo;
@property(readonly) WKWebView *webView;
@property(readonly) NSString *name;
@property(readonly) id body;
@end
@interface WKOpenPanelParameters : NSObject
@property(readonly) BOOL allowsMultipleSelection;
@end
#endif
