#include "ir.hpp"

#include <algorithm>
#include <cstddef>
#include <vector>

#include <llvm/IR/IRBuilder.h>
#include <llvm/IR/Module.h>

void emitProgram(llvm::Module &module, std::span<const Instr> instructions) {
  constexpr auto byteCount = 65536;
  auto &context = module.getContext();
  llvm::IRBuilder<> builder(context);
  auto *i8 = builder.getInt8Ty();
  auto *i32 = builder.getInt32Ty();
  auto *i64 = builder.getInt64Ty();
  auto *zero = builder.getInt64(0);
  auto *tapeType = llvm::ArrayType::get(i8, byteCount);
  auto *tape = new llvm::GlobalVariable(
      module, tapeType, false, llvm::GlobalValue::PrivateLinkage,
      llvm::ConstantAggregateZero::get(tapeType), "tape");
  const auto &target = module.getTargetTriple();
  const bool windows = target.isOSWindows();
  auto *sizeType = !windows && target.isArch64Bit() ? i64 : i32;
  auto *ioType = llvm::FunctionType::get(
      sizeType, {i32, builder.getPtrTy(), sizeType}, false);
  auto readFn = module.getOrInsertFunction(windows ? "_read" : "read", ioType);
  auto writeFn =
      module.getOrInsertFunction(windows ? "_write" : "write", ioType);
  auto *oneByte = llvm::ConstantInt::get(sizeType, 1);
  auto *mainFn =
      llvm::Function::Create(llvm::FunctionType::get(i32, false),
                             llvm::Function::ExternalLinkage, "main", module);
  auto block = [&](const char *name) {
    return llvm::BasicBlock::Create(context, name, mainFn);
  };
  builder.SetInsertPoint(block("entry"));
  auto *position = builder.CreateAlloca(i64, nullptr, "position");
  builder.CreateStore(zero, position);

  auto binaryMode = [&](Instr operation, unsigned fd) -> llvm::Value * {
    if (!windows || !std::ranges::contains(instructions, operation))
      return nullptr;
    constexpr auto binary = 0x8000; // _O_BINARY in the Windows C runtime.
    auto mode = module.getOrInsertFunction("_setmode", i32, i32, i32);
    auto *previous = builder.CreateCall(
        mode, {builder.getInt32(fd), builder.getInt32(binary)});
    return builder.CreateICmpSGE(previous, builder.getInt32(0));
  };
  auto *inputReady = binaryMode(Instr::INPUT, 0);
  auto *outputReady = binaryMode(Instr::OUTPUT, 1);

  auto cell = [&] {
    auto *index = builder.CreateLoad(i64, position);
    return builder.CreateInBoundsGEP(tapeType, tape, {zero, index});
  };
  auto *failure = block("failure");
  auto require = [&](llvm::Value *condition, const char *name) {
    auto *next = block(name);
    builder.CreateCondBr(condition, next, failure);
    builder.SetInsertPoint(next);
  };
  auto move = [&](bool right, std::size_t steps) {
    auto *index = builder.CreateLoad(i64, position);
    auto *distance = builder.getInt64(steps);
    auto *next = right ? builder.CreateAdd(index, distance)
                       : builder.CreateSub(index, distance);
    require(builder.CreateICmpULT(next, builder.getInt64(byteCount)),
            "in.bounds");
    builder.CreateStore(next, position);
  };

  struct Loop {
    llvm::BasicBlock *test;
    llvm::BasicBlock *end;
  };
  std::vector<Loop> loops;
  for (std::size_t i = 0; i < instructions.size(); ++i) {
    const auto instruction = instructions[i];
    switch (instruction) {
    case Instr::INC_POS:
    case Instr::DEC_POS: {
      const auto first = i;
      while (i + 1 < instructions.size() && instructions[i + 1] == instruction)
        ++i;
      move(instruction == Instr::INC_POS, i - first + 1);
      break;
    }
    case Instr::INC_BYTE:
    case Instr::DEC_BYTE: {
      auto *ptr = cell();
      auto *value = builder.CreateLoad(i8, ptr);
      auto *one = builder.getInt8(1);
      auto *next = instruction == Instr::INC_BYTE
                       ? builder.CreateAdd(value, one)
                       : builder.CreateSub(value, one);
      builder.CreateStore(next, ptr);
      break;
    }
    case Instr::OUTPUT: {
      if (outputReady)
        require(outputReady, "output.binary");
      auto *written =
          builder.CreateCall(writeFn, {builder.getInt32(1), cell(), oneByte});
      require(builder.CreateICmpEQ(written, oneByte), "write.ok");
      break;
    }
    case Instr::INPUT: {
      if (inputReady)
        require(inputReady, "input.binary");
      auto *ptr = cell();
      builder.CreateStore(builder.getInt8(0), ptr);
      auto *count =
          builder.CreateCall(readFn, {builder.getInt32(0), ptr, oneByte});
      require(builder.CreateICmpSGE(count, llvm::ConstantInt::get(sizeType, 0)),
              "read.ok");
      break;
    }
    case Instr::LOOP_START: {
      auto *test = block("loop.test");
      auto *body = block("loop.body");
      auto *end = block("loop.end");
      loops.push_back({test, end});
      builder.CreateBr(test);
      builder.SetInsertPoint(test);
      auto *value = builder.CreateLoad(i8, cell());
      builder.CreateCondBr(builder.CreateICmpEQ(value, builder.getInt8(0)), end,
                           body);
      builder.SetInsertPoint(body);
      break;
    }
    case Instr::LOOP_END: {
      const auto [test, end] = loops.back();
      loops.pop_back();
      builder.CreateBr(test);
      builder.SetInsertPoint(end);
      break;
    }
    }
  }
  builder.CreateRet(builder.getInt32(0));
  builder.SetInsertPoint(failure);
  builder.CreateRet(builder.getInt32(1));
}
