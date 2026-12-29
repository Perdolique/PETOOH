# PETOOH in ABAP

Target SAP S/4HANA 2025 FPS02 with Standard ABAP and SAP GUI.

Create an executable program named `ZPETOOH` in your SAP system.

Replace its source with [petooh.abap](petooh.abap) and activate it.

Run the report in SAP GUI and select a UTF-8 `.koko` file.

The [repository example](../test.koko) prints `PETOOH`.

The pointer starts at the first of 65,535 cells. Each cell holds one byte.

## Tests

Run ABAP Unit on `ZPETOOH`. The local test class calls the interpreter directly.

It does not open the file dialog.
