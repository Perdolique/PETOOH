name := "Petooh"
version := "0.1"
scalaVersion := "3.10.1"

scalacOptions ++= Seq("-deprecation", "-feature", "-Wunused:all", "-Werror", "-release:27")

libraryDependencies += "org.scalameta" %% "munit" % "1.3.7" % Test

assembly / mainClass := Some("ru.zuynew.petooh.Petooh")
assembly / assemblyOutputPath := baseDirectory.value / "target" / "petooh.jar"

Test / testLoader := (Test / testLoader).dependsOn(assembly).value
