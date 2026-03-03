/**
 * Creates a sub-organization with:
 * - An end user (root)
 * - A delegated access user (with P256 API key)
 * - A Solana + Ethereum wallet
 *
 * Usage: npx tsx scripts/1-create-sub-org.ts
 */
import { getTurnkeyClient, getEnv } from "./env";

async function main() {
  const client = getTurnkeyClient();
  const daPublicKey = getEnv("TURNKEY_DA_PUBLIC_KEY");

  const subOrg = await client.createSubOrganization({
    organizationId: getEnv("TURNKEY_ORGANIZATION_ID"),
    subOrganizationName: `Sub-Org-${Date.now()}`,
    rootUsers: [
      {
        userName: "End User",
        apiKeys: [],
        authenticators: [],
        oauthProviders: [],
      },
      {
        userName: "Delegated Access",
        apiKeys: [
          {
            apiKeyName: "DA API Key",
            publicKey: daPublicKey,
            curveType: "API_KEY_CURVE_P256",
          },
        ],
        authenticators: [],
        oauthProviders: [],
      },
    ],
    rootQuorumThreshold: 1,
    wallet: {
      walletName: `Wallet-${Date.now()}`,
      accounts: [
        {
          curve: "CURVE_SECP256K1",
          pathFormat: "PATH_FORMAT_BIP32",
          path: "m/44'/60'/0'/0/0",
          addressFormat: "ADDRESS_FORMAT_ETHEREUM",
        },
        {
          curve: "CURVE_ED25519",
          pathFormat: "PATH_FORMAT_BIP32",
          path: "m/44'/501'/0'/0'",
          addressFormat: "ADDRESS_FORMAT_SOLANA",
        },
      ],
    },
  });

  console.log("Sub-org created!");
  console.log("  Sub-Org ID:", subOrg.subOrganizationId);
  console.log("  Wallet ID:", subOrg.wallet?.walletId);

  const users = subOrg.rootUsers || [];
  for (const user of users) {
    console.log(`  User: ${user.userName} (${user.userId})`);
  }

  const accounts = subOrg.wallet?.addresses || [];
  for (const acc of accounts) {
    console.log(`  Address: ${acc.address} (${acc.format})`);
  }

  // Save these for the next scripts
  console.log("\n--- Copy these for .env ---");
  console.log(`SUB_ORG_ID=${subOrg.subOrganizationId}`);

  const daUser = users.find((u) => u.userName === "Delegated Access");
  if (daUser) {
    console.log(`DA_USER_ID=${daUser.userId}`);
  }
}

main().catch(console.error);
