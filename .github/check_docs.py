"""Check the henhouse guides against the files used to build and test PETOOH."""

import json
import os
import re
import sys
import tomllib
from collections import Counter
from functools import cache
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
CI = ".github/workflows/tests.yml"
errors = []


@cache
def read(path):
    return (ROOT / path).read_text(encoding="utf-8")


def value(path, pattern):
    match = re.search(pattern, read(path), re.MULTILINE)
    if not match:
        raise ValueError(f"{path}: cannot find the setting matching {pattern}")
    return match[1]


def check_versions(guides):
    def expect(path, pattern, expected, source, tool=""):
        matches = re.findall(pattern, read(path), re.MULTILINE)
        if not matches or any(v != expected for v in matches):
            actual = ", ".join(sorted(set(matches))) or "missing"
            errors.append(
                f"{Path(path).as_posix()}: expected {tool}{expected} from {source}, found {actual}"
            )

    def guide(project, tool, version, source):
        label = tool if tool == "C++" else tool + " "
        expect(guides[project], re.escape(label) + r"(\d+(?:\.\d+)*)", version, source, label)

    for project, tool, pin in [
        ("JavaScript", "Node.js", ".node-version"),
        ("PHP", "PHP", ".php-version"),
        ("Ruby", "Ruby", ".ruby-version"),
        ("Python", "Python", ".python-version"),
        ("win-compiler", "Python", ".python-version"),
    ]:
        source = f"{project}/{pin}"
        guide(project, tool, read(source).strip(), source)

    node = "JavaScript/.node-version"
    guide("ABAP", "Node.js", read(node).strip().split(".")[0], node)
    rust = "Rust/Cargo.toml"
    minimum_rust = tomllib.loads(read(rust))["package"].get("rust-version")
    if not minimum_rust:
        raise ValueError(f"{rust}: missing package.rust-version")
    guide("Rust", "Rust", minimum_rust, rust)

    for project, tool, source, pattern in [
        ("Go", "Go", "Go/go.mod", r"^go (\S+)"),
        ("Scala", "sbt", "Scala/project/build.properties", r"^sbt\.version=(\S+)"),
        ("Scala", "Scala", "Scala/build.sbt", r'scalaVersion := "([^"]+)"'),
        ("LLVM-compiler", "C++", "LLVM-compiler/CMakeLists.txt", r"cxx_std_(\d+)"),
    ]:
        guide(project, tool, value(source, pattern), source)

    for project in ("CSharp", "CSharpWithDebug", "F#"):
        sdk = f"{project}/global.json"
        major = json.loads(read(sdk))["sdk"]["version"].split(".")[0]
        guide(project, ".NET", major, sdk)
        expect(guides[project], r"/dotnet/([\d.]+)", major + ".0", sdk)
        (project_file,) = (ROOT / project).glob("*.*proj")
        target = value(project_file, r"<TargetFramework>([^<]+)")
        expect(guides[project], r"bin/Release/([^/]+)/", target, project_file.relative_to(ROOT))

    java = "Java/build.gradle"
    jdk = value(java, r"JavaLanguageVersion\.of\((\d+)\)")
    expect(CI, r"java-version: '(\d+)'", jdk, java)
    expect("Scala/build.sbt", r"-release:(\d+)", jdk, java)
    for project in ("Java", "Clojure", "Scala"):
        guide(project, "JDK", jdk, java)

    cabal = "Haskell/petooh.cabal"
    ghc = value(cabal, r"^tested-with: GHC == (\S+)")
    expect(CI, r"GHC_VERSION: '([^']+)'", ghc, cabal)
    guide("Haskell", "GHC", ghc, cabal)
    expect(guides["Haskell"], r"/ghc/([\d.]+)/", ghc, cabal)
    version = value(CI, r"cabal-version: '([^']+)'")
    guide("Haskell", "Cabal", version, CI)
    expect(guides["Haskell"], r"/cabal-install-([\d.]+)/", version, CI)

    cmake = "LLVM-compiler/CMakeLists.txt"
    minimum = value(cmake, r"cmake_minimum_required\(VERSION ([\d.]+)")
    guide("LLVM-compiler", "CMake", minimum, cmake)
    expect(CI, r"cmake==([\d.]+)", minimum, cmake)
    llvm = value(cmake, r"find_package\(LLVM ([\d.]+)")
    for tool in ("LLVM", "Clang"):
        guide("LLVM-compiler", tool, llvm, cmake)
    expect(CI, r"(?:clang|llvm|llvm-toolchain-noble)-(\d+)", llvm.split(".")[0], cmake)

    perl = value("Perl/petooh.pl", r"^use v([\d.]+);")
    guide("Perl", "Perl", perl, "Perl/petooh.pl")
    expect(CI, r"perl:([\d.]+)", perl, "Perl/petooh.pl")

    fasm = value(CI, r"Install FASM ([\d.]+)")
    guide("win-compiler", "FASM", fasm, CI)
    expect(CI, r"fasmw(\d+)\.zip", fasm.replace(".", ""), "the FASM step name")


