/**
 * Event store: append-only log of domain events.
 * In production this would be backed by NATS JetStream.
 * For testing, uses an in-memory array.
 */

import type { DomainEvent, EventType } from '../../../shared/events.js'
import { v4 as uuid } from 'uuid'

export class EventStore {
  private events: DomainEvent[] = []

  append(
    type: EventType,
    aggregateId: string,
    payload: Record<string, unknown>,
  ): DomainEvent {
    const version = this.events.filter(
      (e) => e.aggregateId === aggregateId,
    ).length + 1

    const event: DomainEvent = {
      id: uuid(),
      type,
      aggregateId,
      timestamp: new Date().toISOString(),
      version,
      payload,
    }

    this.events.push(event)
    return event
  }

  getByAggregate(aggregateId: string): DomainEvent[] {
    return this.events.filter((e) => e.aggregateId === aggregateId)
  }

  getAll(): DomainEvent[] {
    return [...this.events]
  }

  replay(aggregateId: string): DomainEvent[] {
    return this.getByAggregate(aggregateId).sort(
      (a, b) => a.version - b.version,
    )
  }
}
