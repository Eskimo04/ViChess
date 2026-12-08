#include "vichess_bridge.h"

#include <atomic>
#include <condition_variable>
#include <deque>
#include <fstream>
#include <iostream>
#include <memory>
#include <mutex>
#include <streambuf>
#include <string>
#include <thread>
#include <utility>

#include "stockfish/attacks.h"
#include "stockfish/misc.h"
#include "stockfish/position.h"
#include "stockfish/tune.h"
#include "stockfish/uci.h"

namespace vichess {
namespace {

class LineQueue {
   public:
    void push(std::string line) {
        {
            std::lock_guard<std::mutex> lock(mutex_);
            lines_.push_back(std::move(line));
        }
        cv_.notify_all();
    }

    // Blocks until one line is available.
    std::string pop_one() {
        std::unique_lock<std::mutex> lock(mutex_);
        cv_.wait(lock, [this] { return !lines_.empty(); });
        std::string line = std::move(lines_.front());
        lines_.pop_front();
        return line;
    }

    // Blocks until lines are available or `alive` turns false.
    bool pop_many(std::vector<std::string>& out, std::size_t maxLines, const std::atomic<bool>& alive) {
        std::unique_lock<std::mutex> lock(mutex_);
        cv_.wait(lock, [&] { return !lines_.empty() || !alive.load(); });
        if (lines_.empty())
            return false;
        while (!lines_.empty() && out.size() < maxLines)
        {
            out.push_back(std::move(lines_.front()));
            lines_.pop_front();
        }
        return true;
    }

    void wake_all() { cv_.notify_all(); }

   private:
    std::mutex              mutex_;
    std::condition_variable cv_;
    std::deque<std::string> lines_;
};

// The queues and buffers are intentionally leaked: the engine thread can still
// be blocked on them while the process exits, so they must never be destroyed.
LineQueue& input_queue() {
    static auto* queue = new LineQueue();
    return *queue;
}

LineQueue& output_queue() {
    static auto* queue = new LineQueue();
    return *queue;
}

std::atomic<bool>& running_flag() {
    static auto* flag = new std::atomic<bool>(false);
    return *flag;
}

// std::cout replacement: collects characters and pushes complete lines.
class OutputBuffer: public std::streambuf {
   protected:
    int_type overflow(int_type ch) override {
        if (traits_type::eq_int_type(ch, traits_type::eof()))
            return traits_type::not_eof(ch);
        std::lock_guard<std::mutex> lock(mutex_);
        append(traits_type::to_char_type(ch));
        return ch;
    }

    std::streamsize xsputn(const char* s, std::streamsize n) override {
        std::lock_guard<std::mutex> lock(mutex_);
        for (std::streamsize i = 0; i < n; ++i)
            append(s[i]);
        return n;
    }

    int sync() override { return 0; }

   private:
    void append(char c) {
        if (c == '\n')
        {
            if (!line_.empty() && line_.back() == '\r')
                line_.pop_back();
            output_queue().push(std::move(line_));
            line_.clear();
        }
        else
            line_.push_back(c);
    }

    std::mutex  mutex_;
    std::string line_;
};

// std::cin replacement: blocks until the app queues a command.
class InputBuffer: public std::streambuf {
   protected:
    int_type underflow() override {
        if (gptr() < egptr())
            return traits_type::to_int_type(*gptr());
        current_ = input_queue().pop_one();
        current_.push_back('\n');
        setg(current_.data(), current_.data(), current_.data() + current_.size());
        return traits_type::to_int_type(*gptr());
    }

   private:
    std::string current_;
};

std::mutex& start_mutex() {
    static auto* m = new std::mutex();
    return *m;
}

bool& started_flag() {
    static auto* started = new bool(false);
    return *started;
}

void engine_main() {
    using namespace Stockfish;

    Attacks::init();
    Position::init();

    static char  arg0[] = "stockfish";
    static char* argv[] = {arg0, nullptr};

    auto uci = std::make_unique<UCIEngine>(CommandLine(1, argv));
    Tune::init(uci->engine_options());
    uci->loop();  // Returns after "quit".

    running_flag().store(false);
    output_queue().wake_all();
}

}  // namespace

std::string engine_start(const std::string& networkPath) {
    std::lock_guard<std::mutex> lock(start_mutex());
    if (started_flag())
        return "";

    {
        std::ifstream file(networkPath, std::ios::binary | std::ios::ate);
        if (!file)
            return "Neural network file not found: " + networkPath;
        if (file.tellg() < std::streamoff(1024 * 1024))
            return "Neural network file is truncated: " + networkPath;
    }

    static auto* out = new OutputBuffer();
    static auto* in  = new InputBuffer();
    std::cout.rdbuf(out);
    std::cin.rdbuf(in);

    // The first command the UCI loop processes loads the bundled network, so no
    // search can ever start without it.
    input_queue().push("setoption name EvalFile value " + networkPath);

    running_flag().store(true);
    started_flag() = true;
    std::thread(engine_main).detach();
    return "";
}

void engine_send(const std::string& command) {
    if (!started_flag())
        return;
    // Every command must be a single line, otherwise the loop would split it.
    std::string line;
    line.reserve(command.size());
    for (char c : command)
        if (c != '\n' && c != '\r')
            line.push_back(c);
    input_queue().push(std::move(line));
}

bool engine_read_lines(std::vector<std::string>& out, std::size_t maxLines) {
    return output_queue().pop_many(out, maxLines == 0 ? 1 : maxLines, running_flag());
}

bool engine_is_running() { return running_flag().load(); }

unsigned engine_hardware_concurrency() {
    unsigned n = std::thread::hardware_concurrency();
    return n == 0 ? 1 : n;
}

}  // namespace vichess
