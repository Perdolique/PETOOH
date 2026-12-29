{-# LANGUAGE OverloadedStrings #-}

module Main (main) where

import Control.Monad (unless)
import Data.ByteString (ByteString)
import Data.ByteString qualified as BS
import System.Exit (ExitCode (..), die)
import System.IO (hClose, hGetContents')
import System.Process
    ( CreateProcess (..), StdStream (CreatePipe), proc, waitForProcess
    , withCreateProcess
    )
import System.Timeout (timeout)

type Result = (ExitCode, ByteString, String)

run :: [String] -> ByteString -> IO Result
run args input = withCreateProcess process $ \stdinPipe stdoutPipe stderrPipe child ->
    case (stdinPipe, stdoutPipe, stderrPipe) of
        (Just source, Just output, Just errors) -> do
            BS.hPut source input
            hClose source
            out <- BS.hGetContents output
            err <- hGetContents' errors
            status <- waitForProcess child
            pure (status, out, err)
        _ -> die "Could not open the process pipes."
  where
    process = (proc "petooh" args)
        { std_in = CreatePipe, std_out = CreatePipe, std_err = CreatePipe }

check :: String -> [String] -> ByteString -> Result -> IO ()
check name args input expected = do
    result <- timeout 10000000 (run args input)
    unless (result == Just expected) $
        die (name ++ ": expected " ++ show expected ++ ", got " ++ show result)
    putStrLn ("PASS " ++ name)

copies :: Int -> ByteString -> ByteString
copies n = BS.concat . replicate n

main :: IO ()
main = do
    let ok output = (ExitSuccess, output, "")
        failure message = (ExitFailure 1, "", message ++ "\n")
        program name source output = check name [] source (ok output)
        invalid name source message = check name [] source (failure message)
        right = copies 65535 "Kudah"
        boundsError = "Data pointer outside the tape."
        echo = ["test/echo.koko"]

    sample <- BS.readFile "../test.koko"
    program "repository example on stdin" sample "PETOOH"
    check "repository example from file" ["../test.koko"] "" (ok "PETOOH")
    program "empty program" "" ""
    program "separators" " -Ko\tKudah\r\nKukarek-kudah Kukarek" "\0\1"
    program "byte underflow" "kO Kukarek Ko Kukarek" "\255\0"
    program "all byte values" (copies 256 "KukarekKo") (BS.pack [0..255])
    program "byte overflow before a loop" (copies 256 "Ko" <> "Kud Kukarek kO kud Kukarek") "\0"
    program "last cell" (right <> "Ko Kukarek") "\1"
    program "loop at end" ("Ko Kud Kudah " <> copies 65 "Ko" <> " Kukarek kudah kO kud") "A"
    program "nested loops" ("KoKo Kud Kudah KoKo Kud Kudah " <> copies 16 "Ko"
        <> " kudah kO kud kudah kO kud Kudah Kudah Ko Kukarek") "A"
    program "skip loops" "Kudkud Kud Ko Kud kudah kud Kukarek kud Ko Kukarek" "\1"
    program "loop changes pointer" "Ko Kud Kudah kud Kukarek" "\0"
    program "deep loops" ("Ko" <> copies 4096 "Kud" <> "kO" <> copies 4096 "kud" <> "Kukarek") "\0"
    check "binary input" echo "\255" (ok "\255")
    check "missing input" echo "" (failure "Expected an input byte.")
    invalid "stdin already used" "kukarek" "Pass a program file to use kukarek."
    invalid "left boundary" "kudah" boundsError
    invalid "right boundary" (right <> "Kudah") boundsError
    invalid "incomplete command" "Kukarek\nKu" "Invalid program at line 2, column 1."
    invalid "split command" "K-o" "Invalid program at line 1, column 1."
    invalid "unmatched start" "Kukarek Kud" "Invalid program at line 1, column 12."
    invalid "unexpected end" "Kukarek kud" "Invalid program at line 1, column 9."
    check "missing file" ["test/missing.koko"] "" (failure "Cannot read the program file.")
    check "extra arguments" ["a", "b"] "" (failure "Usage: petooh [file.koko]")
