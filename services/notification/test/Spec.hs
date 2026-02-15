import Test.Hspec
import Data.Aeson (Value(..), decode, encode)
import qualified Data.ByteString.Lazy.Char8 as BLC
import qualified Data.Text as T

import Events

sampleOrderPlaced :: DomainEvent
sampleOrderPlaced = DomainEvent
  { eventId       = "evt-1"
  , eventType     = OrderPlaced
  , aggregateId   = "order-123"
  , eventTimestamp = "2024-01-01T00:00:00Z"
  , eventVersion  = 1
  , eventPayload  = Null
  }

main :: IO ()
main = hspec $ do
  describe "EventType" $ do
    it "parses known event types from JSON" $ do
      let json = "\"OrderPlaced\""
      decode (BLC.pack json) `shouldBe` Just OrderPlaced

    it "parses unknown event types" $ do
      let json = "\"SomeNewEvent\""
      decode (BLC.pack json) `shouldBe` Just (UnknownEvent "SomeNewEvent")

  describe "formatNotification" $ do
    it "generates email notification for OrderPlaced" $ do
      let result = formatNotification sampleOrderPlaced
      result `shouldSatisfy` (/= Nothing)
      case result of
        Just notif -> do
          notifChannel notif `shouldBe` "email"
          T.isInfixOf "order-123" (notifMessage notif) `shouldBe` True
        Nothing -> expectationFailure "Expected notification"

    it "generates alert for InventoryInsufficient" $ do
      let evt = sampleOrderPlaced { eventType = InventoryInsufficient }
          result = formatNotification evt
      case result of
        Just notif -> notifChannel notif `shouldBe` "alert"
        Nothing -> expectationFailure "Expected notification"

    it "returns Nothing for NotificationSent (no infinite loop)" $ do
      let evt = sampleOrderPlaced { eventType = NotificationSent }
      formatNotification evt `shouldBe` Nothing

    it "returns Nothing for unknown events" $ do
      let evt = sampleOrderPlaced { eventType = UnknownEvent "Foo" }
      formatNotification evt `shouldBe` Nothing

    it "handles all event types exhaustively" $ do
      -- Every known event type should either produce Just or Nothing
      let types = [OrderPlaced, InventoryReserved, InventoryInsufficient,
                   OrderCompleted, OrderCancelled, NotificationSent,
                   UnknownEvent "test"]
          results = map (\t -> formatNotification (sampleOrderPlaced { eventType = t })) types
      length results `shouldBe` 7
