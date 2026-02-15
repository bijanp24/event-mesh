import { describe, it, expect, beforeEach } from 'vitest'
import { ReadModelProjection } from './projection.js'
import type { DomainEvent } from '../../../shared/events.js'

let projection: ReadModelProjection

function makeEvent(
  type: DomainEvent['type'],
  aggregateId: string,
  payload: Record<string, unknown>,
  version = 1,
): DomainEvent {
  return {
    id: `evt-${aggregateId}-${version}`,
    type,
    aggregateId,
    timestamp: '2024-01-01T00:00:00Z',
    version,
    payload,
  }
}

beforeEach(async () => {
  projection = await ReadModelProjection.create()
})

describe('ReadModelProjection', () => {
  it('projects OrderPlaced into orders table', () => {
    projection.projectEvent(
      makeEvent('OrderPlaced', 'order-1', {
        customerId: 'cust-1',
        items: [{ productId: 'p1', quantity: 2, price: 10 }],
        totalAmount: 20,
      }),
    )

    const order = projection.getOrder('order-1')
    expect(order).toBeDefined()
    expect(order!.customer_id).toBe('cust-1')
    expect(order!.total_amount).toBe(20)
    expect(order!.status).toBe('pending')
  })

  it('projects status updates', () => {
    projection.projectEvent(
      makeEvent('OrderPlaced', 'order-1', {
        customerId: 'cust-1',
        items: [],
        totalAmount: 100,
      }),
    )
    projection.projectEvent(
      makeEvent('InventoryReserved', 'order-1', {}, 2),
    )

    const order = projection.getOrder('order-1')
    expect(order!.status).toBe('inventory_reserved')
  })

  it('queries by status', () => {
    projection.projectEvent(
      makeEvent('OrderPlaced', 'order-1', {
        customerId: 'c1',
        items: [],
        totalAmount: 10,
      }),
    )
    projection.projectEvent(
      makeEvent('OrderPlaced', 'order-2', {
        customerId: 'c2',
        items: [],
        totalAmount: 20,
      }),
    )
    projection.projectEvent(
      makeEvent('OrderCompleted', 'order-1', {}, 2),
    )

    const pending = projection.getOrdersByStatus('pending')
    const completed = projection.getOrdersByStatus('completed')

    expect(pending).toHaveLength(1)
    expect(completed).toHaveLength(1)
    expect(completed[0].id).toBe('order-1')
  })

  it('stores order items', () => {
    projection.projectEvent(
      makeEvent('OrderPlaced', 'order-1', {
        customerId: 'c1',
        items: [
          { productId: 'p1', quantity: 2, price: 10 },
          { productId: 'p2', quantity: 1, price: 30 },
        ],
        totalAmount: 50,
      }),
    )

    const items = projection.getOrderItems('order-1')
    expect(items).toHaveLength(2)
  })
})
