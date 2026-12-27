import { randomUUID } from "node:crypto";

export async function withTransaction(pool, operation) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await operation(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function insertRecordActivity(connection, { recordId, module, action, actorId, actorName, changes }) {
  await connection.execute(
    "INSERT INTO ats_record_activity (id, record_id, module, action, actor_id, actor_name, changes) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [randomUUID(), recordId, module, action, actorId, actorName, JSON.stringify(changes)],
  );
}
