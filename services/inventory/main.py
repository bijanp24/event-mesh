"""
Inventory service — event processor.

Subscribes to OrderPlaced events via NATS JetStream.
Checks inventory levels and emits either InventoryReserved or InventoryInsufficient.
"""

import asyncio
import json
import os
from dataclasses import dataclass, field
from typing import Any

import nats
from nats.js.api import StreamConfig, ConsumerConfig, DeliverPolicy


@dataclass
class InventoryItem:
    product_id: str
    available: int
    reserved: int = 0


@dataclass
class InventoryStore:
    """In-memory inventory state."""
    items: dict[str, InventoryItem] = field(default_factory=dict)

    def seed(self, products: dict[str, int]) -> None:
        """Seed inventory with initial stock levels."""
        for product_id, quantity in products.items():
            self.items[product_id] = InventoryItem(
                product_id=product_id,
                available=quantity,
            )

    def check_and_reserve(
        self, product_id: str, quantity: int
    ) -> tuple[bool, int]:
        """
        Try to reserve inventory. Returns (success, available_quantity).
        """
        item = self.items.get(product_id)
        if item is None:
            return False, 0

        if item.available >= quantity:
            item.available -= quantity
            item.reserved += quantity
            return True, item.available + quantity
        else:
            return False, item.available


inventory = InventoryStore()


async def handle_order_placed(event: dict[str, Any], js: Any) -> None:
    """Process an OrderPlaced event."""
    payload = event["payload"]
    order_id = event["aggregateId"]
    items = payload["items"]

    all_reserved = True
    for item in items:
        product_id = item["productId"]
        quantity = item["quantity"]
        success, available = inventory.check_and_reserve(product_id, quantity)

        if not success:
            # Emit InventoryInsufficient
            insufficient_event = {
                "type": "InventoryInsufficient",
                "aggregateId": order_id,
                "timestamp": event["timestamp"],
                "payload": {
                    "orderId": order_id,
                    "productId": product_id,
                    "requested": quantity,
                    "available": available,
                },
            }
            await js.publish(
                "events.inventory.insufficient",
                json.dumps(insufficient_event).encode(),
            )
            all_reserved = False
            print(f"[inventory] Insufficient stock for {product_id} in order {order_id}")
            break

    if all_reserved:
        reserved_event = {
            "type": "InventoryReserved",
            "aggregateId": order_id,
            "timestamp": event["timestamp"],
            "payload": {
                "orderId": order_id,
                "items": [
                    {"productId": i["productId"], "quantity": i["quantity"]}
                    for i in items
                ],
            },
        }
        await js.publish(
            "events.inventory.reserved",
            json.dumps(reserved_event).encode(),
        )
        print(f"[inventory] Reserved inventory for order {order_id}")


async def run() -> None:
    nats_url = os.environ.get("NATS_URL", "nats://localhost:4222")
    nc = await nats.connect(nats_url)
    js = nc.jetstream()

    # Ensure stream exists
    try:
        await js.add_stream(
            StreamConfig(name="EVENTS", subjects=["events.>"])
        )
    except Exception:
        pass  # Stream may already exist

    # Seed inventory
    inventory.seed({
        "WIDGET-A": 100,
        "WIDGET-B": 50,
        "GADGET-X": 200,
    })

    print("[inventory] Inventory service started, listening for OrderPlaced events...")

    # Subscribe to OrderPlaced
    sub = await js.subscribe(
        "events.order.placed",
        config=ConsumerConfig(
            durable_name="inventory-processor",
            deliver_policy=DeliverPolicy.ALL,
        ),
    )

    async for msg in sub.messages:
        try:
            event = json.loads(msg.data.decode())
            await handle_order_placed(event, js)
            await msg.ack()
        except Exception as e:
            print(f"[inventory] Error processing event: {e}")


def main() -> None:
    try:
        asyncio.run(run())
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
