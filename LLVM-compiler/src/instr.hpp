#pragma once

enum class Instr {
  INC_POS,
  DEC_POS,
  INC_BYTE,
  DEC_BYTE,
  OUTPUT,
  INPUT,
  LOOP_START,
  LOOP_END
};
