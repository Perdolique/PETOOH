#!/usr/bin/env perl

use v5.44;
use constant TAPE_SIZE => 65_536;

sub read_program ($path) {
    open my $fh, '<:raw', $path or die "Cannot open '$path': $!\n";
    local $/;
    my $source = readline $fh // die "Cannot read '$path': $!\n";
    close $fh or die "Cannot close '$path': $!\n";
    return $source;
}

sub parse ($source) {
    my (@commands, @openings, %jumps);

    $source =~ /\A(?:\xEF\xBB\xBF)?[ \t\r\n-]*/gc;
    while ($source =~ /\G(Kudah|kudah|Kukarek|kukarek|Ko|kO|Kud|kud)[ \t\r\n-]*/gc) {
        my $command = $1;
        my $index = @commands;
        if ($command eq 'Kud') {
            push @openings, $index;
        }
        elsif ($command eq 'kud') {
            my $start = pop @openings
                // die "Unexpected kud at instruction " . ($index + 1) . "\n";
            $jumps{$start} = $index;
            $jumps{$index} = $start;
        }
        push @commands, $command;
    }

    die "Invalid command at instruction " . (@commands + 1) . "\n"
        if (pos($source) // 0) != length $source;
    die "Unmatched Kud at instruction " . ($openings[-1] + 1) . "\n"
        if @openings;

    return (\@commands, \%jumps);
}

sub interpreter ($commands, $jumps) {
    my $tape = "\0" x TAPE_SIZE;
    my $cell = 0;
    my $pc = 0;

    return sub {
        my $command = $commands->[$pc] // return;
        if ($command eq 'Ko') {
            vec($tape, $cell, 8)++;
        }
        elsif ($command eq 'kO') {
            vec($tape, $cell, 8)--;
        }
        elsif ($command eq 'Kudah') {
            die "Cannot move right of the last cell\n" if $cell == TAPE_SIZE - 1;
            ++$cell;
        }
        elsif ($command eq 'kudah') {
            die "Cannot move left of the first cell\n" if $cell == 0;
            --$cell;
        }
        elsif ($command eq 'Kukarek') {
            syswrite(STDOUT, $tape, 1, $cell) or die "Cannot write output\n";
        }
        elsif ($command eq 'kukarek') {
            my $count = sysread(STDIN, my $byte, 1) // die "Cannot read input\n";
            vec($tape, $cell, 8) = $count ? ord($byte) : 0;
        }
        elsif ($command eq 'Kud' && vec($tape, $cell, 8) == 0) {
            $pc = $jumps->{$pc};
        }
        elsif ($command eq 'kud' && vec($tape, $cell, 8) != 0) {
            $pc = $jumps->{$pc};
        }
        ++$pc;
        return $command;
    };
}

return 1 if caller;

try {
    die "Usage: $0 <file.koko>\n" unless @ARGV == 1;
    binmode STDIN, ':raw' or die "Cannot open input\n";
    binmode STDOUT, ':raw' or die "Cannot open output\n";
    local $SIG{PIPE} = 'IGNORE';
    my $step = interpreter(parse(read_program($ARGV[0])));
    1 while $step->();
}
catch ($error) {
    print STDERR $error;
    exit 1;
}
