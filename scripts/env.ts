import dotenv from "dotenv";
dotenv.config();

export function getEnv(key: string): string {
  const val = process.env[key];
  if (!val) throw new Error(`Missing env var: ${key}`);
  return val;
}

export function getTurnkeyClient() {
  const { Turnkey } = require("@turnkey/sdk-server") as typeof import("@turnkey/sdk-server");

  return new Turnkey({
    apiBaseUrl: "https://api.turnkey.com",
    apiPrivateKey: getEnv("TURNKEY_API_PRIVATE_KEY"),
    apiPublicKey: getEnv("TURNKEY_API_PUBLIC_KEY"),
    defaultOrganizationId: getEnv("TURNKEY_ORGANIZATION_ID"),
  }).apiClient();
}

export function getDaClient(subOrgId: string) {
  const { Turnkey } = require("@turnkey/sdk-server") as typeof import("@turnkey/sdk-server");

  return new Turnkey({
    apiBaseUrl: "https://api.turnkey.com",
    apiPrivateKey: getEnv("TURNKEY_DA_PRIVATE_KEY"),
    apiPublicKey: getEnv("TURNKEY_DA_PUBLIC_KEY"),
    defaultOrganizationId: subOrgId,
  }).apiClient();
}
