/**
 * Removes the DA user from the root quorum.
 * After this, the DA user can ONLY act within policy bounds.
 * The end user remains the sole root.
 *
 * Usage: npx tsx scripts/3-remove-da-from-root.ts
 */
import { getTurnkeyClient, getEnv } from "./env";

async function main() {
  const subOrgId = getEnv("SUB_ORG_ID");
  const daUserId = getEnv("DA_USER_ID");
  const client = getTurnkeyClient();

  // Get all users in the sub-org to find the end user
  const { users } = await client.getUsers({ organizationId: subOrgId });

  const endUser = users.find((u) => u.userId !== daUserId);
  if (!endUser) {
    throw new Error("Could not find the end user (non-DA user) in sub-org");
  }

  console.log("Updating root quorum...");
  console.log("  Keeping:", endUser.userName, `(${endUser.userId})`);
  console.log("  Removing:", daUserId, "(DA user)");

  await client.updateRootQuorum({
    organizationId: subOrgId,
    threshold: 1,
    userIds: [endUser.userId], // Only the end user remains root
  });

  console.log("\nDone! DA user is now restricted to policy-only access.");
}

main().catch(console.error);
