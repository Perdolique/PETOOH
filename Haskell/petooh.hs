#!/usr/bin/env runhaskell

module Main (main) where

import Control.Monad (foldM, void)
import Data.Array.IO (IOUArray, modifyArray, newArray, readArray, writeArray)
import Data.ByteString qualified as BS
import Data.Ix (inRange)
import Data.Word (Word8)
import System.Environment (getArgs)
import System.Exit (die)
import System.IO (hFlush, hSetBinaryMode, stdin, stdout)
import System.IO.Error (catchIOError)
import Text.Parsec
    ( between, choice, eof, errorPos, many, oneOf, parse, skipMany
    , sourceColumn, sourceLine, string'
    )
import Text.Parsec.ByteString (Parser)

data Command
    = Increment | Decrement
    | MoveRight | MoveLeft
    | Input | Output
    | Loop [Command]

program :: Parser [Command]
program = separators *> many command <* eof
  where
    separators = skipMany (oneOf " \t\v\r\n-")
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

interpret :: IO Word8 -> [Command] -> IO ()
interpret input commands = do
    tape <- newArray bounds 0 :: IO (IOUArray Int Word8)
    let step pointer command = case command of
            Increment -> pointer <$ modifyArray tape pointer (+ 1)
            Decrement -> pointer <$ modifyArray tape pointer (subtract 1)
            MoveRight -> move (pointer + 1)
            MoveLeft -> move (pointer - 1)
            Input -> do
                input >>= writeArray tape pointer
                pure pointer
            Output -> do
                readArray tape pointer >>= BS.putStr . BS.singleton
                pure pointer
            Loop body -> do
                value <- readArray tape pointer
                if value == 0
                    then pure pointer
                    else foldM step pointer body >>= \next -> step next command
    void (foldM step 0 commands)
  where
    bounds = (0, 65535)
    move pointer
        | inRange bounds pointer = pure pointer
        | otherwise = die "Data pointer outside the tape."

readByte :: IO Word8
readByte = do
    hFlush stdout
    bytes <- BS.hGet stdin 1
    case BS.uncons bytes of
        Just (byte, _) -> pure byte
        Nothing -> die "Expected an input byte."

main :: IO ()
main = do
    hSetBinaryMode stdin True
    hSetBinaryMode stdout True
    args <- getArgs
    (source, input) <- case args of
        [] -> do
            code <- BS.getContents
            pure (code, die "Pass a program file to use kukarek.")
        [path] -> do
            code <- BS.readFile path `catchIOError` const (die "Cannot read the program file.")
            pure (code, readByte)
        _ -> die "Usage: petooh [file.koko]"
    case parse program "" source of
        Left err -> do
            let pos = errorPos err
            die ("Invalid program at line " ++ show (sourceLine pos)
                ++ ", column " ++ show (sourceColumn pos) ++ ".")
        Right commands -> interpret input commands
