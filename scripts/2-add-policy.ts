/**
 * Adds a delegation policy to a sub-org.
 * Restricts what the DA user can sign.
 *
 * Usage: npx tsx scripts/2-add-policy.ts <policy-type> [options]
 *
 * Policy types:
 *   basic                         - Allow any transaction
 *   sol-amount-limit <max-sol>    - Limit SOL transfers
 *   sol-jupiter <max-sol>         - Jupiter DEX only + amount limit
 *   eth-recipient <address>       - Only send to specific ETH address
 *   eth-value-limit <max-wei>     - Limit ETH transaction value
 *
 * Examples:
 *   npx tsx scripts/2-add-policy.ts basic
 *   npx tsx scripts/2-add-policy.ts sol-amount-limit 2
 *   npx tsx scripts/2-add-policy.ts eth-recipient 0xABC...
 */
import { getTurnkeyClient, getEnv } from "./env";

type Policy = {
  policyName: string;
  effect: "EFFECT_ALLOW" | "EFFECT_DENY";
  consensus: string;
  condition: string;
  notes: string;
};

function buildPolicy(
  daUserId: string,
  type: string,
  arg?: string
): Policy {
  const consensus = `approvers.any(user, user.id == '${daUserId}')`;

  switch (type) {
    case "basic":
      return {
        policyName: "DA - Basic Signing",
        effect: "EFFECT_ALLOW",
        consensus,
        condition: "true",
        notes: "Unrestricted delegated signing",
      };

    case "sol-amount-limit": {
      const maxSol = parseFloat(arg || "1");
      const lamports = Math.floor(maxSol * 1_000_000_000);
      return {
        policyName: `DA - SOL Limit ${maxSol}`,
        effect: "EFFECT_ALLOW",
        consensus,
        condition: `solana.tx.transfers.all(transfer, transfer.amount < ${lamports})`,
        notes: `Max ${maxSol} SOL per transfer`,
      };
    }

    case "sol-jupiter": {
      const maxSol = parseFloat(arg || "1");
      const lamports = Math.floor(maxSol * 1_000_000_000);
      return {
        policyName: `DA - Jupiter Only ${maxSol} SOL`,
        effect: "EFFECT_ALLOW",
        consensus,
        condition: [
          "solana.tx.instructions.count() == 1",
          "solana.tx.instructions.all(i, i.program_key == 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4')",
          `solana.tx.transfers.all(transfer, transfer.amount < ${lamports})`,
        ].join(" && "),
        notes: `Jupiter DEX only, max ${maxSol} SOL`,
      };
    }

    case "eth-recipient": {
      if (!arg) throw new Error("eth-recipient requires an address argument");
      return {
        policyName: `DA - ETH to ${arg.slice(0, 10)}...`,
        effect: "EFFECT_ALLOW",
        consensus,
        condition: `eth.tx.to == '${arg}'`,
        notes: `Only send to ${arg}`,
      };
    }

    case "eth-value-limit": {
      const maxWei = arg || "1000000000000000000"; // 1 ETH default
      return {
        policyName: `DA - ETH Value Limit`,
        effect: "EFFECT_ALLOW",
        consensus,
        condition: `eth.tx.value < ${maxWei}`,
        notes: `Max ${maxWei} wei per transaction`,
      };
    }

    default:
      throw new Error(
        `Unknown policy type: ${type}\nValid: basic, sol-amount-limit, sol-jupiter, eth-recipient, eth-value-limit`
      );
  }
}

async function main() {
  const [, , policyType, ...rest] = process.argv;
  if (!policyType) {
    console.log("Usage: npx tsx scripts/2-add-policy.ts <policy-type> [options]");
    console.log("Run without args to see available types.");
    process.exit(1);
  }

  const subOrgId = getEnv("SUB_ORG_ID");
  const daUserId = getEnv("DA_USER_ID");
  const client = getTurnkeyClient();

  const policy = buildPolicy(daUserId, policyType, rest[0]);

  console.log("Creating policy:");
  console.log("  Name:", policy.policyName);
  console.log("  Effect:", policy.effect);
  console.log("  Condition:", policy.condition || "(none)");
  console.log("  Notes:", policy.notes);

  const result = await client.createPolicy({
    organizationId: subOrgId,
    policyName: policy.policyName,
    policy: {
      effect: policy.effect,
      consensus: policy.consensus,
      condition: policy.condition,
    },
    notes: policy.notes,
  });

  console.log("\nPolicy created!");
  console.log("  Policy ID:", result.policyId);
}

main().catch(console.error);
