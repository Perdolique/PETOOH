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

CLASS lcl_petooh DEFINITION FINAL.
  PUBLIC SECTION.
    CLASS-METHODS execute
      IMPORTING source        TYPE string
      RETURNING VALUE(output) TYPE string
      RAISING   lcx_petooh.
  PRIVATE SECTION.
    CONSTANTS max_cells TYPE i VALUE 65535.
    TYPES:
      BEGIN OF instruction,
        command TYPE string,
        jump    TYPE i,
      END OF instruction,
      program TYPE STANDARD TABLE OF instruction WITH EMPTY KEY.

    CLASS-METHODS parse
      IMPORTING source      TYPE string
      RETURNING VALUE(code) TYPE program
      RAISING   lcx_petooh.
ENDCLASS.

CLASS lcl_petooh IMPLEMENTATION.
  METHOD parse.
    DATA openings TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    DATA(text) = source.
    REPLACE ALL OCCURRENCES OF PCRE '[^adehkKoOru]+' IN text WITH ``.
    FIND ALL OCCURRENCES OF PCRE 'Kudah|kudah|Kukarek|Ko|kO|Kud|kud|.' IN text RESULTS DATA(tokens).
    IF sy-subrc <> 0.
      RETURN.
    ENDIF.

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

  METHOD execute.
    DATA(code) = parse( source ).
    DATA cells TYPE STANDARD TABLE OF i WITH EMPTY KEY.
    APPEND 0 TO cells.
    DATA(pointer) = 1.
    DATA(pc) = 1.

    WHILE pc <= lines( code ).
      ASSIGN code[ pc ] TO FIELD-SYMBOL(<op>).
      ASSIGN cells[ pointer ] TO FIELD-SYMBOL(<cell>).
      CASE <op>-command.
        WHEN 'Ko'.
          <cell> = ( <cell> + 1 ) MOD 256.
        WHEN 'kO'.
          <cell> = ( <cell> - 1 ) MOD 256.
        WHEN 'Kudah'.
          IF pointer = max_cells.
            RAISE EXCEPTION NEW lcx_petooh( 'Cannot move right of the last cell' ).
          ENDIF.
          pointer += 1.
          IF pointer > lines( cells ).
            APPEND 0 TO cells.
          ENDIF.
        WHEN 'kudah'.
          IF pointer = 1.
            RAISE EXCEPTION NEW lcx_petooh( 'Cannot move left of the first cell' ).
          ENDIF.
          pointer -= 1.
        WHEN 'Kukarek'.
          DATA(character) = cl_abap_conv_in_ce=>uccpi( <cell> ).
          CONCATENATE output character(1) INTO output RESPECTING BLANKS.
        WHEN 'Kud'.
          IF <cell> = 0.
            pc = <op>-jump.
          ENDIF.
        WHEN 'kud'.
          IF <cell> <> 0.
            pc = <op>-jump.
          ENDIF.
      ENDCASE.
      pc += 1.
    ENDWHILE.
  ENDMETHOD.
ENDCLASS.

CLASS ltcl_petooh DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS example FOR TESTING RAISING lcx_petooh.
    METHODS empty_program FOR TESTING RAISING lcx_petooh.
    METHODS separators FOR TESTING RAISING lcx_petooh.
    METHODS moving_between_cells FOR TESTING RAISING lcx_petooh.
    METHODS wraparound FOR TESTING RAISING lcx_petooh.
    METHODS wrap_before_loop FOR TESTING RAISING lcx_petooh.
    METHODS preserve_spaces FOR TESTING RAISING lcx_petooh.
    METHODS final_loop FOR TESTING RAISING lcx_petooh.
    METHODS nested_loops FOR TESTING RAISING lcx_petooh.
    METHODS skip_nested_loops FOR TESTING RAISING lcx_petooh.
    METHODS deep_loops FOR TESTING RAISING lcx_petooh.
    METHODS long_program FOR TESTING RAISING lcx_petooh.
    METHODS missing_loop_end FOR TESTING.
    METHODS unexpected_loop_end FOR TESTING.
    METHODS incomplete_command FOR TESTING.
    METHODS left_boundary FOR TESTING.
    METHODS last_cell FOR TESTING RAISING lcx_petooh.
    METHODS right_boundary FOR TESTING.
    METHODS assert_error IMPORTING source TYPE string expected TYPE string.
ENDCLASS.

