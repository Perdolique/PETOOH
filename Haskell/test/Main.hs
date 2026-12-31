{-# LANGUAGE OverloadedStrings #-}

module Main (main) where

import Control.Monad (forM, forM_, unless, when)
import Data.ByteString (ByteString)
import Data.ByteString qualified as BS
import Data.Char (isAlphaNum, isAscii, isHexDigit, isLower)
import Data.List (isInfixOf, isPrefixOf, isSuffixOf, nub)
import Data.Maybe (fromMaybe, isJust)
import System.Environment (lookupEnv)
import System.Exit (ExitCode (..), die)
import System.IO (hClose, hGetContents', readFile')
import System.IO.Error (catchIOError, isDoesNotExistError)
import System.Process
    ( CreateProcess (..), StdStream (CreatePipe), proc, waitForProcess
    , withCreateProcess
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

copies :: Int -> ByteString -> ByteString
copies n = BS.concat . replicate n

data Outcome = Conforms | Known | Unexpected deriving (Eq)

data Table = Cases | Deviations

readTable :: Table -> FilePath -> IO [(String, FilePath, String)]
readTable table file = do
    rows <- lines <$> readFile' file
    when (null rows) $ die ("Empty table: " ++ file)
    entries <- traverse parseRow rows
    let names = [name | (name, _, _) <- entries]
    unless (names == nub names) $ die ("Duplicate case in " ++ file)
    pure entries
  where
    parseRow row = case (table, words row) of
        (_, fields) | unwords fields /= row -> invalid
        (Cases, [name, input, status, output]) -> entry name input status output
        (Deviations, [name, status, output]) -> entry name "-" status output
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
                    | msg `elem` ["Data pointer outside the tape.\n", "Expected an input byte.\n"] -> pure "runtime"
                _ -> die (name ++ ": CLI failed " ++ show (code, err))
            let output = if BS.null out then "-" else concatMap (printf "%02X") (BS.unpack out)
            pure (status ++ " " ++ output)
        Nothing -> die (name ++ ": CLI timed out")

conformance :: IO ()
conformance = do
    cases <- readTable Cases "../tests/cases.txt"
    rows <- readTable Deviations "deviations.txt" `catchIOError` \err ->
        if isDoesNotExistError err then pure [] else ioError err
    let names = [name | (name, _, _) <- cases]
        deviations = [(name, value) | (name, _, value) <- rows]
    forM_ deviations $ \(name, _) ->
        unless (name `elem` names) $ die ("Unknown deviation: " ++ name)
    results <- forM cases $ \(name, input, standard) -> do
        let known = lookup name deviations
            expected = fromMaybe standard known
        when (known == Just standard) $ die ("Remove stale deviation: " ++ name)
        actual <- observe name input
        putStrLn (name ++ ": expected " ++ expected ++ ", got " ++ actual)
        pure $ if expected /= actual then Unexpected
               else if isJust known then Known else Conforms
    let count key = show (length (filter (== key) results))
    report <- lookupEnv "PETOOH_REPORT"
    forM_ report $ \file ->
        writeFile file (unwords [count Conforms, count Known, "0", count Unexpected] ++ "\n")
    when (Unexpected `elem` results) $ die "Unexpected PETOOH results."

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
    conformance
