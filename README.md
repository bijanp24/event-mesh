# event-mesh

Event-driven microservices with NATS JetStream — event sourcing, CQRS, and polyglot services.

## Architecture

```
                        ┌──────────────┐
                        │  NATS        │
                        │  JetStream   │
                        └──┬───┬───┬──┘
                           │   │   │
          ┌────────────────┘   │   └────────────────┐
          │                    │                    │
  ┌───────▼───────┐  ┌────────▼────────┐  ┌────────▼────────┐
  │ Order Service  │  │ Inventory       │  │ Query Service   │
  │ (TypeScript)   │  │ (Python)        │  │ (TypeScript)    │
  │                │  │                 │  │                 │
  │ Command side   │  │ Event processor │  │ Read model      │
  │ Event store    │  │ Reserve stock   │  │ SQLite           │
  │ Express API    │  │ Emit results    │  │ projections     │
  └────────────────┘  └─────────────────┘  └─────────────────┘
                           │
                  ┌────────▼────────┐
                  │ Notification    │
                  │ (Haskell + TS   │
                  │  sidecar)       │
                  │                 │
                  │ Pattern match   │
                  │ Format alerts   │
                  └─────────────────┘
```

## Services

| Service | Language | Role | Port |
|---------|----------|------|------|
| Order | TypeScript | Command side — validate commands, append events | 3001 |
| Inventory | Python | Event processor — reserve inventory on OrderPlaced | - |
| Query | TypeScript | Read model — project events into SQLite | 3002 |
| Notification | Haskell + TS sidecar | Pattern match events, format notifications | - |

## Event Flow (Saga)

```
OrderPlaced → Inventory checks stock
  ├─ InventoryReserved → OrderCompleted → Notification (email)
  └─ InventoryInsufficient → OrderCancelled → Notification (alert)
```

## Key Patterns

- **Event Sourcing**: Events are the source of truth. Aggregates hydrated by replaying events.
- **CQRS**: Write model (Order service) separate from read model (Query service).
- **Saga/Process Manager**: Coordinates multi-step order fulfillment.
- **Haskell ADT Pattern Matching**: Exhaustive matching on sum types for event handling.
- **NATS→stdin Sidecar**: Bridges NATS JetStream to Haskell process via NDJSON.
- **BehaviorSubject Store**: Used in Order (aggregate cache) and Query (projection health).

## Project Structure

```
event-mesh/
├── shared/
│   └── events.ts           # Shared event types and NATS subjects
├── services/
│   ├── order/               # TypeScript — Express + event store + saga
│   ├── inventory/           # Python — NATS subscriber + stock management
│   ├── query/               # TypeScript — SQLite read model projections
│   └── notification/        # Haskell + TypeScript sidecar
│       ├── src/Events.hs    # ADT with exhaustive pattern matching
│       ├── src/Main.hs      # stdin/stdout NDJSON processor
│       ├── test/Spec.hs     # HSpec tests
│       └── sidecar/         # NATS → stdin bridge
└── docker-compose.yml       # NATS + all services
```

## Setup

### Order Service
```bash
cd services/order && npm install && npm test
```

### Query Service
```bash
cd services/query && npm install && npm test
```

### Inventory Service
```bash
cd services/inventory && pip install nats-py && pytest
```

### Notification Service (Haskell)
```bash
cd services/notification && cabal test
```

### Full Stack
```bash
docker-compose up
```

### Test the API
```bash
# Place an order
curl -X POST http://localhost:3001/orders \
  -H 'Content-Type: application/json' \
  -d '{"customerId":"cust-1","items":[{"productId":"WIDGET-A","quantity":2,"price":10}]}'

# Query orders (read model)
curl http://localhost:3002/query/orders
```

## Part of the Polyglot Portfolio

**Project 3 of 4**: rx-sandbox → stream-forge → event-mesh → qubit-sim
