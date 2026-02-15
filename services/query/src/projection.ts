/**
 * Read model projections — project events into SQLite tables.
 * Uses sql.js (pure JavaScript SQLite, no native bindings needed).
 */

import initSqlJs, { type Database as SqlJsDatabase } from 'sql.js'
import type { DomainEvent } from '../../../shared/events.js'
import { createStore } from './store.js'

export interface ProjectionHealth {
  lastEventId: string | null
  lastEventTimestamp: string | null
  totalProjected: number
  status: 'healthy' | 'lagging' | 'error'
}

export const projectionStore = createStore<ProjectionHealth>({
  lastEventId: null,
  lastEventTimestamp: null,
  totalProjected: 0,
  status: 'healthy',
})

export class ReadModelProjection {
  private db: SqlJsDatabase

  private constructor(db: SqlJsDatabase) {
    this.db = db
    this.initSchema()
  }

  static async create(): Promise<ReadModelProjection> {
    const SQL = await initSqlJs()
    const db = new SQL.Database()
    return new ReadModelProjection(db)
  }

  private initSchema(): void {
    this.db.run(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        customer_id TEXT NOT NULL,
        total_amount REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        item_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `)
    this.db.run(`
      CREATE TABLE IF NOT EXISTS order_items (
        order_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        price REAL NOT NULL
      )
    `)
    this.db.run(`
      CREATE TABLE IF NOT EXISTS events_log (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL,
        aggregate_id TEXT NOT NULL,
        timestamp TEXT NOT NULL,
        projected_at TEXT NOT NULL
      )
    `)
  }

  projectEvent(event: DomainEvent): void {
    const { type, aggregateId, payload, timestamp } = event

    switch (type) {
      case 'OrderPlaced': {
        const items = payload.items as Array<{
          productId: string
          quantity: number
          price: number
        }>

        this.db.run(
          `INSERT OR REPLACE INTO orders (id, customer_id, total_amount, status, item_count, created_at, updated_at)
           VALUES (?, ?, ?, 'pending', ?, ?, ?)`,
          [aggregateId, payload.customerId, payload.totalAmount, items.length, timestamp, timestamp],
        )

        for (const item of items) {
          this.db.run(
            `INSERT INTO order_items (order_id, product_id, quantity, price) VALUES (?, ?, ?, ?)`,
            [aggregateId, item.productId, item.quantity, item.price],
          )
        }
        break
      }

      case 'InventoryReserved':
        this.db.run(
          `UPDATE orders SET status = 'inventory_reserved', updated_at = ? WHERE id = ?`,
          [timestamp, aggregateId],
        )
        break

      case 'OrderCompleted':
        this.db.run(
          `UPDATE orders SET status = 'completed', updated_at = ? WHERE id = ?`,
          [timestamp, aggregateId],
        )
        break

      case 'OrderCancelled':
        this.db.run(
          `UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?`,
          [timestamp, aggregateId],
        )
        break
    }

    this.db.run(
      `INSERT OR IGNORE INTO events_log (id, type, aggregate_id, timestamp, projected_at) VALUES (?, ?, ?, ?, ?)`,
      [event.id, type, aggregateId, timestamp, new Date().toISOString()],
    )

    projectionStore.update((prev) => ({
      lastEventId: event.id,
      lastEventTimestamp: timestamp,
      totalProjected: prev.totalProjected + 1,
    }))
  }

  private queryAll(sql: string, params: unknown[] = []): Record<string, unknown>[] {
    const stmt = this.db.prepare(sql)
    if (params.length) stmt.bind(params)
    const results: Record<string, unknown>[] = []
    while (stmt.step()) {
      results.push(stmt.getAsObject() as Record<string, unknown>)
    }
    stmt.free()
    return results
  }

  private queryOne(sql: string, params: unknown[] = []): Record<string, unknown> | undefined {
    const results = this.queryAll(sql, params)
    return results[0]
  }

  getOrder(id: string) {
    return this.queryOne('SELECT * FROM orders WHERE id = ?', [id])
  }

  getAllOrders() {
    return this.queryAll('SELECT * FROM orders ORDER BY created_at DESC')
  }

  getOrdersByStatus(status: string) {
    return this.queryAll('SELECT * FROM orders WHERE status = ?', [status])
  }

  getOrderItems(orderId: string) {
    return this.queryAll('SELECT * FROM order_items WHERE order_id = ?', [orderId])
  }

  close(): void {
    this.db.close()
  }
}
