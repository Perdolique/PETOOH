# PETOOH in Perl 🐓

The `use v` declaration at the top of [petooh.pl](petooh.pl) sets the minimum Perl version. Run these commands in a POSIX shell from the `Perl` directory.

```sh
perl petooh.pl ../test.koko
printf K | perl petooh.pl ../tests/io/echo.koko
prove -v t
```

The rooster crows `PETOOH` in six bytes. He only adds a newline if the program asks for one.

Give him one program file. The [echo chick](../tests/io/echo.koko) reads the `K` from standard input with `kukarek` and writes it back with `Kukarek`. At the end of input each read gives the chick a zero byte.

The rooster checks the [whole program](../SPEC.md#grammar) before he reads any data. On error he writes a message to stderr and exits with code 1. Bytes already sent to stdout stay there.
