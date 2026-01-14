import requests
import os
from db import get_txn_owner, mark_txn_used
from dotenv import load_dotenv

load_dotenv()

STORRIK_API_KEY = (os.getenv("STORRIK_API_KEY") or "").strip()

def verify_transaction(txn_id: str, discord_user_id: str):
    existing = get_txn_owner(txn_id)
    if existing:
        owner_id, _ = existing
        if owner_id == str(discord_user_id):
            return False, "You already verified with this transaction."
        return False, "This transaction has already been used by another user."

    if not STORRIK_API_KEY:
        return False, "API Key is not configured."

    url = f"https://api.storrik.com/v1/payments/transactions/{txn_id}/client"

    try:
        res = requests.get(
            url,
            headers={
                "Authorization": f"Bearer {STORRIK_API_KEY}",
                "Accept": "application/json",
            },
            timeout=10,
        )
    except Exception:
        return False, "Could not reach backend server. Try again."

    if res.status_code != 200:
        return False, "Invalid transaction ID."

    try:
        data = res.json()
    except Exception:
        return False, "Backend server returned an invalid response."

    if not data.get("ok"):
        return False, "Transaction not found."

    tx = data.get("transaction") or {}

    if tx.get("status") != "succeeded":
        return False, "Transaction is not completed."

    inserted = mark_txn_used(txn_id, str(discord_user_id))
    if not inserted:
        return False, "This transaction was just used. Try a different one."

    return True, tx