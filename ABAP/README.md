# PETOOH in ABAP

Target SAP S/4HANA 2025 FPS02 with Standard ABAP and SAP GUI.

Create an executable program named `ZPETOOH` in your SAP system.

Replace its source with [petooh.abap](petooh.abap) and activate it.

Run the report in SAP GUI and select a UTF-8 `.koko` file.

The [repository example](../test.koko) prints `PETOOH`.

The pointer starts at the first of 65,535 cells. Each cell holds one byte.

## Tests

Run ABAP Unit on `ZPETOOH` in SAP. The test class calls the interpreter directly.

To run the same tests without SAP, use Git and the [Node.js version shared with the JavaScript interpreter](../JavaScript/.node-version). Run these commands from the `ABAP` directory.

```sh
npm ci
npm test
```

The test command downloads open-abap-core and translates the classes into JavaScript. It excludes the SAP GUI code from `START-OF-SELECTION` onwards.

After ABAP Unit, the chick runs the [shared programs](../tests/README.md) through the translated class. The tests compare the returned characters and errors. The class takes text and has no separate input parameter. The log marks checks it cannot make, including invalid UTF-8 on file load and the bytes sent to SAP GUI, as `Not tested`.
