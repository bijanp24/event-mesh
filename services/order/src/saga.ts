/**
 * Order fulfillment saga / process manager.
 *
 * Orchestrates the flow:
 *   OrderPlaced → InventoryReserved → OrderCompleted
 *   OrderPlaced → InventoryInsufficient → OrderCancelled
 *
 * Listens to events and issues compensating commands.
 */

import { connect, type JetStreamClient } from 'nats'
import { EventStore } from './event-store.js'
import type { DomainEvent } from '../../../shared/events.js'

export class OrderFulfillmentSaga {
  constructor(
    private eventStore: EventStore,
    private js: JetStreamClient | null,
  ) {}

  async handleEvent(event: DomainEvent): Promise<void> {
    switch (event.type) {
      case 'InventoryReserved':
        await this.completeOrder(event.aggregateId)
        break
      case 'InventoryInsufficient':
        await this.cancelOrder(event.aggregateId, 'Insufficient inventory')
        break
    }
  }

  private async completeOrder(orderId: string): Promise<void> {
    const completedEvent = this.eventStore.append(
      'OrderCompleted',
      orderId,
      { orderId, completedAt: new Date().toISOString() },
    )

    if (this.js) {
      await this.js.publish(
        'events.order.completed',
        new TextEncoder().encode(JSON.stringify(completedEvent)),
      )
    }

    console.log(`[saga] Order ${orderId} completed`)
  }

  private async cancelOrder(orderId: string, reason: string): Promise<void> {
    const cancelledEvent = this.eventStore.append(
      'OrderCancelled',
      orderId,
      { orderId, reason },
    )

    if (this.js) {
      await this.js.publish(
        'events.order.cancelled',
        new TextEncoder().encode(JSON.stringify(cancelledEvent)),
      )
    }

    console.log(`[saga] Order ${orderId} cancelled: ${reason}`)
  }
}
