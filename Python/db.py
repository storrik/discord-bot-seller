import sqlite3
import time
from typing import Optional, Tuple

def _conn():
    return sqlite3.connect("verify.db")

def init_db():
    with _conn() as con:
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS used_transactions (
              txn_id TEXT PRIMARY KEY,
              discord_user_id TEXT NOT NULL,
              created_at INTEGER NOT NULL
            )
            """
        )

        con.execute(
            """
            CREATE TABLE IF NOT EXISTS verify_panels (
              guild_id TEXT PRIMARY KEY,
              channel_id TEXT NOT NULL,
              message_id TEXT NOT NULL,
              updated_at INTEGER NOT NULL
            )
            """
        )

        con.commit()

def get_txn_owner(txn_id: str) -> Optional[Tuple[str, int]]:
    with _conn() as con:
        cur = con.execute(
            "SELECT discord_user_id, created_at FROM used_transactions WHERE txn_id = ?",
            (txn_id,),
        )
        row = cur.fetchone()
        return (row[0], row[1]) if row else None

def mark_txn_used(txn_id: str, discord_user_id: str) -> bool:
    now = int(time.time())
    try:
        with _conn() as con:
            con.execute(
                "INSERT INTO used_transactions (txn_id, discord_user_id, created_at) VALUES (?, ?, ?)",
                (txn_id, discord_user_id, now),
            )
            con.commit()
        return True
    except sqlite3.IntegrityError:
        return False

def get_panel(guild_id: str) -> Optional[Tuple[str, str]]:
    with _conn() as con:
        cur = con.execute(
            "SELECT channel_id, message_id FROM verify_panels WHERE guild_id = ?",
            (guild_id,),
        )
        row = cur.fetchone()
        return (row[0], row[1]) if row else None

def upsert_panel(guild_id: str, channel_id: str, message_id: str):
    now = int(time.time())
    with _conn() as con:
        con.execute(
            """
            INSERT INTO verify_panels (guild_id, channel_id, message_id, updated_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(guild_id) DO UPDATE SET
              channel_id = excluded.channel_id,
              message_id = excluded.message_id,
              updated_at = excluded.updated_at
            """
            ,
            (guild_id, channel_id, message_id, now),
        )
        con.commit()
