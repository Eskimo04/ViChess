#import <Foundation/Foundation.h>

NS_ASSUME_NONNULL_BEGIN

/// Objective-C facade over the C++ Stockfish bridge, callable from Swift.
@interface VCStockfishBridge : NSObject

/// Starts the engine thread once. Returns nil on success or an error message.
+ (nullable NSString *)startWithNetworkPath:(NSString *)path;

/// Queues one UCI command.
+ (void)send:(NSString *)command;

/// Blocks until engine output is available and returns the lines joined by
/// "\n". Returns nil once the engine has stopped.
+ (nullable NSString *)readLines;

+ (BOOL)isRunning;

+ (NSInteger)hardwareConcurrency;

@end

NS_ASSUME_NONNULL_END
