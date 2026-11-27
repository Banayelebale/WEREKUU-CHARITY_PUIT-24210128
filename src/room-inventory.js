export const ROOM_CAPACITY = 6;

export async function ensureRoomInventory(db) {
  await db.exec("BEGIN IMMEDIATE");
  try {
    await db.prepare("UPDATE rooms SET capacity = ? WHERE capacity != ?")
      .run(ROOM_CAPACITY, ROOM_CAPACITY);
    const inventory = await db.prepare("SELECT COUNT(*) AS count FROM rooms").get();
    if (Number(inventory.count) === 0) {
      const insertRoom = db.prepare(
        `INSERT INTO rooms (room_number, capacity, monthly_rate_cents, gender)
         VALUES (?, ?, ?, ?)`
      );
      for (let room = 1; room <= 15; room += 1) {
        await insertRoom.run(
          `A-${String(room).padStart(3, "0")}`,
          ROOM_CAPACITY,
          45000,
          room % 2 ? "male" : "female"
        );
      }
    }
    await db.exec("COMMIT");
  } catch (error) {
    await db.exec("ROLLBACK");
    throw error;
  }
}
