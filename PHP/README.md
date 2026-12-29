# PETOOH in PHP

Use the PHP CLI version in [.php-version](.php-version). No external packages are required.

Run these commands from the `PHP` directory.

```sh
php petooh.php ../test.koko
php tests/cli.php
```

The example prints `PETOOH` without a trailing newline.

Pass `php://stdin` as the file name to read from standard input.

The interpreter reports errors on stderr and exits with code 1.
