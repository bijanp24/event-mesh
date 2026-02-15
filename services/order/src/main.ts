/**
 * Order service — command side of CQRS.
 * Validates commands, appends events to the store, publishes to NATS.
 */

import express from 'express'
import { connect, type NatsConnection, type JetStreamClient } from 'nats'
import { v4 as uuid } from 'uuid'
import { EventStore } from './event-store.js'
import { hydrateOrder } from './order-aggregate.js'
import { createStore } from './store.js'
import { SUBJECTS } from '../../../shared/events.js'
import type { DomainEvent, OrderPlacedPayload } from '../../../shared/events.js'

const eventStore = new EventStore()

// BehaviorSubject store for aggregate cache
const orderStore = createStore<{
  orders: Record<string, ReturnType<typeof hydrateOrder>>
  totalOrders: number
}>({
  orders: {},
  totalOrders: 0,
})

let nc: NatsConnection | null = null
let js: JetStreamClient | null = null

async function initNats() {
  const natsUrl = process.env.NATS_URL ?? 'nats://localhost:4222'
  nc = await connect({ servers: natsUrl })
  js = nc.jetstream()
  console.log('[order] Connected to NATS')
}

async function publishEvent(event: DomainEvent) {
  if (js) {
    const subject = `events.order.${event.type.toLowerCase()}`
    await js.publish(subject, new TextEncoder().encode(JSON.stringify(event)))
  }
}

const app = express()
app.use(express.json())

// POST /orders — place a new order
app.post('/orders', async (req, res) => {
  const { customerId, items } = req.body as {
    customerId: string
    items: Array<{ productId: string; quantity: number; price: number }>
  }

  if (!customerId || !items?.length) {
    res.status(400).json({ error: 'customerId and items are required' })
    return
  }

  const orderId = uuid()
  const totalAmount = items.reduce((sum, i) => sum + i.price * i.quantity, 0)

  const payload: OrderPlacedPayload = { customerId, items, totalAmount }
  const event = eventStore.append('OrderPlaced', orderId, payload as unknown as Record<string, unknown>)

  await publishEvent(event)

  // Update aggregate cache
  const order = hydrateOrder(eventStore.replay(orderId))
  orderStore.update((prev) => ({
    orders: { ...prev.orders, [orderId]: order },
    totalOrders: prev.totalOrders + 1,
  }))

  res.status(201).json({ orderId, event })
})

// GET /orders/:id — get order by replaying events
app.get('/orders/:id', (req, res) => {
  const events = eventStore.replay(req.params.id)
  const order = hydrateOrder(events)

  if (!order) {
    res.status(404).json({ error: 'Order not found' })
    return
  }

  res.json({ order, eventCount: events.length })
})

// GET /orders — list all orders from cache
app.get('/orders', (_req, res) => {
  const { orders, totalOrders } = orderStore.getValue()
  res.json({ orders: Object.values(orders), totalOrders })
})

const PORT = process.env.PORT ?? 3001

async function start() {
  try {
    await initNats()
  } catch (err) {
    console.warn('[order] NATS not available, running without event publishing:', err)
  }

  app.listen(PORT, () => {
    console.log(`[order] Order service listening on port ${PORT}`)
  })
}

start()

export { app, eventStore, orderStore }
