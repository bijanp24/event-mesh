/**
 * Notification sidecar — bridges NATS → Haskell process stdin.
 *
 * Subscribes to all domain events, pipes them as NDJSON to the
 * Haskell notification service, reads formatted notifications from
 * its stdout, and publishes them back to NATS.
 *
 * Reuses the IPC pattern from stream-forge (Project 2).
 */

import { connect } from 'nats'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'

async function main() {
  const natsUrl = process.env.NATS_URL ?? 'nats://localhost:4222'
  const nc = await connect({ servers: natsUrl })
  const js = nc.jetstream()

  console.log('[sidecar] Connected to NATS')

  // Spawn Haskell notification service
  const haskell = spawn('cabal', ['run', 'notification'], {
    cwd: process.env.HASKELL_CWD ?? '..',
    stdio: ['pipe', 'pipe', 'pipe'],
  })

  // Read Haskell stdout — formatted notifications
  if (haskell.stdout) {
    const rl = createInterface({ input: haskell.stdout })
    rl.on('line', async (line) => {
      try {
        const notification = JSON.parse(line)
        // Publish notification event back to NATS
        await js.publish(
          'events.notification.sent',
          new TextEncoder().encode(JSON.stringify({
            type: 'NotificationSent',
            aggregateId: notification.orderId,
            timestamp: new Date().toISOString(),
            payload: notification,
          })),
        )
        console.log(`[sidecar] Notification sent: ${notification.message}`)
      } catch (err) {
        console.error('[sidecar] Failed to process Haskell output:', err)
      }
    })
  }

  if (haskell.stderr) {
    const rl = createInterface({ input: haskell.stderr })
    rl.on('line', (line) => console.error(`[haskell] ${line}`))
  }

  // Subscribe to all domain events and pipe to Haskell
  const sub = await js.subscribe('events.>', {
    config: {
      durable_name: 'notification-sidecar',
      deliver_policy: 'all' as any,
    },
  })

  for await (const msg of sub) {
    try {
      const eventJson = new TextDecoder().decode(msg.data)
      // Forward to Haskell via stdin
      if (haskell.stdin && !haskell.stdin.destroyed) {
        haskell.stdin.write(eventJson + '\n')
      }
      msg.ack()
    } catch (err) {
      console.error('[sidecar] Error forwarding event:', err)
    }
  }
}

main().catch((err) => {
  console.error('[sidecar] Fatal error:', err)
  process.exit(1)
})
