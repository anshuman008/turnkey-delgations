"use server";

import { Connection, PublicKey, LAMPORTS_PER_SOL, clusterApiUrl } from "@solana/web3.js";

/**
 * Get the SOL balance for a Solana address
 * @param address Solana wallet address
 * @param rpcUrl Solana RPC URL (defaults to devnet)
 */
export async function getSolanaBalance(
    address: string,
    rpcUrl: string = "https://api.mainnet-beta.solana.com",
) {
    try {
        const connection = new Connection(clusterApiUrl("mainnet-beta"), "confirmed");
        const publicKey = new PublicKey(address);
        
        const lamports = await connection.getBalance(publicKey);
        const sol = lamports / LAMPORTS_PER_SOL;
        
        return {
            success: true,
            balance: {
                lamports,
                sol,
            },
            error: null,
        };
    } catch (e: any) {
        return {
            success: false,
            balance: null,
            error: e?.message ?? "Failed to fetch balance",
        };
    }
}
