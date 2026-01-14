import sqlite3 from "sqlite3";

const db = new sqlite3.Database("verify.db");

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err);
      else resolve(this);
    });
  });
}

function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) reject(err);
      else resolve(row || null);
    });
  });
}

export async function initDb() {
  await run(`
    CREATE TABLE IF NOT EXISTS used_transactions (
      txn_id TEXT PRIMARY KEY,
      discord_user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS verify_panels (
      guild_id TEXT PRIMARY KEY,
      channel_id TEXT NOT NULL,
      message_id TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
}

export async function getTxnOwner(txnId) {
  const row = await get(
    "SELECT discord_user_id, created_at FROM used_transactions WHERE txn_id = ?",
    [txnId]
  );

  if (!row) return null;
  return [String(row.discord_user_id), Number(row.created_at)];
}

export async function markTxnUsed(txnId, discordUserId) {
  const now = Math.floor(Date.now() / 1000);

  try {
    await run(
      "INSERT INTO used_transactions (txn_id, discord_user_id, created_at) VALUES (?, ?, ?)",
      [txnId, String(discordUserId), now]
    );
    return true;
  } catch (e) {
    if (String(e?.message || "").toLowerCase().includes("constraint")) return false;
    return false;
  }
}

export async function getPanel(guildId) {
  const row = await get(
    "SELECT channel_id, message_id FROM verify_panels WHERE guild_id = ?",
    [String(guildId)]
  );

  if (!row) return null;
  return [String(row.channel_id), String(row.message_id)];
}

export async function upsertPanel(guildId, channelId, messageId) {
  const now = Math.floor(Date.now() / 1000);

  await run(
    `
    INSERT INTO verify_panels (guild_id, channel_id, message_id, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(guild_id) DO UPDATE SET
      channel_id = excluded.channel_id,
      message_id = excluded.message_id,
      updated_at = excluded.updated_at
    `,
    [String(guildId), String(channelId), String(messageId), now]
  );
}
