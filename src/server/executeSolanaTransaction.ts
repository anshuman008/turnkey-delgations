"use server";

import { Turnkey } from "@turnkey/sdk-server";
import { Connection } from "@solana/web3.js";

/**
 * Execute a real Solana transaction on devnet.
 * @param subOrgId             sub-organization ID to scope requests
 * @param signWithAddress      suborg Solana wallet address (the signer)
 * @param unsignedTxHex        unsigned transaction as hex string (no 0x prefix)
 * @param rpcUrl               Solana RPC URL (defaults to devnet)
 */
export async function executeSolanaTransaction(
    subOrgId: string,
    signWithAddress: string,
    unsignedTxHex: string,
    rpcUrl: string = "https://api.devnet.solana.com",
) {


    console.log("Executing transaction for subOrgId: ", subOrgId);
    console.log("Executing transaction for signWithAddress: ", signWithAddress);
    console.log("Executing transaction for unsignedTxHex: ", unsignedTxHex);
    console.log("Executing transaction for rpcUrl: ", rpcUrl);
    
    const turnkeyClient = new Turnkey({
        apiBaseUrl: "https://api.turnkey.com",
        apiPrivateKey: process.env.TURNKEY_DA_PRIVATE_KEY!,
        apiPublicKey: process.env.TURNKEY_DA_PUBLIC_KEY!,
        defaultOrganizationId: subOrgId,
    }).apiClient();

    try {
        // 1. Sign the transaction with Turnkey (policy check happens here)
        const { signedTransaction } = await turnkeyClient.signTransaction({
            signWith: signWithAddress,
            type: "TRANSACTION_TYPE_SOLANA",
            unsignedTransaction: unsignedTxHex,
        });

        if (!signedTransaction) {
            throw new Error("Failed to sign transaction");
        }

        // 2. Connect to Solana devnet
        const connection = new Connection(rpcUrl, "confirmed");

        // 3. Convert signed hex back to buffer
        const signedBuffer = Buffer.from(signedTransaction, "hex");

        // 4. Broadcast the transaction to the network
        const signature = await connection.sendRawTransaction(signedBuffer, {
            skipPreflight: false,
            preflightCommitment: "confirmed",
        });

        // 5. Wait for confirmation
        const confirmation = await connection.confirmTransaction(
            signature,
            "confirmed",
        );

        return {
            success: true,
            signature,
            confirmation,
            explorerUrl: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
            error: null,
        };
    } catch (e: any) {
        return {
            success: false,
            signature: null,
            confirmation: null,
            explorerUrl: null,
            error: e?.message ?? "Unknown error during transaction execution",
        };
    }
}
