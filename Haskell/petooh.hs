#!/usr/bin/env runhaskell

module Main (main, PetoohError, start, step, runProgram) where

import Control.Exception (Exception, catch, throwIO)
import Data.Array.IO (IOUArray, modifyArray, newArray, readArray, writeArray)
import Data.ByteString qualified as BS
import Data.Ix (inRange)
import Data.Word (Word8)
import System.Environment (getArgs)
import System.Exit (die)
import System.IO (Handle, hFlush, hSetBinaryMode, stdin, stdout)
import System.IO.Error (catchIOError)
import Text.Parsec
    ( between, choice, eof, errorPos, many, oneOf, optional, parse, skipMany
    , sourceColumn, sourceLine, string'
    )
import Text.Parsec.ByteString (Parser)

newtype PetoohError = PetoohError String deriving Show

instance Exception PetoohError

data Command
    = Increment | Decrement
    | MoveRight | MoveLeft
    | Input | Output
    | Loop [Command]

program :: Parser [Command]
program = optional (string' "\xEF\xBB\xBF") *> separators *> many command <* eof
  where
    separators = skipMany (oneOf " \t\r\n-")
    token s = string' s <* separators
    command = choice
        [ Increment <$ token "Ko"
        , Decrement <$ token "kO"
        , MoveRight <$ token "Kudah"
        , MoveLeft <$ token "kudah"
        , Output <$ token "Kukarek"
        , Input <$ token "kukarek"
        , Loop <$> between (token "Kud") (token "kud") (many command)
        ]

data Machine = Machine (IOUArray Int Word8) !Int [Command]

bounds :: (Int, Int)
bounds = (0, 65535)

start :: BS.ByteString -> IO Machine
start source = case parse program "" source of
    Left err -> do
        let pos = errorPos err
        throwIO (PetoohError ("Invalid program at line " ++ show (sourceLine pos)
            ++ ", column " ++ show (sourceColumn pos) ++ "."))
    Right commands -> do
        tape <- newArray bounds 0
        pure (Machine tape 0 commands)

readByte :: Maybe Handle -> IO Word8
readByte Nothing = pure 0
readByte (Just input) = do
    bytes <- BS.hGet input 1
    pure (maybe 0 fst (BS.uncons bytes))

step :: Maybe Handle -> Handle -> Machine -> IO (Maybe Machine)
step _ _ (Machine _ _ []) = pure Nothing
step input output (Machine tape pointer commands@(command : rest)) =
    Just <$> case command of
        Increment -> next <$ modifyArray tape pointer (+ 1)
        Decrement -> next <$ modifyArray tape pointer (subtract 1)
        MoveRight -> move (pointer + 1)
        MoveLeft -> move (pointer - 1)
        Input -> do
            readByte input >>= writeArray tape pointer
            pure next
        Output -> do
            readArray tape pointer >>= BS.hPut output . BS.singleton
            hFlush output
            pure next
        Loop body -> do
            value <- readArray tape pointer
            pure (if value == 0 then next else Machine tape pointer (body ++ commands))
  where
    next = Machine tape pointer rest
    move target
        | inRange bounds target = pure (Machine tape target rest)
        | otherwise = throwIO (PetoohError "Data pointer outside the tape.")

runProgram :: BS.ByteString -> Maybe Handle -> Handle -> IO ()
runProgram source input output = start source >>= run
  where
    run machine = step input output machine >>= mapM_ run

main :: IO ()
main = do
    hSetBinaryMode stdin True
    hSetBinaryMode stdout True
    args <- getArgs
    (source, input) <- case args of
        [] -> do
            code <- BS.getContents `catchIOError` const (die "Cannot read the program.")
            pure (code, Nothing)
        [path] -> do
            code <- BS.readFile path `catchIOError` const (die "Cannot read the program file.")
            pure (code, Just stdin)
        _ -> die "Usage: petooh [file.koko]"
    runProgram source input stdout
        `catch` (\(PetoohError message) -> die message)
        `catchIOError` const (die "Cannot read input or write output.")
