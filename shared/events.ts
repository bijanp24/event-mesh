/**
 * Domain events — the source of truth in this event-sourced system.
 * All services share this event schema.
 */

export type EventType =
  | 'OrderPlaced'
  | 'InventoryReserved'
  | 'InventoryInsufficient'
  | 'OrderCompleted'
  | 'OrderCancelled'
  | 'NotificationSent'

export interface DomainEvent {
  id: string
  type: EventType
  aggregateId: string
  timestamp: string
  version: number
  payload: Record<string, unknown>
}

export interface OrderPlacedPayload {
  customerId: string
  items: Array<{ productId: string; quantity: number; price: number }>
  totalAmount: number
}

export interface InventoryReservedPayload {
  orderId: string
  items: Array<{ productId: string; quantity: number }>
}

export interface InventoryInsufficientPayload {
  orderId: string
  productId: string
  requested: number
  available: number
}

export interface OrderCompletedPayload {
  orderId: string
  completedAt: string
}

export interface OrderCancelledPayload {
  orderId: string
  reason: string
}

export interface NotificationSentPayload {
  orderId: string
  channel: string
  message: string
}

// NATS subjects
export const SUBJECTS = {
  ORDER_PLACED: 'events.order.placed',
  INVENTORY_RESERVED: 'events.inventory.reserved',
  INVENTORY_INSUFFICIENT: 'events.inventory.insufficient',
  ORDER_COMPLETED: 'events.order.completed',
  ORDER_CANCELLED: 'events.order.cancelled',
  NOTIFICATION_SENT: 'events.notification.sent',
} as const
