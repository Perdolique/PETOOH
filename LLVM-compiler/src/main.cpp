#include "input.hpp"
#include "ir.hpp"

#include <fstream>
#include <string>
#include <utility>

#include <llvm/Bitcode/BitcodeWriter.h>
#include <llvm/IR/LLVMContext.h>
#include <llvm/IR/Module.h>
#include <llvm/IR/Verifier.h>
#include <llvm/Support/CommandLine.h>
#include <llvm/Support/Error.h>
#include <llvm/Support/raw_ostream.h>
#include <llvm/TargetParser/Host.h>

namespace cl = llvm::cl;

int main(int argc, char **argv) {
  cl::OptionCategory options("PETOOH options");
  cl::opt<std::string> inputPath(cl::Positional, cl::desc("<input file>"),
                                 cl::Required, cl::cat(options));
  cl::opt<std::string> outputPath("o", cl::desc("Output bitcode file"),
                                  cl::value_desc("filename"), cl::Required,
                                  cl::cat(options));
  cl::opt<unsigned> byteCount(
      "b", cl::desc("Memory size in bytes (default: 32768)"),
      cl::value_desc("bytes"), cl::init(32768), cl::cat(options));
  cl::HideUnrelatedOptions(options);
  cl::ParseCommandLineOptions(argc, argv, "PETOOH compiler to LLVM bitcode\n");

  if (byteCount == 0) {
    llvm::errs() << "Memory size must be positive\n";
    return 1;
  }
  std::ifstream input(inputPath);
  if (!input) {
    llvm::errs() << "Failed to open input file: " << inputPath << '\n';
    return 1;
  }
  const auto instructions = readAndCheckInstructions(input);
  if (!instructions) {
    llvm::errs() << instructions.error() << '\n';
    return 1;
  }

  llvm::LLVMContext context;
  llvm::Module module("main", context);
  module.setTargetTriple(llvm::Triple(llvm::sys::getDefaultTargetTriple()));
  emitProgram(module, *instructions, byteCount);
  if (llvm::verifyModule(module, &llvm::errs()))
    return 1;

  if (auto error = llvm::writeToOutput(outputPath, [&](llvm::raw_ostream &out) {
        llvm::WriteBitcodeToFile(module, out);
        return llvm::Error::success();
      })) {
    llvm::errs() << "Failed to write output file: "
                 << llvm::toString(std::move(error)) << '\n';
    return 1;
  }
  return 0;
}
