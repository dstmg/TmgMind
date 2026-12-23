// Only the app's trusted main frame may enter here. WK callbacks and URLSession
// delegate methods run on the main queue. No listener port or on-disk cache.
#import "ChatFoundation.h"

typedef void (^ChatReply)(id, NSString *);
enum { MaxEnvelope = 256 * 1024, MaxResponse = 2 * 1024 * 1024 };

static BOOL isText(id value) { return [value isKindOfClass:[NSString class]]; }
static BOOL isMap(id value) { return [value isKindOfClass:[NSDictionary class]]; }

// The editor submits the canonical URL.href, including expanded IPv4 octets.
static BOOL loopback(NSString *host) {
    if ([host isEqualToString:@"localhost"] || [host isEqualToString:@"::1"] ||
        [host isEqualToString:@"[::1]"]) return 1;
    if (![host hasPrefix:@"127."]) return 0;
    int octet = 0, digits = 0, count = 0;
    for (NSUInteger i = 4; i <= host.length; i++) {
        unichar ch = i == host.length ? '.' : [host characterAtIndex:i];
        if (ch == '.') {
            if (!digits || octet > 255 || ++count > 3) return 0;
            digits = octet = 0;
        } else {
            if (ch < '0' || ch > '9' || ++digits > 3) return 0;
            octet = octet * 10 + ch - '0';
        }
    }
    return count == 3;
}

static NSURL *destination(NSString *raw, BOOL haveKey) {
    if (!isText(raw) || raw.length > 2048 || ![raw hasSuffix:@"/chat/completions"]) return nil;
    for (NSUInteger i = 0; i < raw.length; i++) {
        unichar c = [raw characterAtIndex:i];
        if (c < 33 || c > 126 || c == '\\' || c == '@' || c == '?' ||
            c == '#' || c == '{' || c == '}') return nil;
    }
    NSURL *url = [NSURL URLWithString:raw];
    if (!url.host.length || url.user || url.password || url.query || url.fragment ||
        (url.port && (url.port.integerValue < 1 || url.port.integerValue > 65535)) ||
        ![url.path hasSuffix:@"/chat/completions"]) return nil;
    BOOL local = loopback(url.host.lowercaseString);
    if ([url.scheme isEqualToString:@"https"] && (local || haveKey)) return url;
    return local && [url.scheme isEqualToString:@"http"] ? url : nil;
}

static BOOL validPayload(NSDictionary *payload) {
    if (!isMap(payload)) return 0;
    NSString *model = payload[@"model"];
    NSArray *messages = payload[@"messages"];
    NSNumber *stream = payload[@"stream"];
    if (!isText(model) || !model.length || model.length > 160 ||
        ![messages isKindOfClass:[NSArray class]] || !messages.count || messages.count > 128 ||
        ![stream isKindOfClass:[NSNumber class]] || stream.boolValue ||
        (stream.objCType[0] != 'c' && stream.objCType[0] != 'B')) return 0;
    for (NSUInteger i = 0; i < model.length; i++) {
        unichar ch = [model characterAtIndex:i];
        if (ch <= 32 || ch == 127) return 0;
    }
    for (NSUInteger i = 0; i < messages.count; i++) {
        NSDictionary *message = messages[i];
        if (!isMap(message) || message.count != 2 || !isText(message[@"content"])) return 0;
        NSString *role = message[@"role"];
        if (!isText(role) || !([role isEqualToString:@"user"] || [role isEqualToString:@"assistant"] ||
                               [role isEqualToString:@"system"])) return 0;
    }
    NSDictionary *thinking = payload[@"thinking"];
    if (!thinking) return payload.count == 3;
    return payload.count == 4 && isMap(thinking) && thinking.count == 1 &&
        isText(thinking[@"type"]) && [thinking[@"type"] isEqualToString:@"disabled"];
}

static void statusOnly(ChatReply reply, NSInteger status) {
    reply(@{@"status": [NSNumber numberWithInteger:status]}, nil);
}

// Cancel an oversized response while it is arriving rather than buffering an
// untrusted body in a completion handler. All error paths return only a status.
@interface TMGModelTransfer : NSObject <NSURLSessionDataDelegate>
@property(copy) ChatReply reply;
@property(copy) NSString *requestID;
@property(copy) NSString *key;
@property(strong) NSURLSession *session;
@property(strong) NSMutableData *buffer;
- (void)finish:(NSInteger)status content:(NSString *)content reason:(NSString *)reason;
@end

static TMGModelTransfer *activeChat;

@implementation TMGModelTransfer

- (void)finish:(NSInteger)status content:(NSString *)content reason:(NSString *)reason {
    if (self != activeChat) return;
    ChatReply reply = self.reply;
    self.reply = nil;
    self.key = nil;
    self.buffer = nil;
    [self.session invalidateAndCancel];
    self.session = nil;
    activeChat = nil;
    if (status != 200) statusOnly(reply, status);
    else reply(@{@"status": [NSNumber numberWithInteger:200],
                 @"content": content ?: @"", @"reason": reason ?: @""}, nil);
}

- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
    willPerformHTTPRedirection:(NSHTTPURLResponse *)response newRequest:(NSURLRequest *)request
             completionHandler:(void (^)(NSURLRequest *))completionHandler {
    completionHandler(nil);
    [self finish:302 content:nil reason:nil];
}

- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task
    didReceiveResponse:(NSURLResponse *)response
     completionHandler:(void (^)(NSURLSessionResponseDisposition))completionHandler {
    NSInteger code = [response isKindOfClass:[NSHTTPURLResponse class]] ?
        ((NSHTTPURLResponse *)response).statusCode : 502;
    if (self != activeChat || code < 200 || code >= 300 || response.expectedContentLength > MaxResponse) {
        completionHandler(NSURLSessionResponseCancel);
        if (code >= 200 && code < 300) code = 413;
        [self finish:(code >= 300 && code < 600 ? code : 502) content:nil reason:nil];
        return;
    }
    completionHandler(NSURLSessionResponseAllow);
}

- (void)URLSession:(NSURLSession *)session dataTask:(NSURLSessionDataTask *)task
    didReceiveData:(NSData *)data {
    if (self != activeChat) return;
    if (data.length > MaxResponse - self.buffer.length) {
        [self finish:413 content:nil reason:nil];
        return;
    }
    [self.buffer appendData:data];
}

- (void)URLSession:(NSURLSession *)session task:(NSURLSessionTask *)task
    didCompleteWithError:(NSError *)error {
    if (self != activeChat) return;
    if (error) {
        [self finish:(error.code == NSURLErrorTimedOut ? 504 : 502) content:nil reason:nil];
        return;
    }
    NSDictionary *root = [NSJSONSerialization JSONObjectWithData:self.buffer options:0 error:NULL];
    NSArray *choices = isMap(root) && (!root[@"error"] || root[@"error"] == [NSNull null]) ?
        root[@"choices"] : nil;
    NSDictionary *first = [choices isKindOfClass:[NSArray class]] && choices.count ? choices[0] : nil;
    NSDictionary *message = isMap(first) ? first[@"message"] : nil;
    NSString *content = isMap(message) ? message[@"content"] : nil;
    NSString *reason = isMap(first) ? first[@"finish_reason"] : nil;
    if (isText(reason) && ([reason isEqualToString:@"length"] || [reason isEqualToString:@"content_filter"])) {
        [self finish:200 content:nil reason:reason];
    } else if (!isText(content) || (self.key.length >= 8 && [content containsString:self.key])) {
        [self finish:502 content:nil reason:nil];
    } else if (content.length > 12000) {
        [self finish:200 content:nil reason:@"length"];
    } else {
        [self finish:200 content:content reason:nil];
    }
}
@end

void TMGCancelChat(void) {
    [activeChat finish:499 content:nil reason:nil];
}

// The key is kept outside the model payload. Only a valid Chat Completions
// request may leave the process. Never return service exceptions or headers.
void TMGChat(id body, ChatReply reply) {
    if (!isMap(body)) return statusOnly(reply, 400);
    NSDictionary *input = body;
    if (input.count == 1 && isText(input[@"cancel"])) {
        if ([activeChat.requestID isEqualToString:input[@"cancel"]]) TMGCancelChat();
        return statusOnly(reply, 200);
    }
    if (activeChat) return statusOnly(reply, 409);
    NSString *identifier = input[@"id"], *key = input[@"key"], *envelope = input[@"envelope"];
    if (input.count != 3 || !isText(identifier) || !identifier.length || identifier.length > 32 ||
        !isText(key) || key.length > 2048 || !isText(envelope)) return statusOnly(reply, 400);
    for (NSUInteger i = 0; i < key.length; i++) {
        unichar c = [key characterAtIndex:i];
        if (c < 33 || c > 126 || c == ',') return statusOnly(reply, 400);
    }
    if (envelope.length > MaxEnvelope) return statusOnly(reply, 413);
    NSData *data = [envelope dataUsingEncoding:NSUTF8StringEncoding];
    if (!data.length) return statusOnly(reply, 400);
    if (data.length > MaxEnvelope) return statusOnly(reply, 413);
    NSDictionary *root = [NSJSONSerialization JSONObjectWithData:data options:0 error:NULL];
    if (!isMap(root) || root.count != 2 || !validPayload(root[@"payload"])) return statusOnly(reply, 400);
    NSURL *url = destination(root[@"url"], key.length > 0);
    if (!url) return statusOnly(reply, 400);
    NSData *payload = [NSJSONSerialization dataWithJSONObject:root[@"payload"] options:0 error:NULL];
    if (!payload.length) return statusOnly(reply, 400);
    if (payload.length > MaxEnvelope) return statusOnly(reply, 413);
    NSMutableURLRequest *request = [NSMutableURLRequest requestWithURL:url];
    request.HTTPMethod = @"POST";
    request.HTTPBody = payload;
    [request setValue:@"application/json" forHTTPHeaderField:@"Content-Type"];
    if (key.length)
        [request setValue:[@"Bearer " stringByAppendingString:key] forHTTPHeaderField:@"Authorization"];

    NSURLSessionConfiguration *config = [NSURLSessionConfiguration ephemeralSessionConfiguration];
    config.HTTPShouldSetCookies = 0;
    config.HTTPCookieStorage = nil;
    config.URLCredentialStorage = nil;
    config.URLCache = nil;
    config.connectionProxyDictionary = [NSDictionary new];
    config.timeoutIntervalForRequest = 90;
    config.timeoutIntervalForResource = 90;
    TMGModelTransfer *client = [TMGModelTransfer new];
    client.requestID = identifier;
    client.key = key;
    client.reply = reply;
    client.buffer = [NSMutableData new];
    client.session = [NSURLSession sessionWithConfiguration:config delegate:client
                                             delegateQueue:[NSOperationQueue mainQueue]];
    activeChat = client;
    [[client.session dataTaskWithRequest:request] resume];
}
