import { describe, it, expect } from 'vitest'
import { hydrateOrder } from './order-aggregate.js'
import type { DomainEvent } from '../../../shared/events.js'

function makeEvent(
  type: DomainEvent['type'],
  version: number,
  payload: Record<string, unknown> = {},
): DomainEvent {
  return {
    id: `evt-${version}`,
    type,
    aggregateId: 'order-1',
    timestamp: '2024-01-01T00:00:00Z',
    version,
    payload,
  }
}

describe('hydrateOrder', () => {
  it('returns null for no events', () => {
    expect(hydrateOrder([])).toBeNull()
  })

  it('hydrates from OrderPlaced', () => {
    const events = [
      makeEvent('OrderPlaced', 1, {
        customerId: 'cust-1',
        items: [{ productId: 'p1', quantity: 2, price: 10 }],
        totalAmount: 20,
      }),
    ]

    const order = hydrateOrder(events)!
    expect(order.id).toBe('order-1')
    expect(order.customerId).toBe('cust-1')
    expect(order.status).toBe('pending')
    expect(order.totalAmount).toBe(20)
  })

  it('progresses through full lifecycle', () => {
    const events = [
      makeEvent('OrderPlaced', 1, {
        customerId: 'cust-1',
        items: [],
        totalAmount: 100,
      }),
      makeEvent('InventoryReserved', 2),
      makeEvent('OrderCompleted', 3),
    ]

    const order = hydrateOrder(events)!
    expect(order.status).toBe('completed')
    expect(order.version).toBe(3)
  })

  it('handles cancellation', () => {
    const events = [
      makeEvent('OrderPlaced', 1, {
        customerId: 'cust-1',
        items: [],
        totalAmount: 50,
      }),
      makeEvent('OrderCancelled', 2, { reason: 'out of stock' }),
    ]

    const order = hydrateOrder(events)!
    expect(order.status).toBe('cancelled')
  })
})
