package ru.serce.petooc;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.IOException;
import java.lang.classfile.ClassFile;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeUnit;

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

    private record Result(int exitCode, String out, String err) {}

    private Result java(List<String> args) throws Exception {
        var command = new ArrayList<>(List.of(System.getProperty("java.home") + "/bin/java",
                "-Xverify:all", "-Dfile.encoding=UTF-8", "-Dstdout.encoding=UTF-8"));
        command.addAll(args);
        Path stdout = directory.resolve("stdout");
        Path stderr = directory.resolve("stderr");
        Process process = new ProcessBuilder(command).directory(directory.toFile())
                .redirectOutput(stdout.toFile()).redirectError(stderr.toFile()).start();
        try {
            assertTrue(process.waitFor(10, TimeUnit.SECONDS), "Java process timed out");
            return new Result(process.exitValue(), Files.readString(stdout), Files.readString(stderr));
        } finally {
            process.destroyForcibly();
        }
    }
}
