import { describe, it, expect } from 'vitest'
import { EventStore } from './event-store.js'
import { OrderFulfillmentSaga } from './saga.js'
import type { DomainEvent } from '../../../shared/events.js'

function makeEvent(type: DomainEvent['type'], aggregateId: string): DomainEvent {
  return {
    id: `evt-${aggregateId}`,
    type,
    aggregateId,
    timestamp: new Date().toISOString(),
    version: 1,
    payload: {},
  }
}

describe('OrderFulfillmentSaga', () => {
  it('completes order on InventoryReserved', async () => {
    const store = new EventStore()
    store.append('OrderPlaced', 'order-1', { customerId: 'c1', items: [], totalAmount: 100 })

    const saga = new OrderFulfillmentSaga(store, null)
    await saga.handleEvent(makeEvent('InventoryReserved', 'order-1'))

    const events = store.replay('order-1')
    expect(events[events.length - 1].type).toBe('OrderCompleted')
  })

  it('cancels order on InventoryInsufficient', async () => {
    const store = new EventStore()
    store.append('OrderPlaced', 'order-1', { customerId: 'c1', items: [], totalAmount: 50 })

    const saga = new OrderFulfillmentSaga(store, null)
    await saga.handleEvent(makeEvent('InventoryInsufficient', 'order-1'))

    const events = store.replay('order-1')
    expect(events[events.length - 1].type).toBe('OrderCancelled')
  })
})
