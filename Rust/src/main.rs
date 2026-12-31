use anyhow::{Context, Result, bail};
use log::{debug, trace};
use std::io::{self, Read, Write};

#[cfg(unix)]
mod standard_io {
    use std::fs::File;
    use std::io::{self, Read, Write};
    use std::os::fd::AsFd;

    // Rust's standard streams treat EBADF as EOF or a successful write.
    // Duplicate the descriptor only when a command actually uses it.
    pub struct StandardFile<T> {
        stream: T,
        file: Option<File>,
    }

    impl<T: AsFd> StandardFile<T> {
        pub fn new(stream: T) -> Self {
            Self { stream, file: None }
        }

        fn file(&mut self) -> io::Result<&mut File> {
            Ok(match self.file {
                Some(ref mut file) => file,
                None => self
                    .file
                    .insert(self.stream.as_fd().try_clone_to_owned()?.into()),
            })
        }
    }

    impl<T: AsFd + Read> Read for StandardFile<T> {
        fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
            self.file()?.read(buf)
        }
    }

    impl<T: AsFd + Write> Write for StandardFile<T> {
        fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
            self.file()?.write(buf)
        }

        fn flush(&mut self) -> io::Result<()> {
            self.file()?.flush()
        }
    }
}

#[derive(Debug)]
enum Instruction {
    Increment,
    Decrement,
    Right,
    Left,
    Output,
    Input,
    LoopStart(usize),
    LoopEnd(usize),
}

fn main() -> Result<()> {
    env_logger::init_from_env("LOG");
    let mut args = std::env::args_os().skip(1);
    let (Some(path), None) = (args.next(), args.next()) else {
        bail!("Usage: koko <file.koko>");
    };
    let source = std::fs::read_to_string(path)?;
    #[cfg(unix)]
    let (input, output) = (
        standard_io::StandardFile::new(io::stdin()),
        standard_io::StandardFile::new(io::stdout()),
    );
    #[cfg(not(unix))]
    let (input, output) = (io::stdin().lock(), io::stdout().lock());
    run(&source, input, output)
}

fn parse(source: &str) -> Result<Vec<Instruction>> {
    let mut source = source.strip_prefix('\u{feff}').unwrap_or(source);
    let mut program = Vec::new();
    let mut openings = Vec::new();

    loop {
        source = source.trim_start_matches([' ', '\t', '\r', '\n', '-']);
        if source.is_empty() {
            break;
        }
        let index = program.len();
        let (rest, instruction) = if let Some(rest) = source.strip_prefix("Kudah") {
            (rest, Instruction::Right)
        } else if let Some(rest) = source.strip_prefix("kudah") {
            (rest, Instruction::Left)
        } else if let Some(rest) = source.strip_prefix("Ko") {
            (rest, Instruction::Increment)
        } else if let Some(rest) = source.strip_prefix("kO") {
            (rest, Instruction::Decrement)
        } else if let Some(rest) = source.strip_prefix("Kukarek") {
            (rest, Instruction::Output)
        } else if let Some(rest) = source.strip_prefix("kukarek") {
            (rest, Instruction::Input)
        } else if let Some(rest) = source.strip_prefix("Kud") {
            openings.push(index);
            (rest, Instruction::LoopStart(0))
        } else if let Some(rest) = source.strip_prefix("kud") {
            let start = openings.pop().context("unexpected kud")?;
            program[start] = Instruction::LoopStart(index);
            (rest, Instruction::LoopEnd(start))
        } else {
            bail!("invalid command at instruction {}", index + 1);
        };
        program.push(instruction);
        source = rest;
    }

    if let Some(start) = openings.pop() {
        bail!("unmatched Kud at instruction {}", start + 1);
    }
    if log::log_enabled!(log::Level::Debug) {
        for (index, instruction) in program.iter().enumerate() {
            debug!("Instruction {index}: {instruction:?}");
        }
    }
    Ok(program)
}

fn run(source: &str, mut input: impl Read, mut output: impl Write) -> Result<()> {
    let program = parse(source)?;
    let mut machine = Machine::new();
    while let Some(instruction) = program.get(machine.pc) {
        machine.step(instruction, &mut input, &mut output)?;
    }
    Ok(())
}

struct Machine {
    cells: [u8; 65_536],
    pointer: usize,
    pc: usize,
}

impl Machine {
    fn new() -> Self {
        Self {
            cells: [0; 65_536],
            pointer: 0,
            pc: 0,
        }
    }

    fn step(
        &mut self,
        instruction: &Instruction,
        input: &mut impl Read,
        output: &mut impl Write,
    ) -> Result<()> {
        let cell = &mut self.cells[self.pointer];
        trace!(
            "{}: {instruction:?}, pointer={}, value={cell}",
            self.pc, self.pointer
        );
        match *instruction {
            Instruction::Increment => *cell = cell.wrapping_add(1),
            Instruction::Decrement => *cell = cell.wrapping_sub(1),
            Instruction::Right => {
                if self.pointer == self.cells.len() - 1 {
                    bail!("cannot move right of the last cell");
                }
                self.pointer += 1;
            }
            Instruction::Left => {
                self.pointer = self
                    .pointer
                    .checked_sub(1)
                    .context("cannot move left of the first cell")?;
            }
            Instruction::Output => {
                output.write_all(&[*cell])?;
                output.flush()?;
            }
            Instruction::Input => {
                if input.read(std::slice::from_mut(cell))? == 0 {
                    *cell = 0;
                }
            }
            Instruction::LoopStart(end) if *cell == 0 => self.pc = end,
            Instruction::LoopEnd(start) if *cell != 0 => self.pc = start,
            Instruction::LoopStart(_) | Instruction::LoopEnd(_) => {}
        }
        self.pc += 1;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn syntax_error_leaves_input_and_output_untouched() {
        let mut input = &b"K"[..];
        let mut output = Vec::new();
        let error = run("kukarek Kukarek Kud", &mut input, &mut output).unwrap_err();
        assert_eq!(error.to_string(), "unmatched Kud at instruction 3");
        assert_eq!(input, b"K");
        assert!(output.is_empty());
    }

    #[test]
    fn read_failure_keeps_previous_output() {
        struct BrokenInput;
        impl Read for BrokenInput {
            fn read(&mut self, _: &mut [u8]) -> io::Result<usize> {
                Err(io::ErrorKind::UnexpectedEof.into())
            }
        }

        let mut output = Vec::new();
        let error = run("Kukarek kukarek Kukarek", BrokenInput, &mut output).unwrap_err();
        assert_eq!(
            error.downcast_ref::<io::Error>().unwrap().kind(),
            io::ErrorKind::UnexpectedEof
        );
        assert_eq!(output, [0]);
    }

    #[test]
    fn write_or_flush_failure_stops_before_reading() {
        let mut direct = &mut [][..];
        let mut buffered = io::BufWriter::new(&mut [][..]);
        for output in [&mut direct as &mut dyn Write, &mut buffered] {
            let mut input = &b"K"[..];
            let error = run("Kukarek kukarek", &mut input, output).unwrap_err();
            assert_eq!(
                error.downcast_ref::<io::Error>().unwrap().kind(),
                io::ErrorKind::WriteZero
            );
            assert_eq!(input, b"K");
        }
    }

    #[test]
    fn non_zero_empty_loop_repeats_the_closing_test() {
        let program = parse("Ko Kudkud").unwrap();
        let mut machine = Machine::new();
        for expected_pc in [1, 2, 2, 2] {
            machine
                .step(&program[machine.pc], &mut io::empty(), &mut io::sink())
                .unwrap();
            assert_eq!(machine.pc, expected_pc);
        }
    }
}
