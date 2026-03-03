# scripts/

CLI scripts for setting up the Turnkey delegation workflow. Run sequentially with `npx tsx`.

## Files

| File | What | When to read |
|------|------|--------------|
| `env.ts` | Shared helpers: `getEnv()`, `getTurnkeyClient()`, `getDaClient()` | Adding new scripts, changing Turnkey client config |
| `1-create-sub-org.ts` | Creates sub-org with End User, DA user, and wallets | Modifying sub-org setup, changing wallet config |
| `2-add-policy.ts` | Adds delegation policies (basic, sol-limit, jupiter, eth-recipient, eth-value) | Adding new policy types, changing policy conditions |
| `3-remove-da-from-root.ts` | Removes DA user from root quorum for security | Changing quorum logic |
| `4-sign-tx.ts` | Signs Solana/Ethereum transactions via DA credentials | Debugging signing, adding chain support |
| `5-list-policies.ts` | Lists all policies in a sub-org | Changing policy display format |
