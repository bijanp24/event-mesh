module Main where

import qualified Data.ByteString.Lazy as BL
import qualified Data.ByteString.Lazy.Char8 as BLC
import Data.Aeson (decode, encode)
import System.IO (hSetBuffering, stdout, stdin, BufferMode(..))
import Control.Exception (IOException, try)

import Events

-- | Read domain events from stdin (NDJSON), format notifications, write to stdout.
-- The TypeScript sidecar bridges NATS → stdin for this process.
main :: IO ()
main = do
  hSetBuffering stdout LineBuffering
  hSetBuffering stdin  LineBuffering
  processLoop

processLoop :: IO ()
processLoop = do
  result <- try BLC.getLine :: IO (Either IOException BL.ByteString)
  case result of
    Left _     -> return ()  -- EOF
    Right line ->
      if BL.null line
        then return ()
        else do
          case decode line :: Maybe DomainEvent of
            Nothing  -> return ()  -- Skip unparseable lines
            Just evt ->
              case formatNotification evt of
                Nothing    -> return ()  -- No notification for this event
                Just notif -> BLC.putStrLn (encode notif)
          processLoop
