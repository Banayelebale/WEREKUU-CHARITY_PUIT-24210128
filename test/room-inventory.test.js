import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createDatabase } from "../src/db.js";
import { ensureRoomInventory, ROOM_CAPACITY } from "../src/room-inventory.js";

async function createDatabaseFixture() {
  const db = createDatabase(":memory:");
  await db.exec(readFileSync(new URL("../src/schema.sql", import.meta.url), "utf8"));
  return db;
}

test("initializes six-bed rooms when the database has no room inventory", async () => {
  const db = await createDatabaseFixture();
  try {
    await ensureRoomInventory(db);
    await ensureRoomInventory(db);
    const inventory = await db.prepare(
      "SELECT COUNT(*) AS count, MIN(capacity) AS min_capacity, MAX(capacity) AS max_capacity FROM rooms"
    ).get();
    assert.equal(inventory.count, 15);
    assert.equal(inventory.min_capacity, ROOM_CAPACITY);
    assert.equal(inventory.max_capacity, ROOM_CAPACITY);
  } finally {
    db.close();
  }
});

test("updates existing rooms to six beds without replacing their room records", async () => {
  const db = await createDatabaseFixture();
  try {
    await db.prepare(
      "INSERT INTO rooms (room_number, capacity, monthly_rate_cents) VALUES ('C-301', 4, 45000)"
    ).run();
    await ensureRoomInventory(db);
    const room = await db.prepare("SELECT room_number, capacity FROM rooms").get();
    assert.equal(room.room_number, "C-301");
    assert.equal(room.capacity, ROOM_CAPACITY);
    assert.equal((await db.prepare("SELECT COUNT(*) AS count FROM rooms").get()).count, 1);
  } finally {
    db.close();
  }
});
