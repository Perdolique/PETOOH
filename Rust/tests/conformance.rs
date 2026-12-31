use std::collections::{HashMap, HashSet};
use std::fmt::Write;
use std::fs::{self, File};
use std::path::Path;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

fn run_case(suite: &Path, name: &str, input: &str) -> String {
    let stdin = match input {
        "-" => Stdio::null(),
        file => Stdio::from(File::open(suite.join(file)).unwrap()),
    };
    let mut child = Command::new(env!("CARGO_BIN_EXE_koko"))
        .env_remove("LOG")
        .arg(suite.join(format!("{name}.koko")))
        .stdin(stdin)
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("failed to start koko");
    let start = Instant::now();
    while child.try_wait().unwrap().is_none() {
        if start.elapsed() > Duration::from_secs(10) {
            child.kill().unwrap();
            child.wait().unwrap();
            panic!("{name} timed out");
        }
        std::thread::sleep(Duration::from_millis(5));
    }
    let output = child.wait_with_output().unwrap();
    let error = String::from_utf8_lossy(&output.stderr);
    let status = match (output.status.code(), error.trim()) {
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
        _ => panic!("{name} failed: {output:?}"),
    };
    let mut result = format!("{status} ");
    if output.stdout.is_empty() {
        result.push('-');
    }
    for byte in output.stdout {
        write!(result, "{byte:02X}").unwrap();
    }
    result
}

fn fields<const N: usize>(line: &str) -> [&str; N] {
    let row: [&str; N] = line
        .split(' ')
        .collect::<Vec<_>>()
        .try_into()
        .expect("bad row");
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
