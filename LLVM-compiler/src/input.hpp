#pragma once

#include "instr.hpp"

#include <expected>
#include <iosfwd>
#include <string>
#include <vector>

std::expected<std::vector<Instr>, std::string>
readAndCheckInstructions(std::istream &input);
