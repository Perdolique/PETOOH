{-# LANGUAGE OverloadedStrings #-}

module TestMain (main) where

import Control.Exception (IOException, try)
import Control.Monad (forM, forM_, unless, when)
import Data.ByteString (ByteString)
import Data.ByteString qualified as BS
import Data.Char (isAlphaNum, isAscii, isHexDigit, isLower)
import Data.Either (isLeft)
import Data.List (isInfixOf, isPrefixOf, isSuffixOf, nub)
import Main (PetoohError, runProgram, start, step)
import System.Environment (lookupEnv)
import System.Exit (ExitCode (..), die)
import System.IO
    ( BufferMode (BlockBuffering), IOMode (ReadMode), hClose, hGetContents'
    , hSetBuffering, hTell, hWaitForInput, readFile', stdout, withBinaryFile
    )
import System.Process
    ( CreateProcess (..), StdStream (CreatePipe), createPipe, proc, waitForProcess
    , readCreateProcessWithExitCode, withCreateProcess
    )
import System.Timeout (timeout)
import Text.Printf (printf)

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

checkScript :: IO ()
checkScript = do
    let script = (proc "runhaskell" ["Haskell/petooh.hs", "test.koko"]) { cwd = Just ".." }
    result <- timeout 10000000 (readCreateProcessWithExitCode script "")
    unless (result == Just (ExitSuccess, "PETOOH", "")) $
        die ("The rooster could not run from the repository root: " ++ show result)

copies :: Int -> ByteString -> ByteString
copies n = BS.concat . replicate n

readCases :: FilePath -> IO [(String, FilePath, String)]
readCases file = do
    rows <- lines <$> readFile' file
    when (null rows) $ die ("Empty table: " ++ file)
    entries <- traverse parseRow rows
    let names = [name | (name, _, _) <- entries]
    unless (names == nub names) $ die ("Duplicate case in " ++ file)
    pure entries
  where
    parseRow row = case words row of
        fields | unwords fields /= row -> invalid
        [name, input, status, output] -> entry name input status output
        _ -> invalid
      where
        invalid = die ("Invalid row in " ++ file ++ ": " ++ row)
    validName name = not (null name) && all validChar name
        && not ("/" `isPrefixOf` name || "/" `isSuffixOf` name || "//" `isInfixOf` name)
    validChar c = (isAscii c && isAlphaNum c) || c `elem` ("_-/" :: String)
    validInput "-" = True
    validInput path = ".in" `isSuffixOf` path && validName (take (length path - 3) path)
    entry name input status output = do
        let hex digit = isHexDigit digit && not (isLower digit)
        unless (validName name && validInput input) $ die ("Invalid path in " ++ file ++ ": " ++ name)
        unless (status `elem` ["ok", "syntax", "runtime"]
                && (output == "-" || (even (length output) && all hex output))) $
            die ("Invalid result for " ++ name)
        pure (name, input, status ++ " " ++ output)

observe :: String -> FilePath -> IO String
observe name input = do
    bytes <- if input == "-" then pure BS.empty else BS.readFile ("../tests/" ++ input)
    result <- timeout 10000000 (run ["../tests/" ++ name ++ ".koko"] bytes)
    case result of
        Just (code, out, err) -> do
            status <- case (code, err) of
                (ExitSuccess, "") -> pure "ok"
                (ExitFailure 1, msg)
                    | "Invalid program at line " `isPrefixOf` msg -> pure "syntax"
                    | msg == "Data pointer outside the tape.\n" -> pure "runtime"
                _ -> die (name ++ ": CLI failed " ++ show (code, err))
            let output = if BS.null out then "-" else concatMap (printf "%02X") (BS.unpack out)
            pure (status ++ " " ++ output)
        Nothing -> die (name ++ ": CLI timed out")

conformance :: IO ()
conformance = do
    cases <- readCases "../tests/cases.txt"
    results <- forM cases $ \(name, input, expected) -> do
        actual <- observe name input
        putStrLn (name ++ ": expected " ++ expected ++ ", got " ++ actual)
        pure (expected == actual)
    let passed = length (filter id results)
    report <- lookupEnv "PETOOH_REPORT"
    forM_ report $ \file ->
        writeFile file (show passed ++ " " ++ show (length cases) ++ "\n")
    unless (and results) $ die "Unexpected PETOOH results."

checkEmptyLoop :: IO ()
checkEmptyLoop = do
    let walk 0 _ = pure ()
        walk n machine = do
            next <- step Nothing stdout machine
            maybe (die "The chick left a non-zero empty loop.") (walk (n - 1)) next
    start "Ko Kudkud" >>= walk (6 :: Int)

checkIO :: IO ()
checkIO = withBinaryFile "test/echo.koko" ReadMode $ \input -> do
    (reader, writer) <- createPipe
    syntax <- try @PetoohError (runProgram "kukarek Kukarek Kud" (Just input) writer)
    hClose writer
    bytes <- BS.hGetContents reader
    position <- hTell input
    unless (isLeft syntax && position == 0 && BS.null bytes) $
        die "The chick tried to read or write before checking the whole program."

    failedWrite <- try @IOException (runProgram "Kukarek kukarek" (Just input) input)
    afterWrite <- hTell input
    unless (isLeft failedWrite && afterWrite == 0) $
        die "The chick must stop at a failed write."

    hClose input
    (prefix, output) <- createPipe
    hSetBuffering output (BlockBuffering Nothing)
    failedRead <- try @IOException (runProgram "Kukarek kukarek Kukarek" (Just input) output)
    visible <- hWaitForInput prefix 1000
    hClose output
    written <- BS.hGetContents prefix
    unless (isLeft failedRead && visible && written == "\0") $
        die "A failed read must leave the first byte in the nest."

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
    checkScript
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
    check "empty input" echo "" (ok "\0")
    program "stdin already used" "Ko kukarek Kukarek Ko kukarek Kukarek" "\0\0"
    invalid "left boundary" "kudah" boundsError
    invalid "right boundary" (right <> "Kudah") boundsError
    invalid "incomplete command" "Kukarek\nKu" "Invalid program at line 2, column 1."
    invalid "split command" "K-o" "Invalid program at line 1, column 1."
    invalid "unmatched start" "Kukarek Kud" "Invalid program at line 1, column 12."
    invalid "unexpected end" "Kukarek kud" "Invalid program at line 1, column 9."
    check "missing file" ["test/missing.koko"] "" (failure "Cannot read the program file.")
    check "extra arguments" ["a", "b"] "" (failure "Usage: petooh [file.koko]")
    checkEmptyLoop
    checkIO
    conformance
