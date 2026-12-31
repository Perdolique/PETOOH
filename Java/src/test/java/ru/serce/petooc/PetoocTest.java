package ru.serce.petooc;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.lang.classfile.ClassFile;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import static org.junit.jupiter.api.Assertions.*;

class PetoocTest {
    @TempDir
    Path directory;

    @Test
    void runsRepositoryExample() throws Exception {
        assertOutput(Path.of("../test.koko").toAbsolutePath(), "test", "PETOOH");
        var program = ClassFile.of().parse(directory.resolve("test.class"));
        assertEquals(ClassFile.JAVA_27_VERSION, program.majorVersion());
        assertEquals(0, program.minorVersion());
    }

    @Test
    void compilesClassInExistingPackage() throws Exception {
        Path pkg = Files.createTempDirectory(Path.of(""), "pkg");
        try {
            new Petooc().compile("Ko".repeat(65) + "Kukarek", pkg + "/Example");
            Result program = java(List.of("-cp", Path.of("").toAbsolutePath().toString(), pkg + ".Example"));
            assertEquals(0, program.exitCode(), program.err());
            assertEquals("A", program.out());
        } finally {
            Files.deleteIfExists(pkg.resolve("Example.class"));
            Files.delete(pkg);
        }
    }

    @Test
    void skipsLoopWithLongBranch() throws Exception {
        String program = "Kud " + "Ko".repeat(5000) + " kud " + "Ko".repeat(65) + "Kukarek";
        assertOutput(source(program), "example", "A");
    }

    @Test
    void reportsOversizedMethod() throws Exception {
        assertError(compile(source("Ko".repeat(10000)).toString()));
        assertFalse(Files.exists(directory.resolve("example.class")));
    }

    @Test
    void repeatsInnerLoopOnEachOuterIteration() throws Exception {
        String program = "KoKo Kud Kudah KoKo Kud Kudah " + "Ko".repeat(16)
                + " kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek";
        assertOutput(source(program), "example", "A");
    }

    @Test
    void skipsEmptyLoopAndNestedLoopOnZero() throws Exception {
        assertOutput(source("Kudkud Kud Ko Kud Ko kud Kukarek kud " + "Ko".repeat(65) + "Kukarek"), "example", "A");
    }

    @Test
    void wrapsAtByteBoundariesAndLoopsOnAnyNonzeroByte() throws Exception {
        String program = "kO Kukarek Kud Ko kud " + "Ko".repeat(321) + "Kukarek";
        assertOutput(source(program), "example", "\u00ffA");
    }

    @ParameterizedTest
    @ValueSource(strings = {"KudKo", "kud", "KoKuka"})
    void rejectsMalformedProgram(String program) throws Exception {
        assertError(compile(source(program).toString()));
        assertFalse(Files.exists(directory.resolve("example.class")));
    }

    @Test
    void reportsMissingInput() throws Exception {
        assertError(compile("missing.koko"));
    }

    @Test
    void reportsMissingArgument() throws Exception {
        assertError(compile());
    }

    @Test
    void reportsFailureToWriteClass() throws Exception {
        Files.createDirectory(directory.resolve("example.class"));
        assertError(compile(source("Ko").toString()));
    }

    private static final Path SUITE = Path.of("../tests");
    private static final Pattern CASE = Pattern.compile("([\\w-]+(?:/[\\w-]+)*) (-|[\\w-]+(?:/[\\w-]+)*\\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))");
    private static final Pattern DEVIATION = Pattern.compile("([\\w-]+(?:/[\\w-]+)*) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))");

