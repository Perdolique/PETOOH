#!/usr/bin/env perl

use v5.44;

sub read_program ($path) {
    open my $fh, '<:raw', $path or die "Cannot open '$path': $!\n";
    local $/;
    my $source = readline $fh // die "Cannot read '$path': $!\n";
    close $fh or die "Cannot close '$path': $!\n";
    return $source;
}

sub parse ($source) {
    $source =~ tr/adehkKoOru//cd;
    my (@commands, @openings, %jumps);

    while ($source =~ /\G(Kudah|kudah|Kukarek|Ko|kO|Kud|kud)/gc) {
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

sub execute ($commands, $jumps) {
    my $tape = '';
    my $cell = 0;

    for (my $pc = 0; $pc < @$commands; ++$pc) {
        my $command = $commands->[$pc];
        if ($command eq 'Ko') {
            vec($tape, $cell, 8)++;
        }
        elsif ($command eq 'kO') {
            vec($tape, $cell, 8)--;
        }
        elsif ($command eq 'Kudah') {
            ++$cell;
        }
        elsif ($command eq 'kudah') {
            die "Cannot move left of the first cell\n" if $cell == 0;
            --$cell;
        }
        elsif ($command eq 'Kukarek') {
            print chr vec($tape, $cell, 8);
        }
        elsif ($command eq 'Kud' && vec($tape, $cell, 8) == 0) {
            $pc = $jumps->{$pc};
        }
        elsif ($command eq 'kud' && vec($tape, $cell, 8) != 0) {
            $pc = $jumps->{$pc};
        }
    }
    print "\n";
}

try {
    die "Usage: $0 <file.koko>\n" unless @ARGV == 1;
    execute(parse(read_program($ARGV[0])));
}
catch ($error) {
    print STDERR $error;
    exit 1;
}
