/**
 * Order aggregate — hydrated from events.
 */

import type { DomainEvent } from '../../../shared/events.js'

export type OrderStatus =
  | 'pending'
  | 'inventory_reserved'
  | 'completed'
  | 'cancelled'

export interface OrderItem {
  productId: string
  quantity: number
  price: number
}

export interface OrderAggregate {
  id: string
  customerId: string
  items: OrderItem[]
  totalAmount: number
  status: OrderStatus
  version: number
}

/**
 * Hydrate an order aggregate by replaying its events.
 */
export function hydrateOrder(events: DomainEvent[]): OrderAggregate | null {
  if (events.length === 0) return null

  let order: OrderAggregate = {
    id: '',
    customerId: '',
    items: [],
    totalAmount: 0,
    status: 'pending',
    version: 0,
  }

  for (const event of events) {
    order = applyEvent(order, event)
  }

  return order
}

function applyEvent(order: OrderAggregate, event: DomainEvent): OrderAggregate {
  switch (event.type) {
    case 'OrderPlaced':
      return {
        ...order,
        id: event.aggregateId,
        customerId: event.payload.customerId as string,
        items: event.payload.items as OrderItem[],
        totalAmount: event.payload.totalAmount as number,
        status: 'pending',
        version: event.version,
      }
    case 'InventoryReserved':
      return {
        ...order,
        status: 'inventory_reserved',
        version: event.version,
      }
    case 'OrderCompleted':
      return {
        ...order,
        status: 'completed',
        version: event.version,
      }
    case 'OrderCancelled':
      return {
        ...order,
        status: 'cancelled',
        version: event.version,
      }
    default:
      return { ...order, version: event.version }
  }
}
