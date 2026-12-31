# PETOOH in ABAP 🐓

Create an executable program named `ZPETOOH` on SAP S/4HANA 2025 FPS02 with Standard ABAP. Paste in [petooh.abap](petooh.abap), activate it and run it in SAP GUI.

## Feed the chick

1. Choose a UTF-8 `.koko` program. Try [the rooster's signature](../test.koko) for a preview of `PETOOH`.
2. Choose a separate binary input file or cancel this dialog for an empty feed. The first `kukarek` loads the file. Each call takes one byte. When the feed runs out, the chick gets zero.
3. Choose a separate output file or cancel the save dialog for a preview only. Avoid links to the program or feed. To save the result later, run the report again.

The rooster checks the whole program before it touches the feed or changes the output file. A line break between `K` and `o` is a syntax error. Each run starts at cell 0 with [65,536 empty nests](../SPEC.md#execution-model).

The preview shows readable UTF-8 text or hex for binary data. Each `Kukarek` sends one byte to the chosen file in its own SAP GUI transfer. Large files can take a while. The rooster adds no line feed and stops at the first failed transfer. The report shows errors separately and keeps the bytes already written.

Try `kukarek Kukarek kudah` with a feed of one byte, `FF`. The chick drops off the left edge after its first crow. The preview shows `Hex: FF` and the error. The file holds just `FF`.

## Tests

Run ABAP Unit on `ZPETOOH` in SAP. To test the interpreter without SAP, use Git and the [flock's Node.js version](../JavaScript/.node-version). Run these commands from `ABAP`.

```sh
npm ci
npm test
```

The test command downloads open-abap-core and translates the interpreter and ABAP Unit tests into JavaScript. The [shared programs](../tests/README.md) run through the translated class with the original source and input bytes. The tests check the status and every output byte. ABAP Unit also checks the preview, file data and failed transfers with a stand-in for the file service.

**SAP GUI was not run.** The automated checks exclude the SAP GUI class and report entry point. The report in SAP, its file dialogs and actual file transfers still need a check in SAP GUI.
