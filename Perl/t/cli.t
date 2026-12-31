use v5.44;

use File::Temp qw(tempdir);
use FindBin qw($Bin);
use IPC::Open3;
use Symbol qw(gensym);
use Test2::V1;

require "$Bin/../petooh.pl";

my $dir = tempdir(CLEANUP => 1);

sub invoke ($input, $output, @args) {
    my $err = gensym;
    my $in = defined $input ? '<&' . fileno($input) : undef;
    my $out = defined $output ? '>&' . fileno($output) : undef;
    my $pid = open3($in, $out, $err, $^X, "$Bin/../petooh.pl", @args);
    local $SIG{ALRM} = sub {
        kill 'KILL', $pid;
        waitpid $pid, 0;
        die "Interpreter timed out: @args";
    };
    alarm 15;
    binmode $out, ':raw' unless defined $output;
    close $in or die $! unless defined $input;
    local $/;
    my $stdout = defined $output ? '' : <$out>;
    my $stderr = <$err>;
    waitpid $pid, 0;
    alarm 0;
    die "Interpreter stopped by signal" if $? & 127;
    return [$? >> 8, $stdout, $stderr];
}

sub run (@args) {
    return invoke(undef, undef, @args);
}

sub program ($source, $input = undef, $output = undef) {
    my $path = "$dir/test program.koko";
    open my $fh, '>:raw', $path or die $!;
    print {$fh} $source;
    close $fh or die $!;
    return invoke($input, $output, $path);
}

T2->is(run("$Bin/../../test.koko"), [0, 'PETOOH', ''], 'repository example');
T2->is(program(('Ko' x 321) . 'Kukarek'), [0, 'A', ''], 'increment wraps');

my $letter = 'Ko' x 65;
T2->is(program("Ko Kud Kudah $letter Kukarek kudah kO kud"),
       [0, 'A', ''], 'loop ends at the last character');
T2->is(program("Kudkud Kud Ko Kud Ko kud Kukarek kud $letter Kukarek"),
       [0, 'A', ''], 'skip empty and nested loops on zero');

my $inner = 'Ko' x 16;
T2->is(program("KoKo Kud Kudah KoKo Kud Kudah $inner kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek"),
       [0, 'A', ''], 'repeat the inner loop on each outer iteration');

my $step = interpreter(parse('Ko Kudkud'));
T2->is([map { scalar $step->() } 1 .. 5], [qw(Ko Kud kud kud kud)],
       'an empty loop keeps testing the non-zero cell');

T2->like(run(), [1, '', qr/Usage/], 'missing argument');
T2->like(run("$Bin/../../test.koko", 'extra'), [1, '', qr/Usage/], 'extra argument');
T2->like(run("$dir/missing.koko"), [1, '', qr/missing\.koko/], 'missing file');
T2->like(program('Kukarek KudKo'), [1, '', qr/Unmatched Kud/], 'unclosed loop before output');
T2->like(program('kud'), [1, '', qr/Unexpected kud/], 'unexpected loop end');
T2->like(program('KoKuka'), [1, '', qr/Invalid command/], 'incomplete command');
T2->like(program('kudah'), [1, '', qr/first cell/], 'move left of the first cell');

sub read_rows ($path) {
    open my $fh, '<:raw', $path or die "$path: $!";
    my @rows = <$fh>;
    chomp @rows;
    return @rows;
}

my $suite = "$Bin/../../tests";
open my $data, '<:raw', "$suite/io/k.in" or die $!;
open my $write_only, '>:raw', "$dir/write-only" or die $!;
open my $read_only, '<:raw', "$suite/source/empty.koko" or die $!;
T2->is(program('kukarek Kukarek Kud', $data), [1, '', "Unmatched Kud at instruction 3\n"],
       'reject the whole program before execution');
T2->is(getc($data), 'K', 'syntax errors leave input unread');
seek $data, 0, 0 or die $!;
T2->is(program('Kukarek kukarek Kukarek', $write_only), [1, "\0", "Cannot read input\n"],
       'keep the output before a failed read');
T2->is(program('Kukarek kukarek', $data, $read_only), [1, '', "Cannot write output\n"],
       'a failed write stops the program');
T2->is(getc($data), 'K', 'a failed write leaves input unread');

my $result = qr/(?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+)/;
my %seen;
my $passed = 0;
for my $line (read_rows("$suite/cases.txt")) {
    my ($name, $data, $expected) = $line =~ m{\A([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) ($result)\z}
        or die "Invalid case: $line";
    die "Duplicate case: $name" if $seen{$name}++;
    my $input;
    if ($data ne '-') {
        die "Invalid input file: $data" unless -f "$suite/$data";
        open $input, '<:raw', "$suite/$data" or die "$data: $!";
    }
    my ($exit, $out, $err) = invoke($input, undef, "$suite/$name.koko")->@*;
    my $status;
    if ($exit == 0 && $err eq '') {
        $status = 'ok';
    } elsif ($exit == 1 && $err =~ /\A(?:Unexpected kud|Unmatched Kud|Invalid command) at instruction \d+\n\z/) {
        $status = 'syntax';
    } elsif ($exit == 1 && $err =~ /\ACannot move (?:left of the first|right of the last) cell\n\z/) {
        $status = 'runtime';
    } else {
        die "$name: CLI failed ($exit): $err";
    }
    my $actual = "$status " . (length $out ? uc unpack('H*', $out) : '-');
    T2->is($actual, $expected, "$name: expected $expected, got $actual");
    ++$passed if $actual eq $expected;
}

my $total = scalar keys %seen;
die "Empty PETOOH test suite" unless $total;
if (defined(my $report = $ENV{PETOOH_REPORT})) {
    open my $fh, '>:raw', $report or die "$report: $!";
    print {$fh} "$passed $total\n" or die "$report: $!";
    close $fh or die "$report: $!";
}

T2->done_testing;
