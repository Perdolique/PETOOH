#include "input.hpp"

#include <algorithm>
#include <format>
#include <istream>
#include <iterator>
#include <string_view>

namespace {
struct Command {
  std::string_view text;
  Instr instruction;
};

// Match pointer moves before the loop commands that prefix them.
constexpr Command commands[] = {
    {"Kudah", Instr::INC_POS},  {"kudah", Instr::DEC_POS},
    {"Ko", Instr::INC_BYTE},    {"kO", Instr::DEC_BYTE},
    {"Kukarek", Instr::OUTPUT}, {"kukarek", Instr::INPUT},
    {"Kud", Instr::LOOP_START}, {"kud", Instr::LOOP_END},
};

struct Position {
  std::size_t line;
  std::size_t column;
};
} // namespace

std::expected<std::vector<Instr>, std::string>
readAndCheckInstructions(std::istream &input) {
  std::vector<Instr> instructions;
  std::vector<Position> openings;
  std::string errors;
  std::string line;
  for (std::size_t number = 1; std::getline(input, line); ++number) {
    std::string_view rest = line;
    if (number == 1 && rest.starts_with("\xEF\xBB\xBF"))
      rest.remove_prefix(3);
    while (!rest.empty()) {
      if (std::string_view(" \t\r-").contains(rest.front())) {
        rest.remove_prefix(1);
        continue;
      }

      const auto column = line.size() - rest.size() + 1;
      const auto *command = std::ranges::find_if(
          commands, [rest](auto &cmd) { return rest.starts_with(cmd.text); });
      if (command == std::end(commands))
        return std::unexpected(
            std::format("Illegal character at line {}:{}", number, column));

      if (command->instruction == Instr::LOOP_START) {
        openings.push_back({number, column});
      } else if (command->instruction == Instr::LOOP_END) {
        if (openings.empty())
          errors +=
              std::format("Unopened loop at line {}:{}\n", number, column);
        else
          openings.pop_back();
      }
      instructions.push_back(command->instruction);
      rest.remove_prefix(command->text.size());
    }
  }
  if (input.bad())
    return std::unexpected("Failed to read input file");
  for (const auto &[number, column] : openings)
    errors += std::format("Unclosed loop at line {}:{}\n", number, column);
  if (!errors.empty()) {
    errors.pop_back();
    return std::unexpected(errors);
  }
  return instructions;
}
