package ru.serce.petooc;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.lang.classfile.ClassFile;
import java.lang.classfile.ClassTransform;
import java.lang.classfile.Instruction;
import java.lang.classfile.Opcode;
import java.lang.constant.ClassDesc;
import java.lang.constant.MethodTypeDesc;
import java.lang.reflect.InvocationTargetException;
import java.net.URL;
import java.net.URLClassLoader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.regex.Pattern;

import static java.lang.constant.ConstantDescs.*;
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
    void skipsDeeplyNestedLoopsAcrossMethods() throws Exception {
        String program = "Kud".repeat(50_000) + "Ko".repeat(5000) + "kud".repeat(50_000)
                + "Ko".repeat(65) + "Kukarek";
        assertOutput(source(program), "example", "A");
    }

    @Test
    void runsTenThousandIncrements() throws Exception {
        assertOutput(source("Ko".repeat(10000) + "Kukarek"), "example", "\u0010");
    }

    @Test
    void dispatcherFitsTheJvmMethodLimitForMillionsOfCommands() {
        var owner = ClassDesc.of("Flock");
        var classFile = ClassFile.of();
        byte[] bytes = classFile.build(owner, builder -> Petooc.emitDispatcher(builder, owner, 8_500_000));
        assertEquals(List.of(), classFile.verify(bytes));
    }

    @Test
    void repeatsAcrossGroupsOfMethods() throws Exception {
        String program = "KoKo Kud " + "Kudah kudah ".repeat(1500) + "Kukarek Kukarek "
                + "Kudah kudah ".repeat(32_000) + "Kukarek kO kud";
        assertOutput(source(program), "example", "\u0002\u0002\u0002\u0001\u0001\u0001");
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
    @ValueSource(strings = {"KudKo", "kud", "KoKuka", "kukarek Kukarek Kud", "K-o"})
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

    @Test
    void keepsTheFirstByteWhenReadingFails() throws Exception {
        var failure = new IOException("Empty feed bin");
        var input = new InputStream() {
            public int read() throws IOException {
                throw failure;
            }
        };
        var output = new ByteArrayOutputStream();
        assertSame(failure, runWithBrokenStream(input, output));
        assertArrayEquals(new byte[] {0}, output.toByteArray());
    }

    @Test
    void stopsBeforeReadingWhenWritingFails() throws Exception {
        var input = new ByteArrayInputStream(new byte[] {0x4B});
        var output = new OutputStream() {
            public void write(int value) throws IOException {
                throw new IOException("No room in the nest");
            }
        };
        assertInstanceOf(IOException.class, runWithBrokenStream(input, output));
        assertEquals(0x4B, input.read());
    }

    private Throwable runWithBrokenStream(InputStream input, OutputStream output) throws Exception {
        Result compiler = compile(source("Kukarek kukarek Kukarek").toString());
        assertEquals(0, compiler.exitCode(), compiler.err());
        var stdin = System.in;
        var stdout = System.out;
        try (var loader = new URLClassLoader(new URL[] {directory.toUri().toURL()})) {
            var main = loader.loadClass("example").getMethod("main", String[].class);
            System.setIn(input);
            System.setOut(new PrintStream(output));
            return assertThrows(InvocationTargetException.class,
                    () -> main.invoke(null, (Object) new String[0])).getCause();
        } finally {
            System.setIn(stdin);
            System.setOut(stdout);
        }
    }

    @Test
    void rechecksTheCellInANonzeroEmptyLoop() throws Exception {
        Result compiler = compile(source("kukarek Kudkud").toString());
        assertEquals(0, compiler.exitCode(), compiler.err());
        var file = directory.resolve("example.class");
        var classFile = ClassFile.of();
        var system = ClassDesc.of("java.lang.System");
        var input = ClassDesc.of("java.io.InputStream");
        var output = ClassDesc.of("java.io.PrintStream");
        // Record each cell check and feed zero to the third check to stop the loop.
        Files.write(file, classFile.transformClass(classFile.parse(file),
                ClassTransform.transformingMethodBodies((code, element) -> {
                    code.with(element);
                    if (element instanceof Instruction op && op.opcode() == Opcode.BALOAD) {
                        code.getstatic(system, "out", output).swap()
                                .invokevirtual(output, "write", MethodTypeDesc.of(CD_void, CD_int))
                                .getstatic(system, "out", output).invokevirtual(output, "flush", MTD_void)
                                .getstatic(system, "in", input)
                                .invokevirtual(input, "read", MethodTypeDesc.of(CD_int));
                    }
                })));
        Path feed = Files.write(directory.resolve("feed.in"), new byte[] {1, 1, 1, 0});
        Result program = java(directory, feed, List.of("-cp", ".", "example"));
        assertEquals(0, program.exitCode(), program.err());
        assertArrayEquals(new byte[] {1, 1, 1}, program.bytes());
    }

    private static final Path SUITE = Path.of("../tests");
    private static final Pattern CASE = Pattern.compile("([\\w-]+(?:/[\\w-]+)*) (-|[\\w-]+(?:/[\\w-]+)*\\.in) ((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))");

    @Test
    void checksSharedPrograms() throws Exception {
        var unexpected = new ArrayList<String>();
        var names = new HashSet<String>();
        for (String line : Files.readAllLines(SUITE.resolve("cases.txt"))) {
            var row = CASE.matcher(line);
            assertTrue(row.matches(), line);
            String name = row.group(1);
            assertTrue(names.add(name), "Duplicate case: " + name);
            String expected = row.group(3);
            String actual = runCase(name, row.group(2));
            String detail = name + ": expected " + expected + ", got " + actual;
            System.out.println(detail);
            if (!actual.equals(expected)) {
                unexpected.add(detail);
            }
        }
        assertFalse(names.isEmpty(), "Empty PETOOH test suite");
        String report = System.getenv("PETOOH_REPORT");
        if (report != null) {
            Files.writeString(Path.of(report), (names.size() - unexpected.size()) + " " + names.size() + "\n");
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
                "Compiler error: (Invalid command at position \\d+|Unexpected kud|Missing kud|Invalid UTF-8)")) {
            return "syntax -";
        }
        assertEquals(0, compiler.exitCode(), name + ": " + compiler.err());
        assertEquals("", compiler.err(), name);
        var program = java(work, data, List.of("-cp", ".", "Chick"));
        String status = "ok";
        if (program.exitCode() == 1 && program.err().startsWith(
                "Exception in thread \"main\" java.lang.IndexOutOfBoundsException:")) {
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
        assertArrayEquals(expected.getBytes(StandardCharsets.ISO_8859_1), program.bytes());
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
