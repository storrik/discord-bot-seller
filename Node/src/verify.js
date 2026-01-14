import "dotenv/config";
import Storrik from "storrik";
import { getTxnOwner, markTxnUsed } from "./db.js";

const STORRIK_PUBLISHABLE_KEY = (process.env.STORRIK_API_KEY || "").trim();

const storrik = new Storrik({
  publishableKey: STORRIK_PUBLISHABLE_KEY,
});

export async function verifyTransaction(txnId, discordUserId) {
  const existing = await getTxnOwner(txnId);
  if (existing) {
    const [ownerId] = existing;
    if (ownerId === String(discordUserId)) {
      return [false, "You already verified with this transaction."];
    }
    return [false, "This transaction has already been used by another user."];
  }

  if (!STORRIK_PUBLISHABLE_KEY) {
    return [false, "API Key is not configured."];
  }

  let response;
  try {
    response = await storrik.payments.transactions.client(txnId);
  } catch {
    return [false, "Could not reach backend server. Try again."];
  }

  if (!response || !response.ok) {
    return [false, "Transaction not found."];
  }

  const tx = response.transaction || {};

  if (tx.status !== "succeeded") {
    return [false, "Transaction is not completed."];
  }

  const inserted = await markTxnUsed(txnId, String(discordUserId));
  if (!inserted) {
    return [false, "This transaction was just used. Try a different one."];
  }

  return [true, tx];
}
