# frozen_string_literal: true

require "minitest/autorun"
require "tempfile"
require_relative "petooh"

class PetoohTest < Minitest::Test
  SCRIPT = File.join(__dir__, "petooh.rb")
  EXAMPLE = File.expand_path("../test.koko", __dir__)
  USAGE = "Usage: ruby petooh.rb file"

  def test_shared_programs
    suite = File.expand_path("../tests", __dir__)
    result = /(?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+)/
    seen = {}
    unexpected = []
    File.foreach(File.join(suite, "cases.txt"), chomp: true) do |line|
      row = %r{\A([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) (#{result})\z}.match(line)
      refute_nil row, "Invalid case: #{line}"
      name, input, expected = row.captures
      refute seen.key?(name), "Duplicate case: #{name}"
      seen[name] = true
      data = input == "-" ? File::NULL : File.join(suite, input)
      assert File.file?(data), "Invalid input file: #{data}" unless input == "-"
      stdout, stderr, status = run_cli(File.join(suite, "#{name}.koko"), input: data)
      outcome = case [status.exitstatus, stderr]
                in [0, ""] then "ok"
                in [1, /\A(?:Unexpected kud|Unmatched Kud|Invalid command) at instruction \d+\n\z/]
                  "syntax"
                in [1, /\ACannot move (?:left of the first|right of the last) cell\n\z/]
                  "runtime"
                else
                  flunk "#{name}: CLI failed (#{status}): #{stderr}"
                end
      bytes = stdout.empty? ? "-" : stdout.unpack1("H*").upcase
      actual = "#{outcome} #{bytes}"
      detail = "#{name}: expected #{expected}, got #{actual}"
      puts detail
      unexpected << detail if actual != expected
    end

    refute_empty seen, "Empty PETOOH test suite"
    if (path = ENV["PETOOH_REPORT"])
      File.binwrite(path, "#{seen.size - unexpected.size} #{seen.size}\n")
    end
    assert_empty unexpected, unexpected.join("\n")
  end

  def test_repository_example
    check_cli(EXAMPLE, output: "PETOOH")
  end

  def test_syntax_error_leaves_input_unread
    File.open(File.join(__dir__, "../tests/io/k.in"), "rb") do |input|
      check_program("kukarek Kukarek Kud", input: input, error: "Unmatched Kud at instruction 3")
      assert_equal "K", input.read
    end
  end

  def test_read_failure_preserves_output
    File.open(File::NULL, "wb") do |input|
      check_program("Kukarek kukarek Kukarek", input: input, output: "\0", error: /\AI\/O error: /)
    end
  end

  def test_write_failure_leaves_input_unread
    File.open(File.join(__dir__, "../tests/io/k.in"), "rb") do |input|
      File.open(File::NULL, "rb") do |read_only|
        check_program("Kukarek kukarek", input: input, redirect: read_only, error: /\AI\/O error: /)
      end
      assert_equal "K", input.read
    end
  end

  def test_empty_loop_keeps_testing_non_zero_cell
    program = %w[Ko Kud kud]
    steps = []
    program.define_singleton_method(:[]) do |pc|
      steps << pc
      throw :stop if steps.size == 5

      super(pc)
    end
    catch(:stop) { PETOOH.run(program) }
    assert_equal [0, 1, 2, 2, 2], steps
  end

  def test_increment_wraps_before_loop
    check_program("Ko" * 256 + "Kud Kukarek kO kud Kukarek", output: "\0")
  end

  def test_loop_at_end_of_input
    check_program("Ko Kud Kudah #{"Ko" * 65} Kukarek kudah kO kud", output: "A")
  end

  def test_nested_loops
    check_program(
      "KoKo Kud Kudah KoKo Kud Kudah #{"Ko" * 16} kudah kO kud " \
      "kudah kO kud Kudah Kudah Ko Kukarek",
      output: "A"
    )
  end

  def test_skip_empty_and_nested_loops
    check_program("Kudkud Kud Ko Kud Ko kud Kukarek kud #{"Ko" * 65} Kukarek", output: "A")
  end

  def test_unmatched_start_before_output
    check_program("Kukarek KudKo", error: "Unmatched Kud at instruction 2")
  end

  def test_unexpected_end
    check_program("kud", error: "Unexpected kud at instruction 1")
  end

  def test_help
    %w[-h --help].each { |flag| check_cli(flag, output: "#{USAGE}\n") }
  end

  def test_missing_argument
    check_cli(error: USAGE)
  end

  def test_extra_argument
    check_cli(EXAMPLE, "extra", error: USAGE)
  end

  def test_missing_file
    path = File.join(__dir__, "missing.koko")
    check_cli(path, error: "Cannot read file: #{path}")
  end

  def test_directory
    check_cli(__dir__, error: "Cannot read file: #{__dir__}")
  end

  def test_debug_trace
    interpreter = Object.new.extend(PETOOH)
    output, trace = capture_io { interpreter.run(%w[Ko Kukarek], true) }
    assert_equal "\x01", output
    assert_includes trace, "MEM: 0 "
    assert_includes trace, "PC: 0 (Ko)\nDP: 0 (0)"
    assert_includes trace, "PC: 1 (Kukarek)\nDP: 0 (1)"
  end

  def test_invalid_instruction_before_output
    assert_silent do
      error = assert_raises(ArgumentError) { PETOOH.run(%w[Kukarek unknown]) }
      assert_equal "Invalid command at instruction 2", error.message
    end
  end

  def test_invalid_instruction_in_skipped_loop
    error = assert_raises(ArgumentError) { PETOOH.run(%w[Kud unknown kud]) }
    assert_equal "Invalid command at instruction 2", error.message
  end

  private

  def check_program(code, **expected)
    Tempfile.create(["test program", ".koko"]) do |file|
      file.binmode
      file.write(code)
      file.close
      check_cli(file.path, **expected)
    end
  end

  def run_cli(*args, input: File::NULL, redirect: nil)
    Tempfile.create("stdout") do |stdout|
      Tempfile.create("stderr") do |stderr|
        pid = Process.spawn(RbConfig.ruby, "-w", SCRIPT, *args, in: input, out: redirect || stdout, err: stderr)
        child = Process.detach(pid)
        unless child.join(10)
          Process.kill("KILL", pid)
          child.join
          flunk "CLI timed out: #{args}"
        end
        [File.binread(stdout.path), File.binread(stderr.path), child.value]
      end
    end
  end

  def check_cli(*args, output: "", error: nil, **io)
    stdout, stderr, status = run_cli(*args, **io)
    assert_equal error ? 1 : 0, status.exitstatus, stderr
    assert_equal output, stdout
    if error.is_a?(Regexp)
      assert_match error, stderr
    else
      assert_equal [error].compact, stderr.lines(chomp: true)
    end
  end
end