CLASS ltcl_petooh IMPLEMENTATION.
  METHOD example.
    DATA(source) = `KoKoKoKoKoKoKoKoKoKo Kud-Kudah KoKoKoKoKoKoKoKo kudah kO kud-Kudah Kukarek`
                && `kudah KoKoKo Kud-Kudah kOkOkOkO kudah kO kud-Kudah Ko Kukarek`
                && `kudah KoKoKoKo Kud-Kudah KoKoKoKo kudah kO kud-Kudah kO Kukarek`
                && `kOkOkOkOkO Kukarek Kukarek kOkOkOkOkOkOkO Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `PETOOH` ).
  ENDMETHOD.

  METHOD empty_program.
    cl_abap_unit_assert=>assert_initial( lcl_petooh=>execute( `` ) ).
  ENDMETHOD.

  METHOD separators.
    DATA(source) = repeat( val = `K-o ` occ = 65 ) && cl_abap_char_utilities=>newline && `Kuk-arek`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `A` ).
  ENDMETHOD.

  METHOD moving_between_cells.
    DATA(source) = repeat( val = `Ko` occ = 65 ) && `Kudah`
                && repeat( val = `Ko` occ = 66 ) && `Kukarek kudah Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `BA` ).
  ENDMETHOD.

  METHOD wraparound.
    DATA(output) = lcl_petooh=>execute( `kO Kukarek Ko Kukarek` ).
    cl_abap_unit_assert=>assert_equals( act = output exp = |ÿ{ cl_abap_char_utilities=>minchar }| ).
  ENDMETHOD.

  METHOD wrap_before_loop.
    DATA(source) = repeat( val = `Ko` occ = 256 ) && `Kud Kukarek kO kud`.
    cl_abap_unit_assert=>assert_initial( lcl_petooh=>execute( source ) ).
  ENDMETHOD.

  METHOD preserve_spaces.
    DATA(source) = repeat( val = `Ko` occ = 32 ) && `Kukarek Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = strlen( lcl_petooh=>execute( source ) ) exp = 2 ).
  ENDMETHOD.

  METHOD final_loop.
    DATA(source) = `Ko Kud Kudah` && repeat( val = `Ko` occ = 65 ) && `Kukarek kudah kO kud`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `A` ).
  ENDMETHOD.

  METHOD nested_loops.
    DATA(source) = `KoKo Kud Kudah KoKo Kud Kudah` && repeat( val = `Ko` occ = 16 )
                && `kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `A` ).
  ENDMETHOD.

  METHOD skip_nested_loops.
    DATA(source) = repeat( val = `Ko` occ = 65 ) && `Kudah`
                && `Kudkud Kud Ko Kud Kukarek kud kudah Kukarek Kudah kud`.
    cl_abap_unit_assert=>assert_initial( lcl_petooh=>execute( source ) ).
  ENDMETHOD.

  METHOD deep_loops.
    DATA(source) = `Ko` && repeat( val = `Kud` occ = 4096 ) && `kO`
                && repeat( val = `kud` occ = 4096 ) && repeat( val = `Ko` occ = 65 ) && `Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `A` ).
  ENDMETHOD.

  METHOD long_program.
    DATA(source) = repeat( val = `Ko` occ = 65601 ) && `Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `A` ).
  ENDMETHOD.

  METHOD assert_error.
    TRY.
        lcl_petooh=>execute( source ).
        cl_abap_unit_assert=>fail( msg = expected ).
      CATCH lcx_petooh INTO DATA(error).
        cl_abap_unit_assert=>assert_equals( act = error->detail exp = expected ).
    ENDTRY.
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
    assert_error( source = `kudah` expected = `Cannot move left of the first cell` ).
  ENDMETHOD.

  METHOD last_cell.
    DATA(source) = repeat( val = `Kudah` occ = 65534 ) && repeat( val = `Ko` occ = 65 ) && `Kukarek`.
    cl_abap_unit_assert=>assert_equals( act = lcl_petooh=>execute( source ) exp = `A` ).
  ENDMETHOD.

  METHOD right_boundary.
    assert_error( source = repeat( val = `Kudah` occ = 65535 )
                  expected = `Cannot move right of the last cell` ).
  ENDMETHOD.
ENDCLASS.

START-OF-SELECTION.
  DATA files TYPE filetable.
  DATA count TYPE i.
  cl_gui_frontend_services=>file_open_dialog(
    EXPORTING window_title = 'Select PETOOH source file'
              file_filter  = 'PETOOH source (*.koko)|*.koko|All files (*.*)|*.*|'
    CHANGING  file_table   = files
              rc           = count
    EXCEPTIONS OTHERS      = 1 ).
  IF sy-subrc <> 0 OR count < 0.
    MESSAGE 'Cannot open the file dialog' TYPE 'S' DISPLAY LIKE 'E'.
    RETURN.
  ENDIF.
  IF count = 0 OR files IS INITIAL.
    RETURN.
  ENDIF.

  DATA source_lines TYPE STANDARD TABLE OF string WITH EMPTY KEY.
  cl_gui_frontend_services=>gui_upload(
    EXPORTING filename = CONV string( files[ 1 ]-filename )
              codepage = '4110'
    CHANGING  data_tab = source_lines
    EXCEPTIONS OTHERS  = 1 ).
  IF sy-subrc <> 0.
    MESSAGE 'Cannot read the selected file' TYPE 'S' DISPLAY LIKE 'E'.
    RETURN.
  ENDIF.

  TRY.
      DATA(result) = lcl_petooh=>execute( concat_lines_of( table = source_lines ) ).
      DO strlen( result ) TIMES.
        DATA(offset) = sy-index - 1.
        WRITE result+offset(1) NO-GAP.
      ENDDO.
    CATCH lcx_petooh INTO DATA(error).
      MESSAGE error->detail TYPE 'S' DISPLAY LIKE 'E'.
  ENDTRY.
