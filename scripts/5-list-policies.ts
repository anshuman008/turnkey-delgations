/**
 * Lists all policies in a sub-org.
 *
 * Usage: npx tsx scripts/5-list-policies.ts
 */
import { getTurnkeyClient, getEnv } from "./env";

async function main() {
  const subOrgId = getEnv("SUB_ORG_ID");
  const client = getTurnkeyClient();

  const { policies } = await client.getPolicies({ organizationId: subOrgId });

  if (policies.length === 0) {
    console.log("No policies found in sub-org:", subOrgId);
    return;
  }

  console.log(`Found ${policies.length} policies:\n`);
  for (const p of policies) {
    console.log(`  [${p.policyId}]`);
    console.log(`    Name:      ${p.policyName}`);
    console.log(`    Effect:    ${p.effect}`);
    console.log(`    Consensus: ${p.consensus}`);
    console.log(`    Condition: ${p.condition}`);
    console.log(`    Notes:     ${p.notes || "(none)"}`);
    console.log();
  }
}

main().catch(console.error);
