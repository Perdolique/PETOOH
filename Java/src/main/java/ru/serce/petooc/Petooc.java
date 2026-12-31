package ru.serce.petooc;

import java.io.IOException;
import java.lang.classfile.ClassBuilder;
import java.lang.classfile.ClassFile;
import java.lang.classfile.CodeBuilder;
import java.lang.classfile.Opcode;
import java.lang.classfile.TypeKind;
import java.lang.classfile.instruction.SwitchCase;
import java.lang.constant.ClassDesc;
import java.lang.constant.MethodTypeDesc;
import java.nio.charset.CharacterCodingException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.List;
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
    public static final int MAX_MEM = 65_536;
    // Each JVM method must fit in 64 KiB, including its branch table.
    private static final int COMMANDS_PER_METHOD = 2_048;
    private static final int PARTS_PER_GROUP = 32;
    private static final int MACHINE = 0;
    private static final int MEMORY = 1;
    private static final int POSITION = 2;
    private static final ClassDesc SYSTEM = ClassDesc.of("java.lang.System");
    private static final ClassDesc INPUT_STREAM = ClassDesc.of("java.io.InputStream");
    private static final ClassDesc PRINT_STREAM = ClassDesc.of("java.io.PrintStream");
    private static final ClassDesc IO_EXCEPTION = ClassDesc.of("java.io.IOException");
    private static final MethodTypeDesc PART = MethodTypeDesc.of(CD_int, CD_byte.arrayType(), CD_int);
    private static final MethodTypeDesc WRITE = MethodTypeDesc.of(CD_void, CD_int);

    public static final class Instructions {
        public static final String OP_INC = "Ko";
        public static final String OP_DEC = "kO";
        public static final String OP_INCPTR = "Kudah";
        public static final String OP_DECPTR = "kudah";
        public static final String OP_OUT = "Kukarek";
        public static final String OP_IN = "kukarek";
        public static final String OP_JMP = "Kud";
        public static final String OP_RET = "kud";
    }

    private static final Pattern COMMAND = Pattern.compile(String.join("|",
            Instructions.OP_INCPTR, Instructions.OP_DECPTR, Instructions.OP_OUT, Instructions.OP_IN,
            Instructions.OP_INC, Instructions.OP_DEC, Instructions.OP_JMP, Instructions.OP_RET));

    private record Command(String name, int jumpTarget) {}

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
        } catch (CharacterCodingException e) {
            System.err.println("Compiler error: Invalid UTF-8");
            System.exit(1);
        } catch (IOException | IllegalArgumentException e) {
            System.err.println("Compiler error: " + e.getMessage());
            System.exit(1);
        }
    }

    public void compile(String program, String className) throws IOException {
        var commands = parse(program);
        var owner = ClassDesc.ofInternalName(className);
        byte[] bytes = ClassFile.of().build(owner, builder -> {
            builder.withVersion(JAVA_27_VERSION, 0)
                    .withFlags(ACC_PUBLIC | ACC_SUPER)
                    .withField("pointer", CD_int, ACC_PRIVATE)
                    .withMethodBody(INIT_NAME, MTD_void, ACC_PUBLIC, code -> code
                            .aload(0).invokespecial(CD_Object, INIT_NAME, MTD_void).return_())
                    .withMethodBody("write", WRITE, ACC_PRIVATE | ACC_STATIC, Petooc::emitWrite);
            emitDispatcher(builder, owner, commands.size());
            for (int part = 0; part < Math.ceilDiv(commands.size(), COMMANDS_PER_METHOD); part++) {
                int start = part * COMMANDS_PER_METHOD;
                int end = Math.min(start + COMMANDS_PER_METHOD, commands.size());
                builder.withMethodBody("part" + part, PART, ACC_PRIVATE,
                        code -> emitPart(code, owner, commands, start, end));
            }
        });
        Files.write(Path.of(className + ".class"), bytes);
    }

    private static List<Command> parse(String program) {
        var commands = new ArrayList<Command>();
        var loops = new ArrayDeque<Integer>();
        var matcher = COMMAND.matcher(program);
        int position = program.startsWith("\uFEFF") ? 1 : 0;
        while (position < program.length()) {
            if (" \t\r\n-".indexOf(program.charAt(position)) >= 0) {
                position++;
                continue;
            }
            if (!matcher.region(position, program.length()).lookingAt()) {
                throw new IllegalArgumentException("Invalid command at position " + (position + 1));
            }
            String name = matcher.group();
            int target = 0;
            switch (name) {
                case Instructions.OP_JMP -> loops.push(commands.size());
                case Instructions.OP_RET -> {
                    if (loops.isEmpty()) {
                        throw new IllegalArgumentException("Unexpected kud");
                    }
                    int start = loops.pop();
                    commands.set(start, new Command(Instructions.OP_JMP, commands.size() + 1));
                    target = start + 1;
                }
            }
            commands.add(new Command(name, target));
            position = matcher.end();
        }
        if (!loops.isEmpty()) {
            throw new IllegalArgumentException("Missing kud");
        }
        return commands;
    }

    static void emitDispatcher(ClassBuilder builder, ClassDesc owner, int size) {
        int partCount = Math.ceilDiv(size, COMMANDS_PER_METHOD);
        int groupCount = Math.ceilDiv(partCount, PARTS_PER_GROUP);
        builder.withMethodBody("main", MethodTypeDesc.of(CD_void, CD_String.arrayType()),
                ACC_PUBLIC | ACC_STATIC, code -> emitMain(code, owner, size, groupCount));
        for (int group = 0; group < groupCount; group++) {
            int start = group * PARTS_PER_GROUP;
            int end = Math.min(start + PARTS_PER_GROUP, partCount);
            builder.withMethodBody("group" + group, PART, ACC_PRIVATE, code -> {
                var parts = switchCases(code, start, end);
                code.iload(POSITION).loadConstant(COMMANDS_PER_METHOD).idiv()
                        .tableswitch(parts.getFirst().target(), parts);
                for (var part : parts) {
                    code.labelBinding(part.target()).aload(MACHINE).aload(MEMORY).iload(POSITION)
                            .invokevirtual(owner, "part" + part.caseValue(), PART).ireturn();
                }
            });
        }
    }

    private static List<SwitchCase> switchCases(CodeBuilder code, int start, int end) {
        var targets = new ArrayList<SwitchCase>();
        for (int i = start; i < end; i++) {
            targets.add(SwitchCase.of(i, code.newLabel()));
        }
        return targets;
    }

    private static void emitMain(CodeBuilder code, ClassDesc owner, int size, int groupCount) {
        if (size == 0) {
            code.return_();
            return;
        }
        var groups = switchCases(code, 0, groupCount);
        code.new_(owner).dup().invokespecial(owner, INIT_NAME, MTD_void).astore(MACHINE);
        code.loadConstant(MAX_MEM).newarray(TypeKind.BYTE).astore(MEMORY);
        code.iconst_0().istore(POSITION);
        var next = code.newBoundLabel();
        var done = code.newLabel();
        code.iload(POSITION).loadConstant(size).if_icmpge(done);
        code.iload(POSITION).loadConstant(COMMANDS_PER_METHOD * PARTS_PER_GROUP).idiv().tableswitch(done, groups);
        for (var group : groups) {
            code.labelBinding(group.target()).aload(MACHINE).aload(MEMORY).iload(POSITION)
                    .invokevirtual(owner, "group" + group.caseValue(), PART).istore(POSITION).goto_(next);
        }
        code.labelBinding(done).return_();
    }

    private static void emitPart(CodeBuilder code, ClassDesc owner, List<Command> commands, int start, int end) {
        var entries = new ArrayList<SwitchCase>();
        for (int i = start + 1; i < end; i++) {
            if (commands.get(i - 1).jumpTarget() != 0) {
                entries.add(SwitchCase.of(i, code.newLabel()));
            }
        }
        if (!entries.isEmpty()) {
            var first = code.newLabel();
            code.iload(POSITION).lookupswitch(first, entries).labelBinding(first);
        }
        int nextEntry = 0;
        for (int i = start; i < end; i++) {
            if (nextEntry < entries.size() && entries.get(nextEntry).caseValue() == i) {
                code.labelBinding(entries.get(nextEntry++).target());
            }
            var command = commands.get(i);
            switch (command.name()) {
                case Instructions.OP_INCPTR -> move(code, owner, 1);
                case Instructions.OP_DECPTR -> move(code, owner, -1);
                case Instructions.OP_INC -> updateCell(code, owner, 1);
                case Instructions.OP_DEC -> updateCell(code, owner, -1);
                case Instructions.OP_IN -> cell(code, owner).getstatic(SYSTEM, "in", INPUT_STREAM)
                        .invokevirtual(INPUT_STREAM, "read", MethodTypeDesc.of(CD_int)).iconst_0()
                        .invokestatic(ClassDesc.of("java.lang.Math"), "max", MethodTypeDesc.of(CD_int, CD_int, CD_int))
                        .bastore();
                case Instructions.OP_OUT -> cell(code, owner).baload().sipush(0xff).iand()
                        .invokestatic(owner, "write", WRITE);
                case Instructions.OP_JMP -> jumpIf(code, owner, Opcode.IFEQ, command.jumpTarget());
                case Instructions.OP_RET -> jumpIf(code, owner, Opcode.IFNE, command.jumpTarget());
            }
        }
        code.loadConstant(end).ireturn();
    }

    private static void jumpIf(CodeBuilder code, ClassDesc owner, Opcode condition, int target) {
        // Share one large integer per method so nested loops cannot fill the constant pool with jump targets.
        int offset = target % COMMANDS_PER_METHOD;
        cell(code, owner).baload().ifThen(condition,
                branch -> branch.loadConstant(target - offset).loadConstant(offset).iadd().ireturn());
    }

    private static CodeBuilder cell(CodeBuilder code, ClassDesc owner) {
        return code.aload(MEMORY).aload(MACHINE).getfield(owner, "pointer", CD_int);
    }

    private static void updateCell(CodeBuilder code, ClassDesc owner, int delta) {
        cell(code, owner).dup2().baload().loadConstant(delta).iadd().bastore();
    }

    private static void move(CodeBuilder code, ClassDesc owner, int delta) {
        code.aload(MACHINE).dup().getfield(owner, "pointer", CD_int).loadConstant(delta).iadd()
                .loadConstant(MAX_MEM).invokestatic(ClassDesc.of("java.util.Objects"), "checkIndex",
                        MethodTypeDesc.of(CD_int, CD_int, CD_int))
                .putfield(owner, "pointer", CD_int);
    }

    private static void emitWrite(CodeBuilder code) {
        var success = code.newLabel();
        code.getstatic(SYSTEM, "out", PRINT_STREAM).dup().iload(0).invokevirtual(PRINT_STREAM, "write", WRITE)
                .invokevirtual(PRINT_STREAM, "checkError", MethodTypeDesc.of(CD_boolean)).ifeq(success)
                .new_(IO_EXCEPTION).dup().loadConstant("The rooster could not write a byte")
                .invokespecial(IO_EXCEPTION, INIT_NAME, MethodTypeDesc.of(CD_void, CD_String)).athrow()
                .labelBinding(success).return_();
    }
}
