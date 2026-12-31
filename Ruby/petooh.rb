#!/usr/bin/env ruby
# frozen_string_literal: true

module PETOOH
  extend self

  COMMAND = /\G(Kudah|kudah|Ko|kO|Kukarek|kukarek|Kud|kud)[ \t\r\n-]*/
  TAPE_SIZE = 65_536

  def parse(io)
    source = io.read.b
    offset = /\A(?:\xEF\xBB\xBF)?[ \t\r\n-]*/n.match(source).end(0)
    program = []
    while (token = COMMAND.match(source, offset))
      program << token[1]
      offset = token.end(0)
    end
    raise ArgumentError, "Invalid command at instruction #{program.size + 1}" unless offset == source.bytesize

    program
  end

  def run(program, debug = false)
    jumps = loop_jumps(program)
    cells = Array.new(TAPE_SIZE, 0)
    pointer = 0
    pc = 0

    while pc < program.size
      command = program[pc]
      if debug
        $stderr.puts "MEM: #{cells[[pointer - 7, 0].max, 16].join(' ')}"
        $stderr.puts "PC: #{pc} (#{command})"
        $stderr.puts "DP: #{pointer} (#{cells[pointer]})"
      end

      case command
      when "Kudah"
        raise RangeError, "Cannot move right of the last cell" if pointer == TAPE_SIZE - 1

        pointer += 1
      when "kudah"
        raise RangeError, "Cannot move left of the first cell" if pointer.zero?

        pointer -= 1
      when "Ko"
        cells[pointer] = (cells[pointer] + 1) % 256
      when "kO"
        cells[pointer] = (cells[pointer] - 1) % 256
      when "Kukarek"
        $stdout.putc(cells[pointer])
        $stdout.flush
      when "kukarek"
        cells[pointer] = $stdin.getbyte || 0
      when "Kud"
        pc = jumps[pc] if cells[pointer].zero?
      when "kud"
        pc = jumps[pc] unless cells[pointer].zero?
      end
      pc += 1
    end
  end

  private

  def loop_jumps(program)
    openings = []
    jumps = {}
    program.each_with_index do |command, index|
      case command
      when "Kudah", "kudah", "Ko", "kO", "Kukarek", "kukarek"
        next
      when "Kud"
        openings << index
      when "kud"
        start = openings.pop
        raise ArgumentError, "Unexpected kud at instruction #{index + 1}" unless start

        jumps[start] = index
        jumps[index] = start
      else
        raise ArgumentError, "Invalid command at instruction #{index + 1}"
      end
    end

    raise ArgumentError, "Unmatched Kud at instruction #{openings.last + 1}" unless openings.empty?

    jumps
  end
end

if $PROGRAM_NAME == __FILE__
  $stdin.binmode
  $stdout.binmode
  usage = "Usage: ruby #{File.basename(__FILE__)} file"
  case ARGV
  in ["-h" | "--help"]
    puts usage
  in [path] unless path.empty?
    begin
      program = File.open(path, "rb") { |io| PETOOH.parse(io) }
    rescue SystemCallError, IOError
      abort "Cannot read file: #{path}"
    rescue ArgumentError => error
      abort error.message
    end

    begin
      PETOOH.run(program)
    rescue ArgumentError, RangeError => error
      abort error.message
    rescue SystemCallError, IOError => error
      abort "I/O error: #{error.message}"
    end
  else
    abort usage
  end
end
