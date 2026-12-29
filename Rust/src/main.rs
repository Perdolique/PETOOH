use anyhow::{Context, Result, bail};
use log::{debug, trace};
use std::io::{self, Write};

#[derive(Debug)]
enum Instruction {
    Increment,
    Decrement,
    Right,
    Left,
    Output,
    LoopStart(usize),
    LoopEnd(usize),
}

fn main() -> Result<()> {
    env_logger::init_from_env("LOG");
    let mut args = std::env::args_os().skip(1);
    let (Some(path), None) = (args.next(), args.next()) else {
        bail!("Usage: koko <file.koko>");
    };
    let mut source = std::fs::read_to_string(path)?;
    source.retain(|ch| "adehkKoOru".contains(ch));
    let program = parse(&source)?;
    execute(&program)
}

fn parse(mut source: &str) -> Result<Vec<Instruction>> {
    let mut program = Vec::new();
    let mut openings = Vec::new();

    while !source.is_empty() {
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

fn execute(program: &[Instruction]) -> Result<()> {
    let mut cells = vec![0_u8];
    let mut pointer = 0;
    let mut pc = 0;
    let mut output = io::stdout().lock();
    while let Some(instruction) = program.get(pc) {
        trace!(
            "{pc}: {instruction:?}, pointer={pointer}, value={}, cells={}",
            cells[pointer],
            cells.len()
        );
        match *instruction {
            Instruction::Increment => cells[pointer] = cells[pointer].wrapping_add(1),
            Instruction::Decrement => cells[pointer] = cells[pointer].wrapping_sub(1),
            Instruction::Right => {
                pointer += 1;
                if pointer == cells.len() {
                    cells.push(0);
                }
            }
            Instruction::Left => {
                pointer = pointer
                    .checked_sub(1)
                    .context("cannot move left of the first cell")?;
            }
            Instruction::Output => write!(output, "{}", char::from(cells[pointer]))?,
            Instruction::LoopStart(end) if cells[pointer] == 0 => pc = end,
            Instruction::LoopEnd(start) if cells[pointer] != 0 => pc = start,
            Instruction::LoopStart(_) | Instruction::LoopEnd(_) => {}
        }
        pc += 1;
    }
    output.flush()?;
    Ok(())
}
