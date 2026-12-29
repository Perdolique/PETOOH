#!/usr/bin/env ruby
# frozen_string_literal: true

module PETOOH
  extend self

  COMMAND = /Kudah|kudah|Ko|kO|Kukarek|Kud|kud/

  def parse(io)
    io.read.scan(COMMAND)
  end

  def run(program, debug = false)
    jumps = loop_jumps(program)
    cells = Array.new(16, 0)
    pointer = 0
    pc = 0

    while pc < program.size
      command = program[pc]
      if debug
        $stderr.puts "MEM: #{cells.join(' ')}"
        $stderr.puts "PC: #{pc} (#{command})"
        $stderr.puts "DP: #{pointer} (#{cells[pointer]})"
      end

      case command
      when "Kudah"
        pointer += 1
        cells.concat(Array.new(16, 0)) if pointer == cells.size
      when "kudah"
        if pointer.zero?
          cells.unshift(0)
        else
          pointer -= 1
        end
      when "Ko"
        cells[pointer] = (cells[pointer] + 1) % 256
      when "kO"
        cells[pointer] = (cells[pointer] - 1) % 256
      when "Kukarek"
        $stdout.putc(cells[pointer])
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
      when "Kudah", "kudah", "Ko", "kO", "Kukarek"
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
  $stdout.binmode
  usage = "Usage: ruby #{File.basename(__FILE__)} file"
  case ARGV
  in ["-h" | "--help"]
    puts usage
  in [path] unless path.empty?
    begin
      program = File.open(path, "rb") { |io| PETOOH.parse(io) }
    rescue SystemCallError
      abort "Cannot read file: #{path}"
    end

    begin
      PETOOH.run(program)
    rescue ArgumentError => error
      abort error.message
    end
  else
    abort usage
  end
end
