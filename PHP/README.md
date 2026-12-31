# PETOOH in PHP 🐓

Use the PHP CLI version in [.php-version](.php-version). No external packages are required.

Run these commands in a POSIX shell from the `PHP` directory.

```sh
php petooh.php ../test.koko
printf K | php petooh.php ../tests/io/echo.koko
php petooh.php php://stdin < ../test.koko
php tests/cli.php
```

The rooster signs his name with six bytes, `PETOOH`, and leaves the cursor by his tail. Give him a program file and `kukarek` reads one byte from standard input. The [echo chick](../tests/io/echo.koko) sends the `K` straight back.

Use `php://stdin` to feed the program itself through standard input. This leaves no data for the chick. Each `kukarek` stores zero and the program carries on.

The interpreter checks the [whole program](../SPEC.md#grammar) before it reads any data. On error it writes a message to stderr and exits with code 1. Bytes already sent to stdout stay there.
