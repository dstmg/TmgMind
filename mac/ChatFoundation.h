// Shared by Desktop.h and Chat.m. Native macOS builds use the SDK. These
// declarations describe the 64-bit Foundation ABI for cross-compilation.
#pragma once
#if __has_include(<Foundation/Foundation.h>)
#import <Foundation/Foundation.h>
#else
#if defined(__arm64__) || defined(__aarch64__)
typedef _Bool BOOL;
#else
typedef signed char BOOL;
#endif
typedef unsigned long NSUInteger;
typedef long NSInteger;
typedef unsigned short unichar;
typedef NSInteger NSURLSessionResponseDisposition;
enum { NSURLSessionResponseCancel = 0, NSURLSessionResponseAllow = 1, NSUTF8StringEncoding = 4 };
enum { NSURLErrorTimedOut = -1001 };
#define nil ((id)0)
#define NULL ((void *)0)
@class NSData, NSString, NSNumber, NSURL, NSURLResponse, NSHTTPURLResponse, NSError;
@class NSOperationQueue, NSURLSessionTask, NSURLSessionDataTask, NSURLRequest;
@protocol NSURLSessionDataDelegate
@end
__attribute__((objc_root_class))
@interface NSObject {
    Class isa;
}
+ (instancetype)new;
+ (Class)class;
- (BOOL)isKindOfClass:(Class)c;
@end
@interface NSString : NSObject
@property(readonly) NSUInteger length;
@property(readonly) NSString *lowercaseString;
- (unichar)characterAtIndex:(NSUInteger)i;
- (BOOL)isEqualToString:(NSString *)s;
- (BOOL)hasSuffix:(NSString *)s;
- (BOOL)hasPrefix:(NSString *)s;
- (BOOL)containsString:(NSString *)s;
- (NSData *)dataUsingEncoding:(NSUInteger)encoding;
- (NSString *)stringByAppendingString:(NSString *)s;
@end
@interface NSNumber : NSObject
+ (NSNumber *)numberWithInteger:(NSInteger)i;
@property(readonly) NSInteger integerValue;
@property(readonly) const char *objCType;
@property(readonly) BOOL boolValue;
@end
@interface NSDictionary : NSObject
+ (instancetype)dictionaryWithObjects:(const id [])objects forKeys:(const id [])keys count:(NSUInteger)count;
@property(readonly) NSUInteger count;
- (id)objectForKeyedSubscript:(id)key;
@end
@interface NSArray : NSObject
@property(readonly) NSUInteger count;
- (id)objectAtIndexedSubscript:(NSUInteger)i;
@end
@interface NSData : NSObject
@property(readonly) NSUInteger length;
@end
@interface NSMutableData : NSData
- (void)appendData:(NSData *)other;
@end
@interface NSError : NSObject
@property(readonly) NSInteger code;
@end
@interface NSNull : NSObject
+ (NSNull *)null;
@end
@interface NSJSONSerialization : NSObject
+ (id)JSONObjectWithData:(NSData *)data options:(NSUInteger)options error:(NSError **)error;
+ (NSData *)dataWithJSONObject:(id)object options:(NSUInteger)options error:(NSError **)error;
@end
@interface NSURL : NSObject
+ (instancetype)URLWithString:(NSString *)value;
@property(readonly) NSString *host, *scheme, *path, *user, *password, *query, *fragment;
@property(readonly) NSNumber *port;
@end
@interface NSOperationQueue : NSObject
+ (NSOperationQueue *)mainQueue;
@end
@interface NSURLRequest : NSObject
@end
@interface NSMutableURLRequest : NSURLRequest
+ (instancetype)requestWithURL:(NSURL *)url;
@property(copy) NSString *HTTPMethod;
@property(copy) NSData *HTTPBody;
- (void)setValue:(NSString *)value forHTTPHeaderField:(NSString *)name;
@end
@interface NSURLSessionConfiguration : NSObject
+ (NSURLSessionConfiguration *)ephemeralSessionConfiguration;
@property(strong) id HTTPCookieStorage, URLCache, URLCredentialStorage;
@property(copy) NSDictionary *connectionProxyDictionary;
@property BOOL HTTPShouldSetCookies;
@property double timeoutIntervalForRequest, timeoutIntervalForResource;
@end
@interface NSURLSessionTask : NSObject
- (void)resume;
@end
@interface NSURLSessionDataTask : NSURLSessionTask
@end
@interface NSURLResponse : NSObject
@property(readonly) long long expectedContentLength;
@end
@interface NSHTTPURLResponse : NSURLResponse
@property(readonly) NSInteger statusCode;
@end
@interface NSURLSession : NSObject
+ (NSURLSession *)sessionWithConfiguration:(NSURLSessionConfiguration *)config delegate:(id)delegate
                              delegateQueue:(NSOperationQueue *)queue;
- (NSURLSessionDataTask *)dataTaskWithRequest:(NSURLRequest *)request;
- (void)invalidateAndCancel;
@end
#endif
