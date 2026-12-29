package ru.serce.petooc;

import java.io.IOException;
import java.lang.classfile.ClassFile;
import java.lang.classfile.CodeBuilder;
import java.lang.classfile.Label;
import java.lang.classfile.TypeKind;
import java.lang.constant.ClassDesc;
import java.lang.constant.MethodTypeDesc;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.regex.Pattern;

import static java.lang.classfile.ClassFile.*;
import static java.lang.constant.ConstantDescs.*;

/**
 * PETOOH Compiler
 *
 * @author Sergey Tselovalnikov
 * @since 14.12.14
 */
public class Petooc {
    public static final int MAX_MEM = 32767;
    private static final int MEMORY = 1;
    private static final int POINTER = 2;
    private static final ClassDesc SYSTEM = ClassDesc.of("java.lang.System");
    private static final ClassDesc PRINT_STREAM = ClassDesc.of("java.io.PrintStream");

    public static final class Instructions {
        public static final String OP_INC = "Ko";
        public static final String OP_DEC = "kO";
        public static final String OP_INCPTR = "Kudah";
        public static final String OP_DECPTR = "kudah";
        public static final String OP_OUT = "Kukarek";
        public static final String OP_JMP = "Kud";
        public static final String OP_RET = "kud";
    }

    private static final Pattern COMMAND = Pattern.compile(String.join("|",
            Instructions.OP_INCPTR, Instructions.OP_DECPTR, Instructions.OP_OUT,
            Instructions.OP_INC, Instructions.OP_DEC, Instructions.OP_JMP, Instructions.OP_RET));

    private record Loop(Label start, Label end) {}

    public static void main(String[] args) {
        if (args.length != 1) {
            System.err.println("Usage: java -jar petooc.jar test.koko");
            System.exit(1);
        }
        try {
            Path source = Path.of(args[0]);
            String program = Files.readString(source);
            String name = source.getFileName().toString();
            int dot = name.indexOf('.');
            String className = dot < 0 ? name : name.substring(0, dot);
            if (className.isEmpty()) {
                throw new IllegalArgumentException("Expected a file name before the extension");
            }
            new Petooc().compile(program, className);
        } catch (IOException | IllegalArgumentException e) {
            System.err.println("Compiler error: " + e.getMessage());
            System.exit(1);
        }
    }

    public void compile(String program, String className) throws IOException {
        String commands = program.replaceAll("[^adehkKoOru]", "");
        var mainType = MethodTypeDesc.of(CD_void, CD_String.arrayType());
        byte[] bytes = ClassFile.of().build(ClassDesc.ofInternalName(className), builder -> builder
                .withVersion(JAVA_27_VERSION, 0)
                .withFlags(ACC_PUBLIC | ACC_SUPER)
                .withMethodBody(INIT_NAME, MTD_void, ACC_PUBLIC, code -> code
                        .aload(0).invokespecial(CD_Object, INIT_NAME, MTD_void).return_())
                .withMethodBody("main", mainType, ACC_PUBLIC | ACC_STATIC, code -> {
                    code.sipush(MAX_MEM).newarray(TypeKind.BYTE).astore(MEMORY);
                    code.iconst_0().istore(POINTER);
                    emitCommands(code, commands);
                    code.return_();
                }));
        Files.write(Path.of(className + ".class"), bytes);
    }

    private static void emitCommands(CodeBuilder code, String program) {
        var loops = new ArrayDeque<Loop>();
        var commands = COMMAND.matcher(program);
        int position = 0;
        while (position < program.length()) {
            if (!commands.region(position, program.length()).lookingAt()) {
                throw new IllegalArgumentException("Invalid command at position " + (position + 1));
            }
            switch (commands.group()) {
                case Instructions.OP_INC -> updateCell(code, 1);
                case Instructions.OP_DEC -> updateCell(code, -1);
                case Instructions.OP_INCPTR -> code.iinc(POINTER, 1);
                case Instructions.OP_DECPTR -> code.iinc(POINTER, -1);
                case Instructions.OP_OUT -> code.getstatic(SYSTEM, "out", PRINT_STREAM)
                        .aload(MEMORY).iload(POINTER).baload().sipush(0xff).iand()
                        .invokevirtual(PRINT_STREAM, "print", MethodTypeDesc.of(CD_void, CD_char));
                case Instructions.OP_JMP -> {
                    var loop = new Loop(code.newBoundLabel(), code.newLabel());
                    loops.push(loop);
                    code.aload(MEMORY).iload(POINTER).baload().ifeq(loop.end());
                }
                case Instructions.OP_RET -> {
                    if (loops.isEmpty()) {
                        throw new IllegalArgumentException("Unexpected kud");
                    }
                    var loop = loops.pop();
                    code.goto_(loop.start()).labelBinding(loop.end());
                }
            }
            position = commands.end();
        }
        if (!loops.isEmpty()) {
            throw new IllegalArgumentException("Missing kud");
        }
    }

    private static void updateCell(CodeBuilder code, int delta) {
        code.aload(MEMORY).iload(POINTER).dup2().baload().loadConstant(delta).iadd().bastore();
    }
}
