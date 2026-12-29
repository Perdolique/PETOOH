#include "ir.hpp"

#include <vector>

#include <llvm/IR/IRBuilder.h>
#include <llvm/IR/Module.h>

void emitProgram(llvm::Module &module, std::span<const Instr> instructions,
                 unsigned byteCount) {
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
  auto putcharFn = module.getOrInsertFunction("putchar", i32, i32);
  auto *mainFn =
      llvm::Function::Create(llvm::FunctionType::get(i32, false),
                             llvm::Function::ExternalLinkage, "main", module);
  auto block = [&](const char *name) {
    return llvm::BasicBlock::Create(context, name, mainFn);
  };
  builder.SetInsertPoint(block("entry"));
  auto *position = builder.CreateAlloca(i64, nullptr, "position");
  builder.CreateStore(zero, position);

  auto cell = [&] {
    auto *index = builder.CreateLoad(i64, position);
    return builder.CreateInBoundsGEP(tapeType, tape, {zero, index});
  };
  auto *outOfBounds = block("out.of.bounds");
  auto move = [&](bool right) {
    auto *index = builder.CreateLoad(i64, position);
    auto *next = right ? builder.CreateAdd(index, builder.getInt64(1))
                       : builder.CreateSub(index, builder.getInt64(1));
    auto *valid = block("in.bounds");
    builder.CreateCondBr(
        builder.CreateICmpULT(next, builder.getInt64(byteCount)), valid,
        outOfBounds);
    builder.SetInsertPoint(valid);
    builder.CreateStore(next, position);
  };

  struct Loop {
    llvm::BasicBlock *test;
    llvm::BasicBlock *end;
  };
  std::vector<Loop> loops;
  for (auto instruction : instructions) {
    switch (instruction) {
    case Instr::INC_POS:
    case Instr::DEC_POS:
      move(instruction == Instr::INC_POS);
      break;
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
      auto *value = builder.CreateLoad(i8, cell());
      builder.CreateCall(putcharFn, {builder.CreateZExt(value, i32)});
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
  builder.SetInsertPoint(outOfBounds);
  builder.CreateRet(builder.getInt32(1));
}
