REPORT zpetooh.

CLASS lcx_petooh DEFINITION FINAL INHERITING FROM cx_static_check.
  PUBLIC SECTION.
    DATA detail TYPE string READ-ONLY.
    METHODS constructor IMPORTING detail TYPE string.
ENDCLASS.

CLASS lcx_petooh IMPLEMENTATION.
  METHOD constructor.
    super->constructor( ).
    me->detail = detail.
  ENDMETHOD.
ENDCLASS.

INTERFACE lif_files.
  TYPES byte TYPE x LENGTH 1.
  TYPES bytes TYPE STANDARD TABLE OF byte WITH EMPTY KEY.
  TYPES block TYPE x LENGTH 1024.
  TYPES blocks TYPE STANDARD TABLE OF block WITH EMPTY KEY.

  METHODS read_input RETURNING VALUE(data) TYPE xstring RAISING lcx_petooh.
  METHODS write_output IMPORTING data TYPE bytes append TYPE abap_bool RAISING lcx_petooh.
ENDINTERFACE.

CLASS lcl_report DEFINITION FINAL.
  PUBLIC SECTION.
    TYPES preview_rows TYPE STANDARD TABLE OF string WITH EMPTY KEY.
    CLASS-METHODS unpack
      IMPORTING blocks TYPE lif_files=>blocks length TYPE i
      RETURNING VALUE(data) TYPE xstring
      RAISING lcx_petooh.
    CLASS-METHODS preview
      IMPORTING output TYPE xstring
      RETURNING VALUE(rows) TYPE preview_rows.
    CLASS-METHODS check_output
      IMPORTING source_path TYPE string input_path TYPE string output_path TYPE string
      RAISING lcx_petooh.
  PRIVATE SECTION.
    CLASS-METHODS path_key IMPORTING path TYPE string RETURNING VALUE(key) TYPE string.
ENDCLASS.

