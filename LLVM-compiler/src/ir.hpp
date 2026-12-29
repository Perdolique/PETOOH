#pragma once

#include "instr.hpp"

#include <span>

namespace llvm {
class Module;
}

void emitProgram(llvm::Module &module, std::span<const Instr> instructions,
                 unsigned byteCount);
