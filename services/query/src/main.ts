/**
 * Query service — read side of CQRS.
 * Projects events from NATS into SQLite read model.
 * Serves queries via REST API.
 */

import express from 'express'
import { connect } from 'nats'
import { ReadModelProjection, projectionStore } from './projection.js'
import type { DomainEvent } from '../../../shared/events.js'

const projection = new ReadModelProjection()

const app = express()

// GET /query/orders
app.get('/query/orders', (_req, res) => {
  res.json(projection.getAllOrders())
})

// GET /query/orders/:id
app.get('/query/orders/:id', (req, res) => {
  const order = projection.getOrder(req.params.id)
  if (!order) {
    res.status(404).json({ error: 'Order not found' })
    return
  }
  const items = projection.getOrderItems(req.params.id)
  res.json({ ...order, items })
})

// GET /query/orders/status/:status
app.get('/query/orders/status/:status', (req, res) => {
  res.json(projection.getOrdersByStatus(req.params.status))
})

// GET /query/health
app.get('/query/health', (_req, res) => {
  res.json(projectionStore.getValue())
})

const PORT = process.env.PORT ?? 3002

async function start() {
  // Subscribe to all events and project them
  try {
    const natsUrl = process.env.NATS_URL ?? 'nats://localhost:4222'
    const nc = await connect({ servers: natsUrl })
    const js = nc.jetstream()

    const sub = await js.subscribe('events.>', {
      config: {
        durable_name: 'query-projector',
        deliver_policy: 'all' as any,
      },
    })

    ;(async () => {
      for await (const msg of sub) {
        try {
          const event = JSON.parse(
            new TextDecoder().decode(msg.data),
          ) as DomainEvent
          projection.projectEvent(event)
          msg.ack()
        } catch (err) {
          console.error('[query] Failed to project event:', err)
        }
      }
    })()

    console.log('[query] Connected to NATS, projecting events')
  } catch (err) {
    console.warn('[query] NATS not available, running without live projection:', err)
  }

  app.listen(PORT, () => {
    console.log(`[query] Query service listening on port ${PORT}`)
  })
}

start()

export { app, projection }
