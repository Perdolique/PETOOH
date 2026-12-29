# PETOOH in Ruby

Use the Ruby version in [.ruby-version](.ruby-version). The tests use Minitest, which comes with Ruby.

Run these commands from the `Ruby` directory.

```sh
ruby petooh.rb ../test.koko
ruby petooh.rb --help
ruby test_petooh.rb
```

The example prints `PETOOH` without a trailing newline.

Memory grows in both directions.

The parser skips text between commands. It ignores `K-o` and recognises `Ko`.

The interpreter reports errors on stderr and exits with code 1.

The original Ruby interpreter came from [petooh-gpl at commit 384cd99](https://github.com/LavirtheWhiolet/petooh-gpl/commit/384cd996a2c7246d2a9905b3e9f24c5eb941539d).
