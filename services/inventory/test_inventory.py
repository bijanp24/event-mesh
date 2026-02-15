"""Tests for the Inventory service."""

import pytest
from inventory.main import InventoryStore


def test_seed_inventory():
    store = InventoryStore()
    store.seed({"A": 100, "B": 50})
    assert store.items["A"].available == 100
    assert store.items["B"].available == 50


def test_reserve_success():
    store = InventoryStore()
    store.seed({"A": 10})
    success, available = store.check_and_reserve("A", 5)
    assert success is True
    assert store.items["A"].available == 5
    assert store.items["A"].reserved == 5


def test_reserve_insufficient():
    store = InventoryStore()
    store.seed({"A": 3})
    success, available = store.check_and_reserve("A", 5)
    assert success is False
    assert available == 3
    assert store.items["A"].available == 3  # unchanged


def test_reserve_unknown_product():
    store = InventoryStore()
    store.seed({})
    success, available = store.check_and_reserve("UNKNOWN", 1)
    assert success is False
    assert available == 0


def test_multiple_reservations():
    store = InventoryStore()
    store.seed({"A": 10})

    store.check_and_reserve("A", 3)
    store.check_and_reserve("A", 4)
    success, _ = store.check_and_reserve("A", 4)  # only 3 left

    assert success is False
    assert store.items["A"].available == 3
    assert store.items["A"].reserved == 7
