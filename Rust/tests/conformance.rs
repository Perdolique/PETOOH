use std::collections::HashSet;
use std::fmt::Write;
use std::fs::{self, File};
use std::io::{self, Read};
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

fn run_case(suite: &Path, name: &str, input: &str) -> String {
    let stdin = match input {
        "-" => Stdio::null(),
        file => {
            let path = suite.join(file);
            assert!(path.is_file(), "Invalid input file: {file}");
            Stdio::from(File::open(path).unwrap())
        }
    };
    let mut child = Command::new(env!("CARGO_BIN_EXE_koko"))
        .env_remove("LOG")
        .env("RUST_LIB_BACKTRACE", "0")
        .arg(suite.join(format!("{name}.koko")))
        .stdin(stdin)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("failed to start koko");
    let mut stdout = child.stdout.take().unwrap();
    let stderr = child.stderr.take().unwrap();
    let out = std::thread::spawn(move || {
        let mut bytes = Vec::new();
        stdout.read_to_end(&mut bytes).unwrap();
        bytes
    });
    let err = std::thread::spawn(move || io::read_to_string(stderr).unwrap());
    let start = Instant::now();
    while child.try_wait().unwrap().is_none() {
        if start.elapsed() > Duration::from_secs(10) {
            child.kill().unwrap();
            child.wait().unwrap();
            panic!("{name} timed out");
        }
        std::thread::sleep(Duration::from_millis(5));
    }
    let exit = child.wait().unwrap();
    let output = out.join().unwrap();
    let error = err.join().unwrap();
    let status = match (exit.code(), error.as_str()) {
        (Some(0), "") => "ok",
        (
            Some(1),
            "Error: cannot move left of the first cell\n"
            | "Error: cannot move right of the last cell\n",
        ) => "runtime",
        (Some(1), message) if syntax_error(message) => "syntax",
        _ => panic!("{name} failed ({exit}): {error}"),
    };
    let mut result = format!("{status} ");
    if output.is_empty() {
        result.push('-');
    }
    for byte in output {
        write!(result, "{byte:02X}").unwrap();
    }
    result
}

fn syntax_error(message: &str) -> bool {
    let Some(line) = message.strip_suffix('\n') else {
        return false;
    };
    match line.split_once(" at instruction ") {
        Some(("Error: invalid command" | "Error: unmatched Kud", index)) => {
            index.parse::<usize>().is_ok_and(|n| n > 0)
        }
        _ => matches!(
            line,
            "Error: unexpected kud" | "Error: stream did not contain valid UTF-8"
        ),
    }
}

fn valid_name(name: &str) -> bool {
    name.split('/').all(|part| {
        !part.is_empty()
            && part
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
    })
}

fn fields(line: &str) -> [&str; 4] {
    let row: [&str; 4] = line
        .split(' ')
        .collect::<Vec<_>>()
        .try_into()
        .expect("bad row");
    let [name, input, status, hex] = row;
    assert!(valid_name(name), "{line}");
    assert!(
        input == "-" || input.strip_suffix(".in").is_some_and(valid_name),
        "{line}"
    );
    assert!(matches!(status, "ok" | "syntax" | "runtime"), "{line}");
    assert!(
        hex == "-"
            || (!hex.is_empty()
                && hex.len().is_multiple_of(2)
                && hex
                    .bytes()
                    .all(|b| b.is_ascii_hexdigit() && !b.is_ascii_lowercase())),
        "{line}"
    );
    row
}

#[test]
fn shared_programs() {
    let suite = Path::new("../tests");
    let cases = fs::read_to_string(suite.join("cases.txt")).unwrap();
    let mut seen = HashSet::new();
    let mut passed = 0;
    for line in cases.lines() {
        let [name, input, status, output] = fields(line);
        assert!(seen.insert(name), "Duplicate case: {name}");
        let expected = format!("{status} {output}");
        let actual = run_case(suite, name, input);
        println!("{name}: expected {expected}, got {actual}");
        if actual == expected {
            passed += 1;
        }
    }
    let total = seen.len();
    assert!(total > 0, "Empty PETOOH test suite");
    if let Some(report) = std::env::var_os("PETOOH_REPORT") {
        fs::write(report, format!("{passed} {total}\n")).unwrap();
    }
    assert_eq!(passed, total, "Unexpected PETOOH results");
}
