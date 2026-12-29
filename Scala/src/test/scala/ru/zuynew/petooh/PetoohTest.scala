package ru.zuynew.petooh

import java.io.ByteArrayOutputStream
import java.nio.charset.StandardCharsets.UTF_8
import java.nio.file.{Files, Path}
import java.time.Duration

class PetoohTest extends munit.FunSuite:
  private val example = "../test.koko"
  private val usage = "Usage: java -jar target/petooh.jar <file.koko>"

  private def checkJar(args: String*)(status: Int, output: String, error: String): Unit =
    val java = Path.of(sys.props("java.home"), "bin", "java").toString
    val command = Seq(java, "-jar", "target/petooh.jar") ++ args
    val process = new ProcessBuilder(command*).start()
    if !process.waitFor(Duration.ofSeconds(10)) then
      process.destroyForcibly()
      fail("The JAR did not exit within 10 seconds")
    assertEquals(process.exitValue(), status)
    assertEquals(String(process.getInputStream.readAllBytes(), UTF_8), output)
    assertEquals(String(process.getErrorStream.readAllBytes(), UTF_8), error)

  private def checkCliError(args: String*)(error: String): Unit =
    val stdout = ByteArrayOutputStream()
    val stderr = ByteArrayOutputStream()
    val status = Console.withOut(stdout) {
      Console.withErr(stderr) {
        Petooh.run(args.toArray)
      }
    }
    assertEquals(status, 1)
    assertEquals(stdout.size(), 0)
    assertEquals(stderr.toString(UTF_8), error + System.lineSeparator())

  private def checkBytes(script: String, expected: Int*): Unit =
    val out = ByteArrayOutputStream()
    Console.withOut(out) {
      PetoohInterpreter.execute(script)
    }
    assertEquals(out.toByteArray.map(_ & 0xff).toList, expected.toList)

  private def checkError(script: String, error: String): Unit =
    val path = Files.createTempFile("petooh test", ".koko")
    try
      Files.writeString(path, script)
      checkCliError(path.toString)(error)
    finally Files.delete(path)

  test("the repository example prints PETOOH without a newline") {
    checkJar(example)(0, "PETOOH", "")
  }

  test("empty program") {
    checkBytes("")
  }

  test("whitespace and hyphens separate commands") {
    checkBytes("Ko-Kudah\nKukarek\tkudah Kukarek", 0, 1)
  }

  test("new cells are zero and moving back preserves the first cell") {
    checkBytes("Ko" + "Kudah" * 1000 + "Kukarek" + "kudah" * 1000 + "Kukarek", 0, 1)
  }

  test("all byte values and wraparound") {
    checkBytes("KukarekKo" * 257, ((0 to 255) :+ 0)*)
  }

  test("decrement wraps before output") {
    checkBytes("kO Kukarek Ko Kukarek", 255, 0)
  }

  test("increment wraps before a loop") {
    checkBytes("Ko" * 256 + "Kud Kukarek kO kud Kukarek", 0)
  }

  test("a loop can end at the last instruction") {
    checkBytes("Ko Kud Kudah " + "Ko" * 65 + " Kukarek kudah kO kud", 65)
  }

  test("inner loop runs on each outer iteration") {
    checkBytes(
      "KoKo Kud Kudah KoKo Kud Kudah " + "Ko" * 16 +
        " kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek",
      65
    )
  }

  test("zero skips empty and nested loops") {
    checkBytes("Kudkud Kud Ko Kud Ko kud Kukarek kud Ko Kukarek", 1)
  }

  test("deep loops do not use the call stack") {
    checkBytes("Ko" + "Kud" * 4096 + "kO" + "kud" * 4096 + "Kukarek", 0)
  }

  test("reject an unmatched loop before output") {
    checkError("Kukarek KudKo", "Unmatched Kud at instruction 2")
  }

  test("reject an unexpected loop end") {
    checkError("kud", "Unexpected kud at instruction 1")
  }

  test("reject incomplete commands") {
    checkError("KoKuka", "Invalid command at instruction 2")
  }

  test("reject a separator inside a command") {
    checkError("K-o", "Invalid command at instruction 1")
  }

  test("reject moves before the first cell") {
    checkError("kudah", "Cannot move left of the first cell")
  }

  test("missing argument") {
    checkJar()(1, "", usage + System.lineSeparator())
  }

  test("extra argument") {
    checkCliError(example, "extra")(usage)
  }

  test("missing file") {
    val missing = Path.of("missing.koko")
    checkCliError(missing.toString)(s"Cannot read file: $missing")
  }

  test("directory instead of a file") {
    checkCliError(".")("Cannot read file: .")
  }