CLASS lcl_report IMPLEMENTATION.
  METHOD unpack.
    CONCATENATE LINES OF blocks INTO data IN BYTE MODE.
    IF length < 0 OR length > xstrlen( data ).
      RAISE EXCEPTION NEW lcx_petooh( 'The file could not be read in full' ).
    ENDIF.
    data = data(length).
  ENDMETHOD.

  METHOD preview.
    TRY.
        DATA(text) = cl_abap_codepage=>convert_from( output ).
        FIND FIRST OCCURRENCE OF PCRE '[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]' IN text.
        IF sy-subrc <> 0.
          REPLACE ALL OCCURRENCES OF PCRE '\r\n?' IN text WITH cl_abap_char_utilities=>newline.
          REPLACE ALL OCCURRENCES OF cl_abap_char_utilities=>horizontal_tab IN text WITH `    `.
          SPLIT text AT cl_abap_char_utilities=>newline INTO TABLE rows.
          " NEW-LINE only advances after a WRITE, even with SET BLANK LINES ON.
          LOOP AT rows ASSIGNING FIELD-SYMBOL(<row>).
            IF <row> IS INITIAL.
              <row> = ` `.
            ENDIF.
          ENDLOOP.
          RETURN.
        ENDIF.
      CATCH cx_sy_conversion_codepage.
    ENDTRY.
    APPEND |Hex: { output }| TO rows.
  ENDMETHOD.

  METHOD path_key.
    key = to_upper( path ).
    REPLACE ALL OCCURRENCES OF '\' IN key WITH '/'.
  ENDMETHOD.

  METHOD check_output.
    IF output_path IS INITIAL.
      RETURN.
    ENDIF.
    DATA(target) = path_key( output_path ).
    IF target = path_key( source_path ) OR target = path_key( input_path ).
      RAISE EXCEPTION NEW lcx_petooh( 'Choose a separate file for the output' ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.

CLASS ltcl_petooh DEFINITION DEFERRED.
CLASS lcl_petooh DEFINITION FINAL CREATE PRIVATE FRIENDS ltcl_petooh.
  PUBLIC SECTION.
    TYPES:
      BEGIN OF result,
        status TYPE string,
        output TYPE xstring,
        detail TYPE string,
      END OF result.
    CLASS-METHODS execute
      IMPORTING source        TYPE xstring
                input         TYPE xstring OPTIONAL
                reader        TYPE REF TO lif_files OPTIONAL
                writer        TYPE REF TO lif_files OPTIONAL
      RETURNING VALUE(answer) TYPE result.
  PRIVATE SECTION.
    CONSTANTS max_cells TYPE i VALUE 65536.
    TYPES:
      BEGIN OF instruction,
        command TYPE string,
        jump    TYPE i,
      END OF instruction.
    DATA code TYPE STANDARD TABLE OF instruction WITH EMPTY KEY.
    DATA cells TYPE x LENGTH max_cells.
    DATA pointer TYPE i.
    DATA pc TYPE i VALUE 1.
    DATA reader TYPE REF TO lif_files.
    DATA writer TYPE REF TO lif_files.
    DATA input TYPE xstring.
    DATA offset TYPE i.
    DATA output TYPE xstring.
    DATA write_attempted TYPE abap_bool.

    METHODS parse IMPORTING source TYPE xstring RAISING lcx_petooh.
    METHODS step RAISING lcx_petooh.
ENDCLASS.

CLASS lcl_petooh IMPLEMENTATION.
  METHOD parse.
    CONSTANTS bom TYPE x LENGTH 3 VALUE 'EFBBBF'.
    DATA(bytes) = source.
    IF xstrlen( bytes ) >= 3 AND bytes(3) = bom.
      bytes = bytes+3.
    ENDIF.

    TRY.
        DATA(text) = cl_abap_codepage=>convert_from( bytes ).
      CATCH cx_sy_conversion_codepage.
        RAISE EXCEPTION NEW lcx_petooh( 'Invalid UTF-8 in the source' ).
    ENDTRY.
    " Only ASCII can follow the optional BOM, even if a decoder strips a second one.
    IF strlen( text ) <> xstrlen( bytes ).
      RAISE EXCEPTION NEW lcx_petooh( 'Unexpected non-ASCII text in the source' ).
    ENDIF.

    DATA openings TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    FIND ALL OCCURRENCES OF PCRE 'Kudah|kudah|Kukarek|kukarek|Ko|kO|Kud|kud|[^\x20\t\r\n-]'
      IN text RESULTS DATA(tokens).
    LOOP AT tokens ASSIGNING FIELD-SYMBOL(<token>).
      DATA(position) = sy-tabix.
      IF <token>-length = 1.
        RAISE EXCEPTION NEW lcx_petooh( |Invalid command at instruction { position }| ).
      ENDIF.

      APPEND INITIAL LINE TO code ASSIGNING FIELD-SYMBOL(<op>).
      <op>-command = substring( val = text off = <token>-offset len = <token>-length ).
      CASE <op>-command.
        WHEN 'Kud'.
          APPEND position TO openings.
        WHEN 'kud'.
          IF openings IS INITIAL.
            RAISE EXCEPTION NEW lcx_petooh( |Unexpected kud at instruction { position }| ).
          ENDIF.
          <op>-jump = openings[ lines( openings ) ].
          DELETE openings INDEX lines( openings ).
          code[ <op>-jump ]-jump = position.
      ENDCASE.
    ENDLOOP.

    IF openings IS NOT INITIAL.
      DATA(start) = openings[ lines( openings ) ].
      RAISE EXCEPTION NEW lcx_petooh( |Unmatched Kud at instruction { start }| ).
    ENDIF.
  ENDMETHOD.

  METHOD step.
    ASSIGN code[ pc ] TO FIELD-SYMBOL(<op>).
    CASE <op>-command.
      WHEN 'Ko'.
        cells+pointer(1) = ( CONV i( cells+pointer(1) ) + 1 ) MOD 256.
      WHEN 'kO'.
        cells+pointer(1) = ( CONV i( cells+pointer(1) ) - 1 ) MOD 256.
      WHEN 'Kudah'.
        IF pointer = max_cells - 1.
          RAISE EXCEPTION NEW lcx_petooh( 'Cannot move right of the last cell' ).
        ENDIF.
        pointer += 1.
      WHEN 'kudah'.
        IF pointer = 0.
          RAISE EXCEPTION NEW lcx_petooh( 'Cannot move left of the first cell' ).
        ENDIF.
        pointer -= 1.
      WHEN 'Kukarek'.
        IF writer IS BOUND.
          write_attempted = abap_true.
          writer->write_output( data = VALUE #( ( cells+pointer(1) ) ) append = xsdbool( output IS NOT INITIAL ) ).
        ENDIF.
        CONCATENATE output cells+pointer(1) INTO output IN BYTE MODE.
      WHEN 'kukarek'.
        IF reader IS BOUND.
          input = reader->read_input( ).
          CLEAR reader.
        ENDIF.
        IF offset < xstrlen( input ).
          cells+pointer(1) = input+offset(1).
          offset += 1.
        ELSE.
          cells+pointer(1) = '00'.
        ENDIF.
      WHEN 'Kud'.
        IF CONV i( cells+pointer(1) ) = 0.
          pc = <op>-jump.
        ENDIF.
      WHEN 'kud'.
        IF CONV i( cells+pointer(1) ) <> 0.
          pc = <op>-jump.
        ENDIF.
    ENDCASE.
    pc += 1.
  ENDMETHOD.

  METHOD execute.
    DATA(machine) = NEW lcl_petooh( ).
    TRY.
        machine->parse( source ).
      CATCH lcx_petooh INTO DATA(syntax_error).
        answer-status = 'syntax'.
        answer-detail = syntax_error->detail.
        RETURN.
    ENDTRY.

    machine->input = input.
    machine->reader = reader.
    machine->writer = writer.
    answer-status = 'ok'.
    TRY.
        WHILE machine->pc <= lines( machine->code ).
          machine->step( ).
        ENDWHILE.
      CATCH lcx_petooh INTO DATA(runtime_error).
        answer-status = 'runtime'.
        answer-detail = runtime_error->detail.
    ENDTRY.
    IF writer IS BOUND AND machine->write_attempted = abap_false.
      TRY.
          writer->write_output( data = VALUE #( ) append = abap_false ).
        CATCH lcx_petooh INTO DATA(file_error).
          answer-status = 'runtime'.
          answer-detail = condense( |{ answer-detail } { file_error->detail }| ).
      ENDTRY.
    ENDIF.
    answer-output = machine->output.
  ENDMETHOD.
ENDCLASS.

CLASS ltcl_petooh DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PUBLIC SECTION.
    INTERFACES lif_files.
  PRIVATE SECTION.
    DATA input TYPE xstring.
    DATA saved TYPE xstring.
    DATA reads TYPE i.
    DATA writes TYPE i.
    DATA fail_read TYPE abap_bool.
    DATA fail_write TYPE i.
    METHODS run_program IMPORTING source TYPE string RETURNING VALUE(output) TYPE xstring.
    METHODS assert_error IMPORTING source TYPE string expected TYPE string status TYPE string DEFAULT 'syntax'.
    METHODS example FOR TESTING.
    METHODS empty_program FOR TESTING.
    METHODS separators FOR TESTING.
    METHODS moving_between_cells FOR TESTING.
    METHODS wraparound FOR TESTING.
    METHODS wrap_before_loop FOR TESTING.
    METHODS preserve_spaces FOR TESTING.
    METHODS final_loop FOR TESTING.
    METHODS nested_loops FOR TESTING.
    METHODS skip_nested_loops FOR TESTING.
    METHODS deep_loops FOR TESTING.
    METHODS long_program FOR TESTING.
    METHODS missing_loop_end FOR TESTING.
    METHODS unexpected_loop_end FOR TESTING.
    METHODS incomplete_command FOR TESTING.
    METHODS left_boundary FOR TESTING.
    METHODS last_cell FOR TESTING.
    METHODS right_boundary FOR TESTING.
    METHODS empty_loop FOR TESTING RAISING lcx_petooh.
    METHODS binary_upload FOR TESTING RAISING lcx_petooh.
    METHODS separate_files FOR TESTING RAISING lcx_petooh.
    METHODS preview_only FOR TESTING.
    METHODS truncated_upload FOR TESTING.
    METHODS invalid_source FOR TESTING.
    METHODS syntax_before_io FOR TESTING.
    METHODS failed_read FOR TESTING.
    METHODS failed_write FOR TESTING.
    METHODS failed_append FOR TESTING.
    METHODS save_prefix FOR TESTING.
    METHODS save_binary FOR TESTING.
    METHODS empty_file FOR TESTING.
    METHODS empty_prefix FOR TESTING.
    METHODS empty_file_failure FOR TESTING.
    METHODS binary_preview FOR TESTING.
    METHODS text_preview FOR TESTING.
    METHODS blank_lines FOR TESTING.
ENDCLASS.

CLASS ltcl_petooh IMPLEMENTATION.
  METHOD lif_files~read_input.
    reads += 1.
    IF fail_read = abap_true.
      RAISE EXCEPTION NEW lcx_petooh( 'Cannot read the input file' ).
    ENDIF.
    data = input.
  ENDMETHOD.

  METHOD lif_files~write_output.
    writes += 1.
    IF writes = fail_write.
      RAISE EXCEPTION NEW lcx_petooh( 'Cannot write the output file' ).
    ENDIF.
    IF append = abap_false.
      CLEAR saved.
    ENDIF.
    LOOP AT data INTO DATA(cell).
      CONCATENATE saved cell INTO saved IN BYTE MODE.
    ENDLOOP.
  ENDMETHOD.

  METHOD run_program.
    DATA(result) = lcl_petooh=>execute( source = cl_abap_codepage=>convert_to( source ) ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `ok` msg = result-detail ).
    output = result-output.
  ENDMETHOD.

  METHOD assert_error.
    DATA(result) = lcl_petooh=>execute( source = cl_abap_codepage=>convert_to( source ) ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = status ).
    cl_abap_unit_assert=>assert_equals( act = result-detail exp = expected ).
    cl_abap_unit_assert=>assert_initial( result-output ).
  ENDMETHOD.

  METHOD example.
    DATA(source) = `KoKoKoKoKoKoKoKoKoKo Kud-Kudah KoKoKoKoKoKoKoKo kudah kO kud-Kudah Kukarek`
                && `kudah KoKoKo Kud-Kudah kOkOkOkO kudah kO kud-Kudah Ko Kukarek`
                && `kudah KoKoKoKo Kud-Kudah KoKoKoKo kudah kO kud-Kudah kO Kukarek`
                && `kOkOkOkOkO Kukarek Kukarek kOkOkOkOkOkOkO Kukarek`.
    DATA(output) = run_program( source ).
    cl_abap_unit_assert=>assert_equals( act = output exp = CONV xstring( '5045544F4F48' ) ).
    cl_abap_unit_assert=>assert_equals( act = lcl_report=>preview( output )
                                       exp = VALUE lcl_report=>preview_rows( ( `PETOOH` ) ) ).
  ENDMETHOD.

  METHOD empty_program.
    cl_abap_unit_assert=>assert_initial( run_program( `` ) ).
  ENDMETHOD.

  METHOD separators.
    DATA(source) = repeat( val = `Ko- ` occ = 65 ) && cl_abap_char_utilities=>newline && `Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '41' ) ).
  ENDMETHOD.

  METHOD moving_between_cells.
    DATA(source) = repeat( val = `Ko` occ = 65 ) && `Kudah`
                && repeat( val = `Ko` occ = 66 ) && `Kukarek kudah Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '4241' ) ).
  ENDMETHOD.

  METHOD wraparound.
    DATA(output) = run_program( `kO Kukarek Ko Kukarek` ).
    cl_abap_unit_assert=>assert_equals( act = output exp = CONV xstring( 'FF00' ) ).
  ENDMETHOD.

  METHOD wrap_before_loop.
    DATA(source) = repeat( val = `Ko` occ = 256 ) && `Kud Kukarek kO kud`.
    cl_abap_unit_assert=>assert_initial( run_program( source ) ).
  ENDMETHOD.

  METHOD preserve_spaces.
    DATA(source) = repeat( val = `Ko` occ = 32 ) && `Kukarek Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '2020' ) ).
  ENDMETHOD.

  METHOD final_loop.
    DATA(source) = `Ko Kud Kudah` && repeat( val = `Ko` occ = 65 ) && `Kukarek kudah kO kud`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '41' ) ).
  ENDMETHOD.

  METHOD nested_loops.
    DATA(source) = `KoKo Kud Kudah KoKo Kud Kudah` && repeat( val = `Ko` occ = 16 )
                && `kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '41' ) ).
  ENDMETHOD.

  METHOD skip_nested_loops.
    DATA(source) = repeat( val = `Ko` occ = 65 ) && `Kudah`
                && `Kudkud Kud Ko Kud Kukarek kud kudah Kukarek Kudah kud`.
    cl_abap_unit_assert=>assert_initial( run_program( source ) ).
  ENDMETHOD.

  METHOD deep_loops.
    DATA(source) = `Ko` && repeat( val = `Kud` occ = 4096 ) && `kO`
                && repeat( val = `kud` occ = 4096 ) && repeat( val = `Ko` occ = 65 ) && `Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '41' ) ).
  ENDMETHOD.

  METHOD long_program.
    DATA(source) = repeat( val = `Ko` occ = 65601 ) && `Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '41' ) ).
  ENDMETHOD.

  METHOD missing_loop_end.
    assert_error( source = `kudah KudKo` expected = `Unmatched Kud at instruction 2` ).
  ENDMETHOD.

  METHOD unexpected_loop_end.
    assert_error( source = `kud` expected = `Unexpected kud at instruction 1` ).
  ENDMETHOD.

  METHOD incomplete_command.
    assert_error( source = `KoKuka` expected = `Invalid command at instruction 2` ).
  ENDMETHOD.

  METHOD left_boundary.
    assert_error( source = `kudah` status = `runtime` expected = `Cannot move left of the first cell` ).
  ENDMETHOD.

  METHOD last_cell.
    DATA(source) = repeat( val = `Kudah` occ = 65535 ) && repeat( val = `Ko` occ = 65 ) && `Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = run_program( source ) exp = CONV xstring( '41' ) ).
  ENDMETHOD.

  METHOD right_boundary.
    assert_error( source = repeat( val = `Kudah` occ = 65536 )
                  status = `runtime` expected = `Cannot move right of the last cell` ).
  ENDMETHOD.

  METHOD empty_loop.
    DATA(machine) = NEW lcl_petooh( ).
    machine->writer = me.
    machine->parse( cl_abap_codepage=>convert_to( `Ko Kukarek Kudkud Kukarek` ) ).
    DO 3 TIMES.
      machine->step( ).
    ENDDO.
    cl_abap_unit_assert=>assert_equals( act = saved exp = CONV xstring( '01' ) ).
    DO 3 TIMES.
      machine->step( ).
      cl_abap_unit_assert=>assert_equals( act = machine->pc exp = 4 ).
    ENDDO.
  ENDMETHOD.

  METHOD binary_upload.
    DATA blocks TYPE lif_files=>blocks.
    APPEND '4B0D0A6F' TO blocks.
    DATA(source) = lcl_report=>unpack( blocks = blocks length = 4 ).
    cl_abap_unit_assert=>assert_equals( act = source exp = CONV xstring( '4B0D0A6F' ) ).
    DATA(result) = lcl_petooh=>execute( source = source ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `syntax` ).
    APPEND 'FF00' TO blocks.
    DATA(bytes) = lcl_report=>unpack( blocks = blocks length = 1026 ).
    DATA(tail) = bytes+1024.
    cl_abap_unit_assert=>assert_equals( act = tail exp = CONV xstring( 'FF00' ) ).
  ENDMETHOD.

  METHOD separate_files.
    DATA(source) = `C:\Coop\Chick.koko`.
    DATA(feed) = `C:\Coop\Feed.bin`.
    lcl_report=>check_output( source_path = source input_path = feed output_path = `C:\Coop\Crow.bin` ).
    lcl_report=>check_output( source_path = source input_path = `` output_path = `` ).
    TRY.
        lcl_report=>check_output( source_path = source input_path = feed output_path = `c:/coop/chick.koko` ).
        cl_abap_unit_assert=>fail( msg = 'Overwriting the program' ).
      CATCH lcx_petooh.
    ENDTRY.
    TRY.
        lcl_report=>check_output( source_path = source input_path = feed output_path = feed ).
        cl_abap_unit_assert=>fail( msg = 'Overwriting the feed' ).
      CATCH lcx_petooh.
    ENDTRY.
  ENDMETHOD.

  METHOD preview_only.
    input = '4B'.
    DATA(source) = cl_abap_codepage=>convert_to( `kukarek Kukarek` ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `ok` ).
    cl_abap_unit_assert=>assert_equals( act = result-output exp = input ).
    cl_abap_unit_assert=>assert_initial( writes ).
  ENDMETHOD.

  METHOD truncated_upload.
    TRY.
        lcl_report=>unpack( blocks = VALUE #( ) length = 1 ).
        cl_abap_unit_assert=>fail( msg = 'Missing input bytes' ).
      CATCH lcx_petooh INTO DATA(error).
        cl_abap_unit_assert=>assert_equals( act = error->detail exp = `The file could not be read in full` ).
    ENDTRY.
  ENDMETHOD.

  METHOD invalid_source.
    DATA(result) = lcl_petooh=>execute( source = CONV xstring( '4B6FC080' ) reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `syntax` ).
    cl_abap_unit_assert=>assert_initial( writes ).
  ENDMETHOD.

  METHOD syntax_before_io.
    saved = 'AB'.
    DATA(source) = cl_abap_codepage=>convert_to( `kukarek Kukarek Kud` ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `syntax` ).
    cl_abap_unit_assert=>assert_initial( reads ).
    cl_abap_unit_assert=>assert_initial( writes ).
    cl_abap_unit_assert=>assert_equals( act = saved exp = CONV xstring( 'AB' ) ).
  ENDMETHOD.

  METHOD failed_read.
    fail_read = abap_true.
    DATA(source) = cl_abap_codepage=>convert_to( `Kukarek kukarek Kukarek` ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `runtime` ).
    cl_abap_unit_assert=>assert_equals( act = result-detail exp = `Cannot read the input file` ).
    cl_abap_unit_assert=>assert_equals( act = result-output exp = CONV xstring( '00' ) ).
    cl_abap_unit_assert=>assert_equals( act = saved exp = result-output ).
  ENDMETHOD.

  METHOD failed_write.
    fail_write = 1.
    DATA(source) = cl_abap_codepage=>convert_to( `Kukarek kukarek` ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `runtime` ).
    cl_abap_unit_assert=>assert_equals( act = result-detail exp = `Cannot write the output file` ).
    cl_abap_unit_assert=>assert_initial( reads ).
    cl_abap_unit_assert=>assert_equals( act = writes exp = 1 ).
    cl_abap_unit_assert=>assert_initial( result-output ).
  ENDMETHOD.

  METHOD failed_append.
    fail_write = 2.
    DATA(source) = cl_abap_codepage=>convert_to( `Ko Kukarek Kukarek kukarek` ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `runtime` ).
    cl_abap_unit_assert=>assert_equals( act = result-output exp = CONV xstring( '01' ) ).
    cl_abap_unit_assert=>assert_equals( act = saved exp = result-output ).
    cl_abap_unit_assert=>assert_initial( reads ).
  ENDMETHOD.

  METHOD save_prefix.
    input = 'FF'.
    DATA(source) = cl_abap_codepage=>convert_to( `kukarek Kukarek kudah` ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `runtime` ).
    cl_abap_unit_assert=>assert_equals( act = result-output exp = CONV xstring( 'FF' ) ).
    cl_abap_unit_assert=>assert_equals( act = saved exp = result-output ).
    cl_abap_unit_assert=>assert_equals( act = lcl_report=>preview( result-output )
                                       exp = VALUE lcl_report=>preview_rows( ( `Hex: FF` ) ) ).
  ENDMETHOD.

  METHOD save_binary.
    input = '00FF0D0A'.
    saved = 'AB'.
    DATA(source) = cl_abap_codepage=>convert_to( repeat( val = `kukarek Kukarek ` occ = 5 ) ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `ok` ).
    cl_abap_unit_assert=>assert_equals( act = reads exp = 1 ).
    cl_abap_unit_assert=>assert_equals( act = result-output exp = CONV xstring( '00FF0D0A00' ) ).
    cl_abap_unit_assert=>assert_equals( act = saved exp = result-output ).
  ENDMETHOD.

  METHOD empty_file.
    saved = 'AB'.
    DATA(result) = lcl_petooh=>execute( source = VALUE #( ) reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `ok` ).
    cl_abap_unit_assert=>assert_initial( reads ).
    cl_abap_unit_assert=>assert_initial( saved ).
  ENDMETHOD.

  METHOD empty_prefix.
    saved = 'AB'.
    DATA(source) = cl_abap_codepage=>convert_to( `kudah` ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `runtime` ).
    cl_abap_unit_assert=>assert_initial( saved ).
  ENDMETHOD.

  METHOD empty_file_failure.
    fail_write = 1.
    DATA(result) = lcl_petooh=>execute( source = VALUE #( ) writer = me ).
    cl_abap_unit_assert=>assert_equals( act = result-status exp = `runtime` ).
    cl_abap_unit_assert=>assert_equals( act = result-detail exp = `Cannot write the output file` ).
    cl_abap_unit_assert=>assert_initial( result-output ).
  ENDMETHOD.

  METHOD binary_preview.
    DATA(rows) = lcl_report=>preview( CONV xstring( '410042' ) ).
    cl_abap_unit_assert=>assert_equals( act = rows exp = VALUE lcl_report=>preview_rows( ( `Hex: 410042` ) ) ).
  ENDMETHOD.

  METHOD text_preview.
    DATA(rows) = lcl_report=>preview( CONV xstring( '410D0A420943' ) ).
    cl_abap_unit_assert=>assert_equals( act = rows exp = VALUE lcl_report=>preview_rows( ( `A` ) ( `B    C` ) ) ).
  ENDMETHOD.

  METHOD blank_lines.
    input = '0A410A0A420A2020200A0A'.
    DATA(source) = cl_abap_codepage=>convert_to( repeat( val = `kukarek Kukarek ` occ = xstrlen( input ) ) ).
    DATA(result) = lcl_petooh=>execute( source = source reader = me writer = me ).
    DATA(rows) = lcl_report=>preview( result-output ).
    DATA(expected) = VALUE lcl_report=>preview_rows( ( ` ` ) ( `A` ) ( ` ` ) ( `B` ) ( `   ` ) ( ` ` ) ).
    cl_abap_unit_assert=>assert_equals( act = rows exp = expected ).
    cl_abap_unit_assert=>assert_equals( act = result-output exp = input ).
    cl_abap_unit_assert=>assert_equals( act = saved exp = input ).
  ENDMETHOD.
ENDCLASS.

CLASS lcl_gui_files DEFINITION FINAL.
  PUBLIC SECTION.
    INTERFACES lif_files.
    DATA input_path TYPE string.
    DATA output_path TYPE string.

    CLASS-METHODS choose_file
      IMPORTING title TYPE string filter TYPE string OPTIONAL
      RETURNING VALUE(path) TYPE string
      RAISING lcx_petooh.
    CLASS-METHODS choose_output RETURNING VALUE(path) TYPE string RAISING lcx_petooh.
    CLASS-METHODS upload IMPORTING path TYPE string RETURNING VALUE(bytes) TYPE xstring RAISING lcx_petooh.
ENDCLASS.

CLASS lcl_gui_files IMPLEMENTATION.
  METHOD choose_file.
    DATA files TYPE filetable.
    DATA count TYPE i.
    cl_gui_frontend_services=>file_open_dialog(
      EXPORTING window_title = title
                file_filter  = filter
      CHANGING  file_table   = files
                rc           = count
      EXCEPTIONS OTHERS      = 1 ).
    IF sy-subrc <> 0 OR count < 0.
      RAISE EXCEPTION NEW lcx_petooh( 'Cannot open the file dialog' ).
    ENDIF.
    IF count > 0 AND files IS NOT INITIAL.
      path = files[ 1 ]-filename.
    ENDIF.
  ENDMETHOD.

  METHOD choose_output.
    DATA filename TYPE string.
    DATA folder TYPE string.
    DATA action TYPE i.
    cl_gui_frontend_services=>file_save_dialog(
      EXPORTING window_title      = 'Save the crow as bytes or cancel for a preview only'
                default_file_name = 'crow.bin'
      CHANGING  filename          = filename
                path              = folder
                fullpath          = path
                user_action       = action
      EXCEPTIONS OTHERS           = 1 ).
    IF sy-subrc <> 0.
      RAISE EXCEPTION NEW lcx_petooh( 'Cannot open the save dialog' ).
    ENDIF.
    IF action <> cl_gui_frontend_services=>action_ok.
      CLEAR path.
    ENDIF.
  ENDMETHOD.

  METHOD upload.
    DATA blocks TYPE lif_files=>blocks.
    DATA length TYPE i.
    cl_gui_frontend_services=>gui_upload(
      EXPORTING filename   = path
                filetype   = 'BIN'
      IMPORTING filelength = length
      CHANGING  data_tab   = blocks
      EXCEPTIONS OTHERS    = 1 ).
    IF sy-subrc <> 0.
      RAISE EXCEPTION NEW lcx_petooh( 'Cannot read the selected file' ).
    ENDIF.
    bytes = lcl_report=>unpack( blocks = blocks length = length ).
  ENDMETHOD.

  METHOD lif_files~read_input.
    TRY.
        data = upload( input_path ).
      CATCH lcx_petooh.
        RAISE EXCEPTION NEW lcx_petooh( 'Cannot read the input file' ).
    ENDTRY.
  ENDMETHOD.

  METHOD lif_files~write_output.
    DATA(rows) = data.
    DATA(wanted) = lines( rows ).
    DATA(written) = 0.
    cl_gui_frontend_services=>gui_download(
      EXPORTING filename             = output_path
                filetype             = 'BIN'
                bin_filesize         = wanted
                append               = append
                write_lf             = abap_false
                show_transfer_status = abap_false
      IMPORTING filelength           = written
      CHANGING  data_tab             = rows
      EXCEPTIONS OTHERS              = 1 ).
    IF sy-subrc <> 0 OR written <> wanted.
      RAISE EXCEPTION NEW lcx_petooh( 'Cannot write the output file' ).
    ENDIF.
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  TRY.
      DATA(source_path) = lcl_gui_files=>choose_file(
        title  = 'Choose a PETOOH program'
        filter = 'PETOOH source (*.koko)|*.koko|All files (*.*)|*.*|' ).
      IF source_path IS INITIAL.
        RETURN.
      ENDIF.
      DATA(source) = lcl_gui_files=>upload( source_path ).
      DATA(files) = NEW lcl_gui_files( ).
      files->input_path = lcl_gui_files=>choose_file( title = 'Choose input bytes or cancel for an empty feed' ).
      files->output_path = lcl_gui_files=>choose_output( ).
      lcl_report=>check_output( source_path = source_path
                                input_path  = files->input_path
                                output_path = files->output_path ).
      DATA(result) = lcl_petooh=>execute(
        source = source
        reader = COND #( WHEN files->input_path IS NOT INITIAL THEN files )
        writer = COND #( WHEN files->output_path IS NOT INITIAL THEN files ) ).
      SET BLANK LINES ON.
      DATA(preview) = lcl_report=>preview( result-output ).
      LOOP AT preview INTO DATA(row).
        NEW-LINE.
        DO strlen( row ) TIMES.
          DATA(offset) = sy-index - 1.
          WRITE row+offset(1) NO-GAP.
        ENDDO.
      ENDLOOP.
      IF result-status <> 'ok'.
        WRITE / result-detail COLOR COL_NEGATIVE.
      ENDIF.
    CATCH lcx_petooh INTO DATA(error).
      MESSAGE error->detail TYPE 'S' DISPLAY LIKE 'E'.
  ENDTRY.
