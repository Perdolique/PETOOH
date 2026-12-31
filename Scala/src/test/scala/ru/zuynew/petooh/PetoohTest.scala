package ru.zuynew.petooh

import java.io.ByteArrayOutputStream
import java.nio.charset.MalformedInputException
import java.nio.charset.StandardCharsets.UTF_8
import java.nio.file.{Files, Path}
import java.time.Duration
import java.util.HexFormat
import scala.collection.mutable
import scala.concurrent.duration.DurationInt
import scala.jdk.CollectionConverters.*

class PetoohTest extends munit.FunSuite:
  // The shared test starts a fresh JVM for each chick.
  override val munitTimeout = 2.minutes

  private val example = "../test.koko"
  private val usage = "Usage: java -jar target/petooh.jar <file.koko>"

  private def runJar(args: Seq[String], input: Option[Path]): (Int, Array[Byte], String) =
    val java = Path.of(sys.props("java.home"), "bin", "java").toString
    val command = Seq(java, "-jar", "target/petooh.jar") ++ args
    val builder = new ProcessBuilder(command*)
    input.foreach(file => builder.redirectInput(file.toFile))
    val out = Files.createTempFile("petooh", ".out")
    val err = Files.createTempFile("petooh", ".err")
    try
      val process = builder.redirectOutput(out.toFile).redirectError(err.toFile).start()
      process.getOutputStream.close()
      if !process.waitFor(Duration.ofSeconds(10)) then
        process.destroyForcibly().waitFor()
        fail("The JAR did not exit within 10 seconds")
      (process.exitValue(), Files.readAllBytes(out), Files.readString(err, UTF_8))
    finally
      Files.deleteIfExists(out)
      Files.deleteIfExists(err)

  private def checkJar(args: String*)(status: Int, output: String, error: String): Unit =
    val (exit, bytes, stderr) = runJar(args, None)
    assertEquals(exit, status)
    assertEquals(String(bytes, UTF_8), output)
    assertEquals(stderr, error)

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

  test("the JAR runs the shared programs") {
    val suite = Path.of("../tests")
    val deviations = Path.of("deviations.txt")
    val result = """((?:ok|syntax|runtime) (?:-|(?:[0-9A-F]{2})+))"""
    val deviation = ("""([\w-]+(?:/[\w-]+)*) """ + result).r
    val program = ("""([\w-]+(?:/[\w-]+)*) (-|[\w-]+(?:/[\w-]+)*\.in) """ + result).r
    val known = mutable.Map.empty[String, String]
    if Files.exists(deviations) then
      Files.readAllLines(deviations).asScala.foreach {
        case deviation(name, value) =>
          assert(known.put(name, value).isEmpty, s"Duplicate deviation: $name")
        case line => fail(s"Invalid deviation: $line")
      }

    val seen = mutable.Set.empty[String]
    val unexpected = mutable.ArrayBuffer.empty[String]
    var conforms = 0
    var differences = 0
    Files.readAllLines(suite.resolve("cases.txt")).asScala.foreach {
      case program(name, input, standard) =>
        assert(seen.add(name), s"Duplicate case: $name")
        val expected = known.remove(name) match
          case Some(value) =>
            assertNotEquals(value, standard, s"Remove stale deviation: $name")
            value
          case None => standard

        val source = suite.resolve(name + ".koko")
        val data = Option.when(input != "-")(suite.resolve(input))
        val (exit, bytes, error) = runJar(Seq(source.toString), data)
        val status = (exit, error.trim) match
          case (0, "")                                         => "ok"
          case (1, "Cannot move left of the first cell")       => "runtime"
          case (1, msg) if msg == s"Cannot read file: $source" =>
            intercept[MalformedInputException](Files.readString(source))
            "syntax"
          case (1, msg)
              if msg.matches(
                "(Invalid command|Unexpected kud|Unmatched Kud) at instruction [0-9]+"
              ) =>
            "syntax"
          case _ => fail(s"$name: JAR failed ($exit): $error")

        val output = if bytes.isEmpty then "-" else HexFormat.of().withUpperCase().formatHex(bytes)
        val actual = s"$status $output"
        val detail = s"$name: expected $expected, got $actual"
        println(detail)
        if actual != expected then unexpected += detail
        else if actual == standard then conforms += 1
        else differences += 1
      case line => fail(s"Invalid case: $line")
    }

    assert(seen.nonEmpty, "Empty PETOOH test suite")
    assert(known.isEmpty, s"Unknown deviations: ${known.keys.mkString(", ")}")
    sys.env.get("PETOOH_REPORT").foreach { path =>
      Files.writeString(Path.of(path), s"$conforms $differences 0 ${unexpected.size}\n")
    }
    assert(unexpected.isEmpty, unexpected.mkString("\n"))
  }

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
