find_program(LLI NAMES lli PATHS "${LLVM_TOOLS_BINARY_DIR}" NO_DEFAULT_PATH REQUIRED)

function(add_program_test name)
    add_test(NAME "${name}" COMMAND "${CMAKE_COMMAND}"
        "-DCOMPILER=$<TARGET_FILE:pthc>" "-DLLI=${LLI}" "-DNAME=${name}"
        ${ARGN} -P "${CMAKE_CURRENT_SOURCE_DIR}/check.cmake")
    set_tests_properties("${name}" PROPERTIES TIMEOUT 15)
endfunction()

string(REPEAT "Ko" 16 sixteen)
string(REPEAT "Ko" 65 letter_a)
string(REPEAT "Ko" 321 overflow)
add_program_test(example "-DINPUT=${PROJECT_SOURCE_DIR}/../test.koko" -DOUTPUT=PETOOH)
add_program_test(empty)
add_program_test(nested
    "-DSOURCE=KoKo Kud Kudah KoKo Kud Kudah ${sixteen} kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek"
    -DOUTPUT=A)
add_program_test(skipped
    "-DSOURCE=Kudkud Kud Ko Kud Ko kud Kudah ${letter_a} Kukarek kudah kud ${letter_a} Kukarek"
    -DOUTPUT=A)
add_program_test(loop_at_eof "-DSOURCE=Ko Kud-Kudah ${letter_a} Kukarek kudah kO kud" -DOUTPUT=A -DBYTES=2)
add_program_test(byte_wrap "-DSOURCE=kO Kud Ko kud kO Ko ${overflow} Kukarek" -DOUTPUT=A)
add_program_test(left_limit -DSOURCE=kudah -DSTATUS=1)
add_program_test(right_limit -DSOURCE=Kudah -DBYTES=1 -DSTATUS=1)
add_program_test(zero_memory -DBYTES=0 "-DERROR=Memory size must be positive")
add_program_test(invalid_command "-DSOURCE=Ko\n  Kuka" "-DERROR=Illegal character at line 2:3")
add_program_test(unmatched_loops "-DSOURCE=kud\n  Kud"
    "-DERROR=Unopened loop at line 1:1\nUnclosed loop at line 2:3")
add_program_test(missing_input -DINPUT=missing.koko "-DERROR=Failed to open input file")
add_program_test(missing_directory -DBITCODE=missing/output.bc "-DERROR=Failed to write output file")

add_test(NAME conformance COMMAND "${CMAKE_COMMAND}"
    "-DCOMPILER=$<TARGET_FILE:pthc>" "-DLLI=${LLI}" "-DSUITE=${PROJECT_SOURCE_DIR}/../tests"
    -P "${CMAKE_CURRENT_SOURCE_DIR}/conformance.cmake")
set_tests_properties(conformance PROPERTIES TIMEOUT 120)
