/**
 * Signs a transaction using the DA credentials.
 * Policy enforcement happens automatically at signing time.
 *
 * Usage:
 *   npx tsx scripts/4-sign-tx.ts solana <address> <unsigned-tx-hex>
 *   npx tsx scripts/4-sign-tx.ts ethereum <address> <unsigned-tx-hex>
 */
import { getDaClient, getEnv } from "./env";

async function main() {
  const [, , chain, address, unsignedTx] = process.argv;

  if (!chain || !address || !unsignedTx) {
    console.log("Usage: npx tsx scripts/4-sign-tx.ts <solana|ethereum> <address> <unsigned-tx-hex>");
    process.exit(1);
  }

  const subOrgId = getEnv("SUB_ORG_ID");
  const daClient = getDaClient(subOrgId);

  const txType =
    chain === "solana"
      ? "TRANSACTION_TYPE_SOLANA"
      : "TRANSACTION_TYPE_ETHEREUM";

  console.log(`Signing ${chain} transaction...`);
  console.log("  Address:", address);
  console.log("  Tx (first 40 chars):", unsignedTx.slice(0, 40) + "...");

  const result = await daClient.signTransaction({
    signWith: address,
    type: txType,
    unsignedTransaction: unsignedTx,
  });

  console.log("\nSigned!");
  console.log("  Signed Tx:", result.signedTransaction?.slice(0, 60) + "...");
}

main().catch(console.error);
