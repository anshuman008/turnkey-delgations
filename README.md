# Limit Order Demo

A Next.js application demonstrating secure Solana limit order placement using Turnkey's embedded wallet infrastructure with delegated access policies.

## Overview

This demo showcases how to build a DeFi application where users can:

- Create embedded multi-chain wallets (Solana + EVM) via Turnkey
- Place limit orders with configurable security policies
- Delegate transaction signing to a backend service while maintaining policy-based access controls

The key innovation is using Turnkey's policy engine to allow automated order execution without exposing private keys—the backend can only sign transactions that match user-defined policy conditions.

## Tech Stack

- **Frontend:** Next.js 16, React 19, Tailwind CSS 4
- **Wallet Infrastructure:** Turnkey SDK (embedded wallets, policy engine)
- **Blockchain:** Solana (via @solana/web3.js)
- **Authentication:** Email OTP, Passkeys, Wallet Auth (via Turnkey React Wallet Kit)

## Prerequisites

- Node.js 18+
- A [Turnkey](https://turnkey.com) account with:
  - Organization ID
  - Auth Proxy configured
  - Delegated Access API key pair
- A running Limit Orders API backend (default: `http://localhost:8005`)

## Installation

```bash
# Clone the repository
git clone <repository-url>
cd turnkey-delegation

# Install dependencies
npm install

# Copy environment file and configure
cp .env.example .env.local
```

## Environment Variables

```bash
# Turnkey Configuration (Client-side)
NEXT_PUBLIC_ORGANIZATION_ID=your-organization-id
NEXT_PUBLIC_AUTH_PROXY_CONFIG_ID=your-auth-proxy-config-id
NEXT_PUBLIC_RECIPIENT_ADDRESS=your-recipient-address
NEXT_PUBLIC_DA_PUBLIC_KEY=your-da-public-key

# Turnkey Parent Org API Keys (Server-side)
TURNKEY_ORGANIZATION_ID=your-organization-id
TURNKEY_API_PUBLIC_KEY=your-api-public-key
TURNKEY_API_PRIVATE_KEY=your-api-private-key

# Delegated Access API Keys (P256 keypair)
TURNKEY_DA_PUBLIC_KEY=your-da-public-key
TURNKEY_DA_PRIVATE_KEY=your-da-private-key

# Set after running script 1-create-sub-org
SUB_ORG_ID=
DA_USER_ID=

# Backend API
LIMIT_ORDERS_API_URL=http://localhost:8005
```

## Running the App

```bash
# Development
npm run dev

# Production build
npm run build
npm start
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## CLI Scripts

The `scripts/` directory contains sequential setup scripts for configuring the delegation workflow. Run them in order using `npx tsx`:

### 1. Create Sub-Organization

```bash
npx tsx scripts/1-create-sub-org.ts
```

Creates a sub-org with an End User, a Delegated Access (DA) user with a P256 API key, and wallets (Solana + Ethereum). Outputs `SUB_ORG_ID` and `DA_USER_ID` — add these to your `.env`.

### 2. Add Policy

```bash
npx tsx scripts/2-add-policy.ts <policy-type> [options]
```

Creates a delegation policy restricting what the DA user can sign. Available policy types:

| Type | Usage | Description |
|------|-------|-------------|
| `basic` | `2-add-policy.ts basic` | Unrestricted signing |
| `sol-amount-limit` | `2-add-policy.ts sol-amount-limit 2` | Max SOL per transfer |
| `sol-jupiter` | `2-add-policy.ts sol-jupiter 1` | Jupiter DEX only + amount limit |
| `eth-recipient` | `2-add-policy.ts eth-recipient 0xABC...` | Only send to specific address |
| `eth-value-limit` | `2-add-policy.ts eth-value-limit 1000000000000000000` | Max ETH value (in wei) |

### 3. Remove DA from Root Quorum

```bash
npx tsx scripts/3-remove-da-from-root.ts
```

Removes the DA user from the root quorum so it can **only** act within policy bounds. The End User remains sole root.

### 4. Sign Transaction

```bash
npx tsx scripts/4-sign-tx.ts solana <address> <unsigned-tx-hex>
npx tsx scripts/4-sign-tx.ts ethereum <address> <unsigned-tx-hex>
```

Signs a transaction using DA credentials. Policy enforcement is automatic — signing will fail if the transaction violates any active policy.

### 5. List Policies

```bash
npx tsx scripts/5-list-policies.ts
```

Lists all policies in the sub-org (ID, name, effect, condition, notes).

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Frontend                              │
│  ┌─────────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │   Login     │───▶│   Dashboard  │───▶│  Limit Order  │  │
│  │  (Turnkey)  │    │  (Balances)  │    │    Form       │  │
│  └─────────────┘    └──────────────┘    └───────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    Server Actions                            │
│  ┌───────────────────┐    ┌─────────────────────────────┐  │
│  │ getSolanaBalance  │    │ validateSolanaPolicy        │  │
│  │ executeSolanaTransaction │ limitOrdersApi           │  │
│  └───────────────────┘    └─────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│                    External Services                         │
│  ┌─────────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │   Turnkey   │    │   Solana     │    │ Limit Orders  │  │
│  │    API      │    │    RPC       │    │    API        │  │
│  └─────────────┘    └──────────────┘    └───────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

## How It Works

### 1. User Authentication
Users authenticate via Turnkey's React Wallet Kit using email OTP, passkeys, or external wallets. On first login, a sub-organization is created with both Solana (Ed25519) and Ethereum (secp256k1) wallets.

### 2. Delegated Access Setup
When placing a limit order, the app:
1. Creates/fetches a Delegated Access user (P256 API key)
2. Attaches policies defining what transactions that user can sign

### 3. Policy-Based Signing
Three policy templates are available:

| Policy | Description |
|--------|-------------|
| **Basic** | Allows any transaction (full delegation) |
| **Amount Restricted** | Limits SOL transfer amounts to user-specified maximum |
| **Jupiter Strict** | Only allows Jupiter DEX swaps within amount limits |

Example policy condition:
```
solana.tx.transfers.all(transfer, transfer.amount < 1000000000)
```

### 4. Order Execution Flow
1. User places limit order → stored in backend
2. Backend monitors price feeds
3. When trigger price is reached, backend:
   - Constructs unsigned transaction
   - Signs via Turnkey API (policy checked automatically)
   - Broadcasts to Solana network

The backend can only sign transactions that pass the user's policy conditions.

## Project Structure

```
src/
├── app/
│   ├── page.tsx           # Login page
│   ├── test/page.tsx      # Dashboard with limit order UI
│   ├── providers.tsx      # Turnkey provider configuration
│   ├── layout.tsx         # Root layout
│   └── global.css         # Tailwind styles
└── server/
    ├── getSolanaBalance.ts          # Fetch SOL balance
    ├── executeSolanaTransaction.ts   # Sign + broadcast transactions
    ├── validateSolanaPolicy.ts      # Test policy against unsigned txs
    ├── validatePolicy.ts            # EVM policy validation
    └── limitOrdersApi.ts            # Backend API client
scripts/
├── env.ts                  # Shared env helpers & Turnkey client setup
├── 1-create-sub-org.ts     # Create sub-org with DA user + wallets
├── 2-add-policy.ts         # Add delegation policy
├── 3-remove-da-from-root.ts # Remove DA user from root quorum
├── 4-sign-tx.ts            # Sign transactions via DA credentials
└── 5-list-policies.ts      # List all policies
```

## Supported Chains

The wallet supports multiple chains (UI only—order execution is Solana-focused):

- Solana (limit orders)
- Ethereum, Base, Arbitrum, BSC, Avalanche, Ape Chain, HyperEVM, Monad (balance display)

## Security Model

- **Private keys never leave Turnkey's secure enclaves**
- **Policies are enforced server-side by Turnkey**
- **Backend uses delegated access—cannot bypass policy conditions**
- **Users can revoke delegation at any time**

## License

MIT
