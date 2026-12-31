use v5.44;

use File::Temp qw(tempdir);
use FindBin qw($Bin);
use IPC::Open3;
use Symbol qw(gensym);
use Test2::V1;

my $dir = tempdir(CLEANUP => 1);

sub invoke ($input, @args) {
    my $err = gensym;
    my ($file, $in);
    if (defined $input) {
        die "Invalid input file: $input" unless -f $input;
        open $file, '<:raw', $input or die "$input: $!";
        $in = '<&' . fileno($file);
    }
    my $pid = open3($in, my $out, $err, $^X, "$Bin/../petooh.pl", @args);
    local $SIG{ALRM} = sub {
        kill 'KILL', $pid;
        waitpid $pid, 0;
        die "Interpreter timed out: @args";
    };
    alarm 15;
    binmode $out, ':raw';
    close $in or die $! unless defined $input;
    local $/;
    my $stdout = <$out>;
    my $stderr = <$err>;
    waitpid $pid, 0;
    alarm 0;
    die "Interpreter stopped by signal" if $? & 127;
    return [$? >> 8, $stdout, $stderr];
}

sub run (@args) {
    return invoke(undef, @args);
}

sub program ($source) {
    my $path = "$dir/test program.koko";
    open my $fh, '>:raw', $path or die $!;
    print {$fh} $source;
    close $fh or die $!;
    return run($path);
}

T2->is(run("$Bin/../../test.koko"), [0, "PETOOH\n", ''], 'repository example');
T2->is(program(''), [0, "\n", ''], 'empty input');
T2->is(program("Ko Kud-ah \nKukarek"), [0, "\0\n", ''], 'new cells start at zero');
T2->is(program('kO Kukarek Ko Kukarek'), [0, "\xff\0\n", ''], 'byte boundaries');
T2->is(program(('Ko' x 321) . 'Kukarek'), [0, "A\n", ''], 'increment wraps');

my $letter = 'Ko' x 65;
T2->is(program("Ko Kud Kudah $letter Kukarek kudah kO kud"),
       [0, "A\n", ''], 'loop ends at the last character');
T2->is(program("Kudkud Kud Ko Kud Ko kud Kukarek kud $letter Kukarek"),
       [0, "A\n", ''], 'skip empty and nested loops on zero');

my $inner = 'Ko' x 16;
T2->is(program("KoKo Kud Kudah KoKo Kud Kudah $inner kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek"),
       [0, "A\n", ''], 'repeat the inner loop on each outer iteration');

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
my $deviations = "$Bin/../deviations.txt";
my $result = qr/(?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+)/;
my %known;
if (-e $deviations) {
    for my $line (read_rows($deviations)) {
        my ($name, $value) = $line =~ m{\A([\w-]+(?:/[\w-]+)*) ($result)\z}
            or die "Invalid deviation: $line";
        die "Duplicate deviation: $name" if exists $known{$name};
        $known{$name} = $value;
    }
}

my %seen;
my ($conforms, $differences, $unexpected) = (0, 0, 0);
for my $line (read_rows("$suite/cases.txt")) {
    my ($name, $data, $standard) = $line =~ m{\A([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) ($result)\z}
        or die "Invalid case: $line";
    die "Duplicate case: $name" if $seen{$name}++;
    my $deviation = delete $known{$name};
    die "Remove stale deviation: $name" if defined $deviation && $deviation eq $standard;
    my $expected = $deviation // $standard;
    my $input = $data eq '-' ? undef : "$suite/$data";
    my ($exit, $out, $err) = invoke($input, "$suite/$name.koko")->@*;
    my $status;
    if ($exit == 0 && $err eq '') {
        $status = 'ok';
    } elsif ($exit == 1 && $err =~ /\A(?:Unexpected kud|Unmatched Kud|Invalid command) at instruction \d+\n\z/) {
        $status = 'syntax';
    } elsif ($exit == 1 && $err eq "Cannot move left of the first cell\n") {
        $status = 'runtime';
    } else {
        die "$name: CLI failed ($exit): $err";
    }
    my $actual = "$status " . (length $out ? uc unpack('H*', $out) : '-');
    T2->is($actual, $expected, "$name: expected $expected, got $actual");
    if ($actual ne $expected) {
        ++$unexpected;
    } elsif (defined $deviation) {
        ++$differences;
    } else {
        ++$conforms;
    }
}

die "Empty PETOOH test suite" unless %seen;
die "Unknown deviations: " . join(', ', keys %known) if %known;
if (my $report = $ENV{PETOOH_REPORT}) {
    open my $fh, '>', $report or die "$report: $!";
    print {$fh} "$conforms $differences 0 $unexpected\n";
    close $fh or die "$report: $!";
}

T2->done_testing;
