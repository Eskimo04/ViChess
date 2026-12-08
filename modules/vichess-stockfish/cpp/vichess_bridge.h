// ViChess <-> Stockfish bridge.
//
// Stockfish is a UCI engine: it reads text commands from std::cin and writes
// text lines to std::cout. The bridge replaces the stream buffers of std::cin
// and std::cout with in-memory queues and runs the normal UCI loop on its own
// thread, so the app talks to the engine exactly like a GUI talks to the
// command-line program, without spawning a process (iOS forbids that).
#pragma once

#include <cstddef>
#include <string>
#include <vector>

namespace vichess {

// Starts the engine thread (only the first call does anything). `networkPath`
// is the absolute path of the NNUE file. Returns "" on success, otherwise a
// human readable error.
std::string engine_start(const std::string& networkPath);

// Queues one UCI command (without the trailing newline).
void engine_send(const std::string& command);

// Blocks until output is available, then moves up to `maxLines` lines into
// `out`. Returns false once the engine has stopped and no output is left.
bool engine_read_lines(std::vector<std::string>& out, std::size_t maxLines);

bool engine_is_running();

unsigned engine_hardware_concurrency();

}  // namespace vichess