def check_links(path):
    for line, row in enumerate(read(path).splitlines(), 1):
        for target in re.findall(r"(?:\]\(|^\[[^]]+\]:\s*)([^)\s]+)", row):
            url = urlsplit(target)
            if url.scheme or url.netloc:
                continue
            dest = path.parent / unquote(url.path) if url.path else path
            dest = (ROOT / dest).resolve()
            if not dest.is_relative_to(ROOT) or not dest.is_file():
                errors.append(f"{path}:{line}: missing file {url.path}")
            elif url.fragment:
                titles = re.findall(r"^#+ (.+)$", read(dest), re.MULTILINE)
                anchors = {re.sub(r"[^\w -]", "", t.lower()).replace(" ", "-") for t in titles}
                if unquote(url.fragment) not in anchors:
                    errors.append(f"{path}:{line}: missing heading #{url.fragment} in {url.path}")


def compare(label, actual, expected):
    found = Counter(actual)
    wanted = Counter(expected)
    for item in wanted - found:
        errors.append(f"{label}: missing {item}")
    for item in found - wanted:
        errors.append(f"{label}: unexpected or repeated {item}")


def table(path, heading):
    for block in read(path).split("\n\n"):
        if block.startswith(f"| {heading} |"):
            return block
    raise ValueError(f"{path}: missing the {heading} table")


def check_docs():
    guides = {
        p.parent.name: p.relative_to(ROOT)
        for p in ROOT.glob("*/*.md")
        if p.name.lower() == "readme.md" and p.parent.name != "examples"
    }
    root_docs = [Path(p.name) for p in ROOT.glob("*.md")]
    for path in [*root_docs, *guides.values(), Path("examples/README.md")]:
        check_links(path)

    jobs = re.findall(r"contains\(fromJSON\(needs\.changes\.outputs\.projects\), '([^']+)'\)", read(CI))
    compare("Implementation jobs and guides", jobs, guides.keys())
    readme = read("README.md")
    links = r"^\| \[[^]]+\]\(([^)]+)\)"
    tools = table("README.md", "Guide")
    labels = re.sub(r"\]\([^)]+\)", "]", tools)
    if re.search(r"\b\d+\b", labels) or re.search(r"Node\.js \d", readme):
        errors.append("README.md: keep tool versions in each bird's guide and link to its config")
    rows = re.findall(links, tools, re.MULTILINE)
    compare("README.md", map(unquote, rows), [p.as_posix() for p in guides.values()])
    rows = re.findall(links, table("COMPATIBILITY.md", "Implementation"), re.MULTILINE)
    compare("COMPATIBILITY.md", [unquote(link).split("/")[0] for link in rows], guides.keys())

    column = r"^\| `(\w+)` \|"
    calls = re.findall(column, table("README.md", "PETOOH"), re.MULTILINE)
    commands = re.findall(column, table("SPEC.md", "Command"), re.MULTILINE)
    compare("README.md calls and SPEC.md", calls, commands)
    grammar = value("SPEC.md", r"```ebnf\n([\s\S]*?)\n```")
    compare("SPEC.md grammar", re.findall(r'"([a-zA-Z]+)"', grammar), commands)
    classic = read("test.koko").rstrip("\n")
    if f"```text\n{classic}\n```" not in readme:
        errors.append("README.md: copy the classic program from test.koko")

    lesson_guide = read("examples/README.md")
    lessons = re.findall(r"\]\(([^)]+\.koko)\)", lesson_guide)
    examples = [p.name for p in (ROOT / "examples").glob("*.koko")]
    compare("examples/README.md", lessons, examples + ["../test.koko", "../Haskell/test/echo.koko"])
    runs = re.findall(r"^node JavaScript/cli\.js (\S+)$", lesson_guide, re.MULTILINE)
    compare("Node.js lessons", runs, ["test.koko"] + [f"examples/{name}" for name in examples])
    check_versions(guides)
    return sorted(guides)


if __name__ == "__main__":
    try:
        projects = check_docs()
    except (OSError, KeyError, ValueError) as error:
        errors.append(str(error))
    if errors:
        print("A few feathers are out of place.", *errors, sep="\n", file=sys.stderr)
        sys.exit(1)
    if "GITHUB_OUTPUT" in os.environ:
        with open(os.environ["GITHUB_OUTPUT"], "a", encoding="utf-8") as output:
            print("projects=" + json.dumps(projects), file=output)
    print(f"The guides for all {len(projects)} birds passed their checks.")
