package ru.zuynew.petooh

import java.io.IOException
import java.nio.file.{Files, InvalidPathException, Path}
import scala.collection.mutable

final class PetoohSyntaxErrorException(message: String) extends IllegalArgumentException(message)

object PetoohInterpreter:
  private enum Command(val text: String):
    case Right extends Command("Kudah")
    case Left extends Command("kudah")
    case Increment extends Command("Ko")
    case Decrement extends Command("kO")
    case Output extends Command("Kukarek")
    case Open extends Command("Kud")
    case Close extends Command("kud")

  private val longestFirst = Command.values.sortBy(command => -command.text.length)

  private def parse(script: String): (Array[Command], Map[Int, Int]) =
    val commands = mutable.ArrayBuffer.empty[Command]
    val openings = mutable.Stack.empty[Int]
    val jumps = mutable.Map.empty[Int, Int]
    var offset = 0

    while offset < script.length do
      if script(offset).isWhitespace || script(offset) == '-' then offset += 1
      else
        val index = commands.size
        val command = longestFirst.find(c => script.startsWith(c.text, offset)).getOrElse {
          throw PetoohSyntaxErrorException(s"Invalid command at instruction ${index + 1}")
        }
        if command == Command.Open then openings.push(index)
        else if command == Command.Close then
          if openings.isEmpty then
            throw PetoohSyntaxErrorException(s"Unexpected kud at instruction ${index + 1}")
          val start = openings.pop()
          jumps(start) = index
          jumps(index) = start

        commands += command
        offset += command.text.length

    if openings.nonEmpty then
      throw PetoohSyntaxErrorException(s"Unmatched Kud at instruction ${openings.top + 1}")
    (commands.toArray, jumps.toMap)

  def execute(script: String): Unit =
    val (commands, jumps) = parse(script)
    val cells = mutable.ArrayBuffer(0)
    var pointer = 0
    var pc = 0
    while pc < commands.length do
      commands(pc) match
        case Command.Right =>
          pointer += 1
          if pointer == cells.size then cells += 0
        case Command.Left =>
          if pointer == 0 then throw IndexOutOfBoundsException("Cannot move left of the first cell")
          pointer -= 1
        case Command.Increment => cells(pointer) = (cells(pointer) + 1) & 0xff
        case Command.Decrement => cells(pointer) = (cells(pointer) - 1) & 0xff
        case Command.Output    => Console.out.write(cells(pointer))
        case Command.Open      => if cells(pointer) == 0 then pc = jumps(pc)
        case Command.Close     => if cells(pointer) != 0 then pc = jumps(pc)
      pc += 1

object Petooh:
  def main(args: Array[String]): Unit =
    val status = run(args)
    Console.out.flush()
    if status != 0 then sys.exit(status)

  private[petooh] def run(args: Array[String]): Int =
    if args.length != 1 || args.head.isEmpty then
      Console.err.println("Usage: java -jar target/petooh.jar <file.koko>")
      return 1

    try
      PetoohInterpreter.execute(Files.readString(Path.of(args.head)))
      0
    catch
      case _: IOException | _: InvalidPathException =>
        Console.err.println(s"Cannot read file: ${args.head}")
        1
      case error: (PetoohSyntaxErrorException | IndexOutOfBoundsException) =>
        Console.err.println(error.getMessage)
        1
