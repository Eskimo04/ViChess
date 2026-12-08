#include <jni.h>

#include <string>
#include <vector>

#include "../../../../cpp/vichess_bridge.h"

namespace {

std::string to_std_string(JNIEnv* env, jstring value) {
    if (value == nullptr)
        return {};
    const char* chars = env->GetStringUTFChars(value, nullptr);
    std::string result(chars ? chars : "");
    if (chars)
        env->ReleaseStringUTFChars(value, chars);
    return result;
}

// Engine output is plain ASCII, but strip anything that would not be valid
// "modified UTF-8" so NewStringUTF can never abort the VM.
std::string sanitize(const std::string& value) {
    std::string out;
    out.reserve(value.size());
    for (unsigned char c : value)
        if (c != 0 && c < 0x80)
            out.push_back(static_cast<char>(c));
    return out;
}

}  // namespace

extern "C" JNIEXPORT jstring JNICALL
Java_expo_modules_vichessstockfish_StockfishNative_nativeStart(JNIEnv* env, jclass, jstring path) {
    std::string error = vichess::engine_start(to_std_string(env, path));
    if (error.empty())
        return nullptr;
    return env->NewStringUTF(sanitize(error).c_str());
}

extern "C" JNIEXPORT void JNICALL
Java_expo_modules_vichessstockfish_StockfishNative_nativeSend(JNIEnv* env, jclass, jstring command) {
    vichess::engine_send(to_std_string(env, command));
}

extern "C" JNIEXPORT jstring JNICALL
Java_expo_modules_vichessstockfish_StockfishNative_nativeReadLines(JNIEnv* env, jclass) {
    std::vector<std::string> lines;
    if (!vichess::engine_read_lines(lines, 256))
        return nullptr;
    std::string joined;
    for (size_t i = 0; i < lines.size(); ++i)
    {
        if (i > 0)
            joined.push_back('\n');
        joined += lines[i];
    }
    return env->NewStringUTF(sanitize(joined).c_str());
}

extern "C" JNIEXPORT jboolean JNICALL
Java_expo_modules_vichessstockfish_StockfishNative_nativeIsRunning(JNIEnv*, jclass) {
    return vichess::engine_is_running() ? JNI_TRUE : JNI_FALSE;
}

extern "C" JNIEXPORT jint JNICALL
Java_expo_modules_vichessstockfish_StockfishNative_nativeHardwareConcurrency(JNIEnv*, jclass) {
    return static_cast<jint>(vichess::engine_hardware_concurrency());
}
