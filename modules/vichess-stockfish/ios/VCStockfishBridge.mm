#import "VCStockfishBridge.h"

#include <string>
#include <vector>

#include "../cpp/vichess_bridge.h"

static NSString *VCStringFromStd(const std::string &value) {
  NSString *result = [[NSString alloc] initWithBytes:value.data()
                                              length:value.size()
                                            encoding:NSUTF8StringEncoding];
  if (result == nil) {
    result = [[NSString alloc] initWithBytes:value.data()
                                      length:value.size()
                                    encoding:NSISOLatin1StringEncoding];
  }
  return result ?: @"";
}

@implementation VCStockfishBridge

+ (nullable NSString *)startWithNetworkPath:(NSString *)path {
  std::string error = vichess::engine_start(std::string(path.UTF8String ?: ""));
  if (error.empty()) {
    return nil;
  }
  return VCStringFromStd(error);
}

+ (void)send:(NSString *)command {
  vichess::engine_send(std::string(command.UTF8String ?: ""));
}

+ (nullable NSString *)readLines {
  std::vector<std::string> lines;
  if (!vichess::engine_read_lines(lines, 256)) {
    return nil;
  }
  std::string joined;
  for (size_t i = 0; i < lines.size(); ++i) {
    if (i > 0) {
      joined.push_back('\n');
    }
    joined += lines[i];
  }
  return VCStringFromStd(joined);
}

+ (BOOL)isRunning {
  return vichess::engine_is_running() ? YES : NO;
}

+ (NSInteger)hardwareConcurrency {
  return (NSInteger)vichess::engine_hardware_concurrency();
}

@end
