module Events where

import Data.Aeson (FromJSON(..), ToJSON(..), Value(..), withObject, (.:), (.=), object, withText)
import Data.Text (Text)
import qualified Data.Text as T

-- | Sum type for all domain events — exhaustive pattern matching
data EventType
  = OrderPlaced
  | InventoryReserved
  | InventoryInsufficient
  | OrderCompleted
  | OrderCancelled
  | NotificationSent
  | UnknownEvent Text
  deriving (Show, Eq)

instance FromJSON EventType where
  parseJSON = withText "EventType" $ \t -> pure $ case t of
    "OrderPlaced"           -> OrderPlaced
    "InventoryReserved"     -> InventoryReserved
    "InventoryInsufficient" -> InventoryInsufficient
    "OrderCompleted"        -> OrderCompleted
    "OrderCancelled"        -> OrderCancelled
    "NotificationSent"      -> NotificationSent
    other                   -> UnknownEvent other

instance ToJSON EventType where
  toJSON OrderPlaced           = "OrderPlaced"
  toJSON InventoryReserved     = "InventoryReserved"
  toJSON InventoryInsufficient = "InventoryInsufficient"
  toJSON OrderCompleted        = "OrderCompleted"
  toJSON OrderCancelled        = "OrderCancelled"
  toJSON NotificationSent      = "NotificationSent"
  toJSON (UnknownEvent t)      = toJSON t

-- | Domain event envelope
data DomainEvent = DomainEvent
  { eventId        :: !Text
  , eventType      :: !EventType
  , aggregateId    :: !Text
  , eventTimestamp  :: !Text
  , eventVersion   :: !Int
  , eventPayload   :: !Value
  } deriving (Show, Eq)

instance FromJSON DomainEvent where
  parseJSON = withObject "DomainEvent" $ \v -> DomainEvent
    <$> v .: "id"
    <*> v .: "type"
    <*> v .: "aggregateId"
    <*> v .: "timestamp"
    <*> v .: "version"
    <*> v .: "payload"

-- | Notification output
data Notification = Notification
  { notifChannel :: !Text
  , notifMessage :: !Text
  , notifOrderId :: !Text
  } deriving (Show, Eq)

instance ToJSON Notification where
  toJSON n = object
    [ "channel" .= notifChannel n
    , "message" .= notifMessage n
    , "orderId" .= notifOrderId n
    ]

-- | Pattern match on event types to generate notifications.
-- This demonstrates exhaustive pattern matching on the sum type.
formatNotification :: DomainEvent -> Maybe Notification
formatNotification evt = case eventType evt of
  OrderPlaced -> Just $ Notification
    { notifChannel = "email"
    , notifMessage = T.concat ["New order placed: ", aggregateId evt]
    , notifOrderId = aggregateId evt
    }
  InventoryReserved -> Just $ Notification
    { notifChannel = "internal"
    , notifMessage = T.concat ["Inventory reserved for order: ", aggregateId evt]
    , notifOrderId = aggregateId evt
    }
  InventoryInsufficient -> Just $ Notification
    { notifChannel = "alert"
    , notifMessage = T.concat ["ALERT: Insufficient inventory for order: ", aggregateId evt]
    , notifOrderId = aggregateId evt
    }
  OrderCompleted -> Just $ Notification
    { notifChannel = "email"
    , notifMessage = T.concat ["Order completed: ", aggregateId evt]
    , notifOrderId = aggregateId evt
    }
  OrderCancelled -> Just $ Notification
    { notifChannel = "email"
    , notifMessage = T.concat ["Order cancelled: ", aggregateId evt]
    , notifOrderId = aggregateId evt
    }
  NotificationSent -> Nothing  -- Don't notify about notifications
  UnknownEvent _ -> Nothing    -- Ignore unknown events