    @Test
    void checksSharedPrograms() throws Exception {
        var known = new HashMap<String, String>();
        Path deviations = Path.of("deviations.txt");
        if (Files.exists(deviations)) {
            for (String line : Files.readAllLines(deviations)) {
                var row = DEVIATION.matcher(line);
                assertTrue(row.matches(), line);
                assertNull(known.put(row.group(1), row.group(2)), "Duplicate deviation: " + line);
            }
        }

        int conforms = 0;
        int differences = 0;
        var unexpected = new ArrayList<String>();
        var names = new HashSet<String>();
        for (String line : Files.readAllLines(SUITE.resolve("cases.txt"))) {
            var row = CASE.matcher(line);
            assertTrue(row.matches(), line);
            String name = row.group(1);
            assertTrue(names.add(name), "Duplicate case: " + name);
            String standard = row.group(3);
            String deviation = known.remove(name);
            assertNotEquals(standard, deviation, "Remove stale deviation: " + name);
            String expected = deviation == null ? standard : deviation;
            String actual = runCase(name, row.group(2));
            String detail = name + ": expected " + expected + ", got " + actual;
            System.out.println(detail);
            if (!actual.equals(expected)) {
                unexpected.add(detail);
            } else if (deviation == null) {
                conforms++;
            } else {
                differences++;
            }
        }
        assertFalse(names.isEmpty(), "Empty PETOOH test suite");
        assertTrue(known.isEmpty(), "Unknown deviations: " + known.keySet());
        String report = System.getenv("PETOOH_REPORT");
        if (report != null) {
            Files.writeString(Path.of(report), conforms + " " + differences + " 0 " + unexpected.size() + "\n");
        }
        assertTrue(unexpected.isEmpty(), String.join("\n", unexpected));
    }

    private String runCase(String name, String input) throws Exception {
        Path work = Files.createTempDirectory(directory, "chick");
        Path data = input.equals("-") ? Files.createFile(work.resolve("empty.in")) : SUITE.resolve(input);
        assertTrue(Files.isRegularFile(data), input);
        Files.copy(SUITE.resolve(name + ".koko"), work.resolve("Chick.koko"));
        var compiler = java(work, null, List.of("-jar", System.getProperty("petooc.jar"), "Chick.koko"));
        assertEquals("", compiler.out(), name);
        if (compiler.exitCode() == 1 && compiler.err().strip().matches(
                "Compiler error: (Invalid command at position \\d+|Unexpected kud|Missing kud|Input length = \\d+)")) {
            return "syntax -";
        }
        assertEquals(0, compiler.exitCode(), name + ": " + compiler.err());
        assertEquals("", compiler.err(), name);
        var program = java(work, data, List.of("-cp", ".", "Chick"));
        String status = "ok";
        if (program.exitCode() == 1 && program.err().startsWith(
                "Exception in thread \"main\" java.lang.ArrayIndexOutOfBoundsException:")) {
            status = "runtime";
        } else {
            assertEquals(0, program.exitCode(), name + ": " + program.err());
            assertEquals("", program.err(), name);
        }
        String bytes = HexFormat.of().withUpperCase().formatHex(program.bytes());
        return status + " " + (bytes.isEmpty() ? "-" : bytes);
    }

    private Path source(String program) throws IOException {
        return Files.writeString(directory.resolve("example.koko"), program);
    }

    private void assertOutput(Path source, String className, String expected) throws Exception {
        Result compiler = compile(source.toString());
        assertEquals(0, compiler.exitCode(), compiler.err());
        assertEquals("", compiler.err());
        Result program = java(List.of("-cp", ".", className));
        assertEquals(0, program.exitCode(), program.err());
        assertEquals(expected, program.out());
    }

    private void assertError(Result result) {
        assertEquals(1, result.exitCode());
        assertEquals("", result.out());
        assertFalse(result.err().isBlank());
        assertFalse(result.err().contains("Exception in thread"), result.err());
    }

    private Result compile(String... args) throws Exception {
        var command = new ArrayList<>(List.of("-jar", System.getProperty("petooc.jar")));
        command.addAll(List.of(args));
        return java(command);
    }

    private record Result(int exitCode, byte[] bytes, String err) {
        String out() {
            return new String(bytes, StandardCharsets.UTF_8);
        }
    }

    private Result java(List<String> args) throws Exception {
        return java(directory, null, args);
    }

    private Result java(Path work, Path input, List<String> args) throws Exception {
        var command = new ArrayList<>(List.of(System.getProperty("java.home") + "/bin/java",
                "-Xverify:all", "-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8"));
        command.addAll(args);
        Path stdout = work.resolve("stdout");
        Path stderr = work.resolve("stderr");
        var builder = new ProcessBuilder(command).directory(work.toFile())
                .redirectOutput(stdout.toFile()).redirectError(stderr.toFile());
        if (input != null) {
            builder.redirectInput(input.toFile());
        }
        Process process = builder.start();
        try {
            assertTrue(process.waitFor(10, TimeUnit.SECONDS), "Java process timed out");
            return new Result(process.exitValue(), Files.readAllBytes(stdout), Files.readString(stderr));
        } finally {
            process.destroyForcibly();
        }
    }
}
