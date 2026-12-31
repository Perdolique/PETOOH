# PETOOH in Ruby 🐓

Use the Ruby version in [.ruby-version](.ruby-version). The tests use Minitest, which comes with Ruby.

Run these commands in a POSIX shell from the `Ruby` directory.

```sh
ruby petooh.rb ../test.koko
printf K | ruby petooh.rb ../tests/io/echo.koko
ruby petooh.rb --help
ruby test_petooh.rb
```

The rooster crows `PETOOH` without a trailing newline. The [echo chick](../tests/io/echo.koko) reads the `K` from standard input and writes it back. Each `kukarek` at the end of input stores zero.

The rooster checks the [whole program](../SPEC.md#grammar) before he reads any data. Keep each call in one piece. `Ko-Ko` adds two eggs, while `K-o` is a syntax error.

Each run starts at cell 0 on a fresh tape of 65,536 cells. A step off either end stops the program at once. The interpreter reports errors on stderr and exits with code 1. Bytes already sent to stdout stay there.

The original Ruby interpreter came from [petooh-gpl at commit 384cd99](https://github.com/LavirtheWhiolet/petooh-gpl/commit/384cd996a2c7246d2a9905b3e9f24c5eb941539d).
