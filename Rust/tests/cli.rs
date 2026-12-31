use std::path::Path;
use std::process::{Command, Output};

fn run(path: impl AsRef<Path>) -> Output {
    Command::new(env!("CARGO_BIN_EXE_koko"))
        .arg(path.as_ref())
        .env_remove("LOG")
        .output()
        .expect("failed to run koko")
}

fn run_source(name: &str, source: &str) -> Output {
    let path =
        Path::new(env!("CARGO_TARGET_TMPDIR")).join(format!("{name}-{}.koko", std::process::id()));
    std::fs::write(&path, source).unwrap();
    let result = run(&path);
    std::fs::remove_file(path).unwrap();
    result
}

fn assert_output(output: Output, expected: &[u8]) {
    assert!(output.status.success(), "{output:?}");
    assert_eq!(output.stdout, expected);
    assert!(output.stderr.is_empty(), "{output:?}");
}

#[test]
fn runs_repository_example() {
    assert_output(run("../test.koko"), b"PETOOH");
}

#[cfg(unix)]
#[test]
fn rejects_write_only_input() {
    let output = Command::new(env!("CARGO_BIN_EXE_koko"))
        .arg("../tests/io/echo.koko")
        .stdin(
            std::fs::File::options()
                .write(true)
                .open("/dev/null")
                .unwrap(),
        )
        .output()
        .unwrap();
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert!(output.stdout.is_empty());
    assert!(output.stderr.starts_with(b"Error: "));
}

#[cfg(unix)]
#[test]
fn rejects_read_only_output() {
    let output = Command::new(env!("CARGO_BIN_EXE_koko"))
        .arg("../tests/tape/initial.koko")
        .stdout(std::fs::File::open("/dev/null").unwrap())
        .output()
        .unwrap();
    assert_eq!(output.status.code(), Some(1), "{output:?}");
    assert!(output.stderr.starts_with(b"Error: "));
}

#[test]
fn rejects_missing_and_extra_arguments() {
    for args in [vec![], vec!["../test.koko", "extra"]] {
        let output = Command::new(env!("CARGO_BIN_EXE_koko"))
            .args(args)
            .output()
            .unwrap();
        assert_eq!(output.status.code(), Some(1));
        assert!(output.stdout.is_empty());
        assert!(output.stderr.starts_with(b"Error: Usage:"));
    }
}

#[test]
fn prints_inside_loop_at_end_of_file() {
    assert_output(run("tests/loop.koko"), b"A");
}

#[test]
fn repeats_inner_loops() {
    let source = format!(
        "KoKo Kud Kudah KoKo Kud Kudah {} kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek",
        "Ko".repeat(16)
    );
    assert_output(run_source("nested", &source), b"A");
}

#[test]
fn skips_nested_loops_and_moves_right() {
    let source = format!(
        "{} Ko {} {} {} Kukarek",
        "Kud".repeat(32),
        "kud Kukarek ".repeat(31) + "kud",
        "Kudah".repeat(32),
        "Ko".repeat(65)
    );
    assert_output(run_source("skip", &source), b"A");
}

#[test]
fn wraps_cells_as_bytes() {
    let source = format!("kO Kukarek Kud Ko kud {} Kukarek", "Ko".repeat(321));
    assert_output(run_source("bytes", &source), b"\xffA");
}

#[test]
fn reports_invalid_programs() {
    for source in ["Kukarek KudKo", "kud", "KoKuka", "kudah"] {
        let output = run_source("invalid", source);
        assert_eq!(output.status.code(), Some(1), "{source}: {output:?}");
        assert!(output.stdout.is_empty());
        assert!(output.stderr.starts_with(b"Error: "), "{output:?}");
    }
}
