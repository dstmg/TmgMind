// Run with node mac/chat-native.test.mjs on a Mac with Xcode Command Line Tools.
// Compile the production delegate with a local session double. No task can reach a network.
import test from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const source = String.raw`
#import "ChatFoundation.h"
#include <assert.h>

// Resolve the session factory to the fixture at compile time, leaving URL
// validation, header construction, parsing, cancellation and replies intact.
static NSMutableURLRequest *captured;
static int starts, stops;
@interface LocalOnly : NSObject
@end
@implementation LocalOnly
- (NSURLSessionDataTask *)dataTaskWithRequest:(NSMutableURLRequest *)request {
    captured = request;
    return (NSURLSessionDataTask *)self;
}
- (void)resume { starts++; }
- (void)invalidateAndCancel { stops++; }
@end

@interface NSURLSession (OfflineTest)
+ (NSURLSession *)localFixture:(NSURLSessionConfiguration *)config delegate:(id)d delegateQueue:(NSOperationQueue *)q;
@end
@implementation NSURLSession (OfflineTest)
+ (NSURLSession *)localFixture:(NSURLSessionConfiguration *)config delegate:(id)d delegateQueue:(NSOperationQueue *)q {
    assert(!config.HTTPCookieStorage && !config.HTTPShouldSetCookies && !config.URLCache && !config.URLCredentialStorage);
    assert(config.timeoutIntervalForResource == 90);
    return (NSURLSession *)[LocalOnly new];
}
@end
#define sessionWithConfiguration localFixture
#import "Chat.m"
#undef sessionWithConfiguration

static NSDictionary *last;
static int replies;
static ChatReply capture = ^(id value, NSString *error) {
    assert(!error);
    replies++;
    last = value;
};
static NSDictionary *input(NSString *url, NSString *key, BOOL stream) {
    NSDictionary *payload = @{
        @"model": @"demo", @"stream": [NSNumber numberWithBool:stream],
        @"messages": @[@{@"role": @"user", @"content": @"模拟问题"}]
    };
    NSData *data = [NSJSONSerialization dataWithJSONObject:@{@"url":url, @"payload":payload} options:0 error:NULL];
    NSString *envelope = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
    return @{@"id":@"one", @"key":key, @"envelope":envelope};
}
static void expect(NSInteger status) {
    assert([last[@"status"] integerValue] == status);
    if (status != 200) assert(last.count == 1);
}
static void receive(NSString *content) {
    NSData *data = [NSJSONSerialization dataWithJSONObject:@{
        @"choices": @[@{@"message":@{@"content":content, @"reasoning_content":@"推理"}}]
    } options:0 error:NULL];
    [activeChat URLSession:activeChat.session dataTask:(id)captured didReceiveData:data];
    [activeChat URLSession:activeChat.session task:(id)captured didCompleteWithError:nil];
}
int main(void) {
    @autoreleasepool {
        NSString *remote = @"https://mock.invalid/v1/chat/completions";
        NSString *key = @"fixture-only";
        NSDictionary *packet = input(remote,key,0);
        assert(destination(@"http://[::1]:8888/v1/chat/completions",0));
        assert(destination(@"http://localhost:8080/chat/completions",0));
        assert(!destination(@"http://127.0.0.1.example.invalid/chat/completions",1));
        assert(!destination(@"https://mock.invalid/a?b=/chat/completions",1));
        TMGChat(input(@"http://mock.invalid/chat/completions",key,0), capture); expect(400);
        TMGChat(input(remote,@"",0), capture); expect(400);
        TMGChat(input(remote,@"bad\nheader",0), capture); expect(400);
        TMGChat(input(remote,key,1), capture); expect(400);
        assert(starts == 0 && replies == 4);

        TMGChat(packet, capture);
        assert(starts == 1 && replies == 4 && activeChat);
        assert([captured.HTTPMethod isEqualToString:@"POST"]);
        assert([[captured valueForHTTPHeaderField:@"Authorization"] isEqualToString:[@"Bearer " stringByAppendingString:key]]);
        NSString *posted = [[NSString alloc] initWithData:captured.HTTPBody encoding:NSUTF8StringEncoding];
        assert(![posted containsString:key] && ![posted containsString:@"mock.invalid"]);
        TMGChat(packet, capture); expect(409);
        receive(@"文本");
        expect(200);
        assert([last[@"content"] isEqualToString:@"文本"] && last.count == 3 && !activeChat && stops == 1);

        TMGChat(packet, capture);
        receive(key);
        expect(502);
        TMGChat(packet, capture);
        TMGModelTransfer *old = activeChat;
        TMGChat(@{@"cancel":@"different"}, ^(id v,NSString *e){});
        assert(activeChat == old);
        TMGChat(@{@"cancel":@"one"}, ^(id v,NSString *e){});
        expect(499);
        assert(!activeChat);

        TMGChat(input(@"http://127.0.0.1:8080/v1/chat/completions",@"",0), capture);
        assert(![captured valueForHTTPHeaderField:@"Authorization"]);
        int count = replies;
        [old URLSession:activeChat.session task:(id)captured didCompleteWithError:nil];
        assert(activeChat && replies == count);
        __block BOOL denied = 0;
        [activeChat URLSession:activeChat.session task:(id)captured willPerformHTTPRedirection:(id)captured
                    newRequest:captured completionHandler:^(NSURLRequest *next) { denied = !next; }];
        assert(denied);
        expect(302);
        TMGChat(packet, capture);
        [activeChat URLSession:activeChat.session dataTask:(id)captured
                didReceiveData:[NSMutableData dataWithLength:MaxResponse + 1]];
        expect(413);
        assert(!activeChat && starts == stops);
    }
    return 0;
}
`

test(
  'macOS 原生桥离线验证地址、密钥、并发、取消、响应大小和重定向',
  {
    skip: process.platform === 'darwin' ? false : '需要 macOS Foundation 和 Xcode 命令行工具',
  },
  () => {
    const folder = mkdtempSync(join(tmpdir(), 'tmg-chat-test-'))
    const binary = join(folder, 'chat-test')
    try {
      const built = spawnSync(
        'xcrun',
        [
          'clang',
          '-x',
          'objective-c',
          '-fobjc-arc',
          '-fblocks',
          '-framework',
          'Foundation',
          '-I',
          import.meta.dirname,
          '-o',
          binary,
          '-',
        ],
        { input: source, encoding: 'utf8' },
      )
      assert.equal(built.status, 0, built.error?.message ?? built.stderr)
      const result = spawnSync(binary, [], { timeout: 10000, encoding: 'utf8' })
      assert.equal(result.status, 0, result.error?.message ?? result.stderr)
    } finally {
      rmSync(binary, { force: true })
      rmdirSync(folder)
    }
  },
)
