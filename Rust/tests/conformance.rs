use std::collections::{HashMap, HashSet};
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
    let status = match (exit.code(), error.trim()) {
        (Some(0), "") => "ok",
        (Some(1), "Error: cannot move left of the first cell") => "runtime",
        (Some(1), message)
            if message.starts_with("Error: invalid command at instruction ")
                || message.starts_with("Error: unmatched Kud at instruction ")
                || message == "Error: unexpected kud"
                || message == "Error: stream did not contain valid UTF-8" =>
        {
            "syntax"
        }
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

fn valid_name(name: &str) -> bool {
    name.split('/').all(|part| {
        !part.is_empty()
            && part
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'_' | b'-'))
    })
}

fn fields<const N: usize>(line: &str) -> [&str; N] {
    let row: [&str; N] = line
        .split(' ')
        .collect::<Vec<_>>()
        .try_into()
        .expect("bad row");
    assert!(valid_name(row[0]), "{line}");
    assert!(matches!(row[N - 2], "ok" | "syntax" | "runtime"), "{line}");
    let hex = row[N - 1];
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
    let mut known = HashMap::new();
    if Path::new("deviations.txt").try_exists().unwrap() {
        for line in fs::read_to_string("deviations.txt").unwrap().lines() {
            let [name, status, output] = fields(line);
            let old = known.insert(name.to_owned(), format!("{status} {output}"));
            assert!(old.is_none(), "Duplicate deviation: {name}");
        }
    }

    let mut seen = HashSet::new();
    let (mut conforms, mut differences, mut unexpected) = (0, 0, 0);
    for line in cases.lines() {
        let [name, input, status, output] = fields(line);
        assert!(
            input == "-" || input.strip_suffix(".in").is_some_and(valid_name),
            "{line}"
        );
        assert!(seen.insert(name), "Duplicate case: {name}");
        let standard = format!("{status} {output}");
        let deviation = known.remove(name);
        assert_ne!(
            deviation.as_ref(),
            Some(&standard),
            "Remove stale deviation: {name}"
        );
        let expected = deviation.as_ref().unwrap_or(&standard);
        let actual = run_case(suite, name, input);
        println!("{name}: expected {expected}, got {actual}");
        if &actual != expected {
            unexpected += 1;
        } else if deviation.is_some() {
            differences += 1;
        } else {
            conforms += 1;
        }
    }
    assert!(!seen.is_empty(), "Empty PETOOH test suite");
    assert!(known.is_empty(), "Unknown deviations: {known:?}");
    if let Some(report) = std::env::var_os("PETOOH_REPORT") {
        fs::write(report, format!("{conforms} {differences} 0 {unexpected}\n")).unwrap();
    }
    assert_eq!(unexpected, 0, "Unexpected PETOOH results");
}
