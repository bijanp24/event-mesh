import { describe, it, expect } from 'vitest'
import { EventStore } from './event-store.js'

describe('EventStore', () => {
  it('appends events with incrementing version', () => {
    const store = new EventStore()

    const e1 = store.append('OrderPlaced', 'order-1', { customerId: 'c1' })
    const e2 = store.append('InventoryReserved', 'order-1', { orderId: 'order-1' })

    expect(e1.version).toBe(1)
    expect(e2.version).toBe(2)
    expect(e1.aggregateId).toBe('order-1')
  })

  it('retrieves events by aggregate', () => {
    const store = new EventStore()

    store.append('OrderPlaced', 'order-1', {})
    store.append('OrderPlaced', 'order-2', {})
    store.append('InventoryReserved', 'order-1', {})

    const events = store.getByAggregate('order-1')
    expect(events).toHaveLength(2)
  })

  it('replays events in version order', () => {
    const store = new EventStore()

    store.append('OrderPlaced', 'order-1', {})
    store.append('InventoryReserved', 'order-1', {})
    store.append('OrderCompleted', 'order-1', {})

    const replay = store.replay('order-1')
    expect(replay.map((e) => e.version)).toEqual([1, 2, 3])
    expect(replay.map((e) => e.type)).toEqual([
      'OrderPlaced',
      'InventoryReserved',
      'OrderCompleted',
    ])
  })
})
