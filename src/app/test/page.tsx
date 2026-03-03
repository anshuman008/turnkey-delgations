"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
    useTurnkey,
    AuthState,
    WalletSource,
} from "@turnkey/react-wallet-kit";
import { getSolanaBalance } from "@/server/getSolanaBalance";
import { registerUser, createLimitOrder } from "@/server/limitOrdersApi";

// Common Solana token mints
const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const SOL_MINT = "So11111111111111111111111111111111111111112";

type ChainOption = {
    id: string;
    label: string;
    isEVM: boolean;
};

const CHAINS: ChainOption[] = [
    { id: "Solana", label: "Solana", isEVM: false },
    { id: "Ethereum", label: "Ethereum", isEVM: true },
    { id: "ApeChain", label: "Ape Chain", isEVM: true },
    { id: "BSC", label: "BSC", isEVM: true },
    { id: "Avalanche", label: "Avalanche", isEVM: true },
    { id: "Base", label: "Base", isEVM: true },
    { id: "Arbitrum", label: "Arbitrum", isEVM: true },
    { id: "HyperEVM", label: "HyperEVM", isEVM: true },
    { id: "Monad", label: "Monad", isEVM: true },
];

export default function SolanaDashboard() {
    const {
        authState,
        logout,
        fetchOrCreateP256ApiKeyUser,
        fetchOrCreatePolicies,
        wallets,
        session,
        handleExportWallet,
    } = useTurnkey();

    const router = useRouter();

    // Setup state (hidden from UI, used in background)
    const [daUser, setDaUser] = useState<any | null>(null);
    const daPublicKey = process.env.NEXT_PUBLIC_DA_PUBLIC_KEY || "";

    // Wallet UI State
    const [selectedChain, setSelectedChain] = useState<ChainOption>(CHAINS[0]);
    const [isChainDropdownOpen, setIsChainDropdownOpen] = useState(false);
    const [balance, setBalance] = useState<string>("0.0000");
    const [balanceLoading, setBalanceLoading] = useState(false);
    const [copied, setCopied] = useState(false);

    // Private Key Export State
    const [keyLoading, setKeyLoading] = useState(false);

    // Policy Options
    type PolicyOption = {
        id: string;
        name: string;
        description: string;
        getCondition: (amount: string, userId: string) => string;
        getNotes: (amount: string, limitPrice: string) => string;
    };

    const POLICIES: PolicyOption[] = [
        {
            id: "basic",
            name: "Basic Limit Order",
            description: "Allows any transaction to be signed by the delegated user",
            getCondition: () => "true",
            getNotes: (amount, limitPrice) => `Limit Order: Buy ${amount} SOL at ${limitPrice} USDC`,
        },
        {
            id: "amount_restricted",
            name: "Amount Restricted",
            description: "Limits transaction amount to your specified SOL amount",
            getCondition: (amount) => {
                const lamports = parseFloat(amount || "1") * 1_000_000_000;
                return `solana.tx.transfers.all(transfer, transfer.amount < ${Math.floor(lamports)})`;
            },
            getNotes: (amount, limitPrice) => `Limit Order: Buy ${amount} SOL at ${limitPrice} USDC - Max ${amount} SOL`,
        },
        {
            id: "jupiter_strict",
            name: "Strict Jupiter Only",
            description: "Only allows Jupiter DEX transactions with your amount limit",
            getCondition: (amount) => {
                const lamports = parseFloat(amount || "1") * 1_000_000_000;
                return `solana.tx.instructions.count() == 1 && solana.tx.instructions.all(i, i.program_key == 'JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4') && solana.tx.transfers.all(transfer, transfer.amount < ${Math.floor(lamports)})`;
            },
            getNotes: (amount, limitPrice) => `Strict Jupiter Limit Order: Buy ${amount} SOL at ${limitPrice} USDC - Jupiter only + amount limit`,
        },
    ];

    // Limit Order State
    const [limitPrice, setLimitPrice] = useState("");
    const [amount, setAmount] = useState("");
    const [selectedPolicies, setSelectedPolicies] = useState<string[]>(["basic"]);
    const [orderStatus, setOrderStatus] = useState<"idle" | "registering" | "creating_user" | "creating_policy" | "placing_order" | "success" | "error">("idle");
    const [statusMessage, setStatusMessage] = useState("");
    const [apiToken, setApiToken] = useState<string | null>(null);

    // Load stored token for current session
    useEffect(() => {
        if (!session?.organizationId) {
            setApiToken(null);
            return;
        }
        const tokenKey = `limit_orders_token_${session.organizationId}`;
        const storedToken = localStorage.getItem(tokenKey);
        setApiToken(storedToken);
    }, [session?.organizationId]);

    useEffect(() => {
        if (authState === AuthState.Unauthenticated) {
            router.replace("/");
        }
    }, [authState, router]);

    // --- Helpers for Wallet Address ---
    const activeWallet = useMemo(() => {
        return wallets?.find(w => w.source === WalletSource.Embedded);
    }, [wallets]);

    const currentAddress = useMemo(() => {
        if (!activeWallet?.accounts) return "";
        if (selectedChain.id === "Solana") {
            const acc = activeWallet.accounts.find(
                a => a.addressFormat === "ADDRESS_FORMAT_SOLANA" || a.curve === "CURVE_ED25519"
            );
            return acc?.address || "";
        }
        if (selectedChain.isEVM) {
            const acc = activeWallet.accounts.find(
                a => a.addressFormat === "ADDRESS_FORMAT_ETHEREUM" || a.curve === "CURVE_SECP256K1"
            );
            return acc?.address || "";
        }
        return "";
    }, [activeWallet, selectedChain]);

    const truncateAddress = (addr: string) => {
        if (!addr) return "No Address";
        return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
    };

    const copyToClipboard = () => {
        if (!currentAddress) return;
        navigator.clipboard.writeText(currentAddress);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleRevealKey = async () => {
        if (!activeWallet?.walletId) return;

        setKeyLoading(true);
        try {
            await handleExportWallet({ walletId: activeWallet.walletId });
        } catch (err) {
            console.error("Export error:", err);
        } finally {
            setKeyLoading(false);
        }
    };

    // --- Balance Fetching ---
    useEffect(() => {
        const fetchBal = async () => {
            if (!currentAddress) {
                setBalance("0.0000");
                return;
            }
            setBalanceLoading(true);
            try {
                if (selectedChain.id === "Solana") {
                    const res = await getSolanaBalance(currentAddress, "https://api.devnet.solana.com");
                    if (res.success && res.balance) {
                        setBalance(res.balance.sol.toFixed(4));
                    } else {
                        setBalance("0.0000");
                    }
                } else {
                    setBalance("0.0000");
                }
            } catch {
                setBalance("0.0000");
            } finally {
                setBalanceLoading(false);
            }
        };
        fetchBal();
    }, [currentAddress, selectedChain]);

    // --- Limit Order / DA Logic ---

    // 1. Ensure DA User exists
    const ensureDaUser = async () => {
        if (daUser) return daUser;

        const isHexCompressedPubKey = (key: string) => /^[0-9a-fA-F]{66}$/.test(key.trim());
        if (!isHexCompressedPubKey(daPublicKey)) {
            throw new Error("Invalid DA Public Key configuration.");
        }

        const res = await fetchOrCreateP256ApiKeyUser({
            publicKey: daPublicKey,
            createParams: {
                userName: "Delegated Access",
                apiKeyName: "Delegated User API Key",
            },
        });
        setDaUser(res);
        return res;
    };

    // 2. Submit Policy for the order
    const submitOrderPolicy = async (user: any) => {
        const template = selectedPolicies.map(policyId => {
            const policy = POLICIES.find(p => p.id === policyId);
            if (!policy) return null;

            return {
                policyName: `${policy.name} - ${Date.now()}`,
                effect: "EFFECT_ALLOW" as const,
                consensus: `approvers.any(user, user.id == '${user.userId}')`,
                condition: policy.getCondition(amount, user.userId),
                notes: policy.getNotes(amount, limitPrice),
            };
        }).filter((p): p is NonNullable<typeof p> => p !== null);

        await fetchOrCreatePolicies({ policies: template });
    };

    const registerWithBackend = useCallback(async (): Promise<string> => {
        if (!currentAddress || !session?.organizationId) {
            throw new Error("Wallet not connected");
        }

        const tokenKey = `limit_orders_token_${session.organizationId}`;

        // Return existing token if available
        if (apiToken) return apiToken;

        // Check localStorage for existing token for this session
        const storedToken = localStorage.getItem(tokenKey);
        if (storedToken) {
            setApiToken(storedToken);
            return storedToken;
        }

        const result = await registerUser({
            userId: session.organizationId,
            walletAddress: currentAddress,
            subOrganizationId: session.organizationId,
        });

        if (!result.success || !result.token) {
            if (result.error?.includes("already registered")) {
                throw new Error("Wallet already registered but token not found. Please contact support.");
            }
            throw new Error(result.error || "Failed to register with backend");
        }

        // Save token to localStorage with session-specific key
        localStorage.setItem(tokenKey, result.token);
        setApiToken(result.token);
        return result.token;
    }, [apiToken, currentAddress, session?.organizationId]);

    const handlePlaceOrder = async () => {
        if (!amount || !limitPrice) {
            setStatusMessage("Please enter both price and amount.");
            setOrderStatus("error");
            return;
        }

        if (selectedPolicies.length === 0) {
            setStatusMessage("Please select at least one policy to delegate.");
            setOrderStatus("error");
            return;
        }

        if (!currentAddress) {
            setStatusMessage("Wallet not connected.");
            setOrderStatus("error");
            return;
        }

        try {
            // Step 1: Register with backend API
            setOrderStatus("registering");
            setStatusMessage("Connecting to order service...");
            const token = await registerWithBackend();

            // Step 2: Get/Create Turnkey DA User
            setOrderStatus("creating_user");
            setStatusMessage("Initializing secure environment...");
            const daUserResult = await ensureDaUser();

            // Step 3: Create Policy for delegated signing
            setOrderStatus("creating_policy");
            setStatusMessage("Securing order permissions...");
            await submitOrderPolicy(daUserResult);

            // Step 4: Place order via backend API
            setOrderStatus("placing_order");
            setStatusMessage("Placing limit order...");

            const inputAmount = parseFloat(amount) * 1_000_000; // USDC has 6 decimals
            const triggerPrice = parseFloat(limitPrice);

            const orderResult = await createLimitOrder(token, {
                inputMint: USDC_MINT,
                outputMint: SOL_MINT,
                inputAmount,
                triggerPrice,
                side: "buy",
            });

            if (!orderResult.success) {
                throw new Error(orderResult.error || "Failed to place order");
            }

            setOrderStatus("success");
            setStatusMessage(`Order placed! ID: ${orderResult.order?.id.slice(0, 8)}...`);

            // Reset form after delay
            setTimeout(() => {
                setOrderStatus("idle");
                setStatusMessage("");
                setAmount("");
                setLimitPrice("");
                setSelectedPolicies(["basic"]);
            }, 3000);

        } catch (e: unknown) {
            console.error(e);
            setOrderStatus("error");
            const message = e instanceof Error ? e.message : "Failed to place order.";
            setStatusMessage(message);
        }
    };


    if (authState !== AuthState.Authenticated) {
        return <p className="text-white p-6">Loading...</p>;
    }

    return (
        <main className="relative min-h-screen p-4 sm:p-6 bg-[#0a0a0a] text-white font-sans">
            {/* Top Right: Disconnect */}
            <div className="absolute top-4 right-4 z-10">
                <button
                    onClick={async () => {
                        await logout();
                        router.push("/");
                    }}
                    className="text-gray-400 hover:text-white text-sm font-medium transition-colors"
                >
                    Disconnect
                </button>
            </div>

            <div className="mt-8 mx-auto max-w-xl space-y-6">

                {/* --- Wallet Info Card --- */}
                <div className="bg-[#1c1c1c] rounded-2xl p-5 border border-gray-800 shadow-xl relative overflow-visible">

                    {/* Header Row: Title + Chain Selector */}
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-white font-semibold text-lg">My Balance</h2>

                        {/* Chain Dropdown */}
                        <div className="relative">
                            <button
                                onClick={() => setIsChainDropdownOpen(!isChainDropdownOpen)}
                                className="flex items-center gap-2 bg-[#2a2a2a] hover:bg-[#333] transition-colors rounded-full px-3 py-1.5 text-sm font-medium text-white border border-gray-700"
                            >
                                <span className={selectedChain.id === "Solana" ? "text-emerald-400" : "text-blue-400"}>
                                    ●
                                </span>
                                {selectedChain.id}
                                <svg
                                    className={`w-4 h-4 text-gray-400 transition-transform ${isChainDropdownOpen ? "rotate-180" : ""}`}
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                >
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                                </svg>
                            </button>

                            {/* Dropdown Menu */}
                            {isChainDropdownOpen && (
                                <div className="absolute right-0 top-full mt-2 w-48 bg-[#2a2a2a] border border-gray-700 rounded-xl shadow-2xl z-50 py-1 overflow-hidden">
                                    <div className="max-h-60 overflow-y-auto">
                                        {CHAINS.map(chain => (
                                            <button
                                                key={chain.id}
                                                onClick={() => {
                                                    setSelectedChain(chain);
                                                    setIsChainDropdownOpen(false);
                                                }}
                                                className="w-full text-left px-4 py-2 text-sm text-gray-300 hover:bg-[#3a3a3a] hover:text-white flex items-center gap-2"
                                            >
                                                <span className={chain.id === "Solana" ? "text-emerald-400" : "text-blue-400"}>
                                                    {chain.id === selectedChain.id ? "●" : "○"}
                                                </span>
                                                {chain.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Address Row */}
                    <div className="flex items-center gap-2 mb-2 text-gray-400 text-sm">
                        <span className="font-mono">{truncateAddress(currentAddress)}</span>
                        <button
                            onClick={copyToClipboard}
                            className="hover:text-white transition-colors"
                            title="Copy Address"
                        >
                            {copied ? (
                                <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                            ) : (
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                                </svg>
                            )}
                        </button>
                    </div>

                    {/* Sub-Organization ID Row */}
                    {session?.organizationId && (
                        <div className="flex items-center gap-2 mb-4 text-gray-500 text-xs">
                            <span className="text-gray-600">Sub-Org:</span>
                            <span className="font-mono">{truncateAddress(session.organizationId)}</span>
                        </div>
                    )}

                    {/* Reveal Private Key Button */}
                    <button
                        onClick={handleRevealKey}
                        disabled={keyLoading || !activeWallet?.walletId}
                        className="mb-4 flex items-center gap-2 text-xs text-yellow-500 hover:text-yellow-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {keyLoading ? (
                            <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                            </svg>
                        ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                        )}
                        {keyLoading ? "Exporting..." : "Reveal Recovery Phrase"}
                    </button>

                    {/* Balance Display */}
                    <div className="flex items-center gap-2 mb-6">
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center text-xs font-bold text-white">
                            {selectedChain.id[0]}
                        </div>
                        <div className="text-3xl font-bold text-white tracking-tight">
                            {balanceLoading ? (
                                <span className="animate-pulse text-gray-500">Loading...</span>
                            ) : (
                                <span>{balance} <span className="text-lg text-gray-400 font-normal">{selectedChain.id === 'Solana' ? 'SOL' : 'ETH'}</span></span>
                            )}
                        </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="grid grid-cols-2 gap-3 mb-3">
                        <button className="bg-[#2a2a2a] hover:bg-[#333] transition-colors text-white py-2.5 rounded-lg text-sm font-medium border border-gray-700">
                            Bridge
                        </button>
                        <button className="bg-[#2a2a2a] hover:bg-[#333] transition-colors text-white py-2.5 rounded-lg text-sm font-medium border border-gray-700">
                            Withdraw
                        </button>
                    </div>
                </div>


                {/* --- Limit Order Card --- */}
                <div className="bg-[#1c1c1c] rounded-2xl p-6 border border-gray-800 shadow-xl">
                    <h3 className="text-white font-semibold text-lg mb-5 flex items-center gap-2">
                        <svg className="w-5 h-5 text-purple-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                        </svg>
                        Limit Order
                    </h3>

                    <div className="space-y-4">
                        {/* Price Input */}
                        <div>
                            <label className="block text-xs font-medium text-gray-500 mb-1.5 ml-1">Limit Price (USDC)</label>
                            <div className="relative">
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={limitPrice}
                                    onChange={(e) => setLimitPrice(e.target.value)}
                                    className="w-full bg-[#2a2a2a] border border-gray-700 text-white rounded-xl p-3 pr-16 focus:ring-2 focus:ring-purple-500/50 focus:border-transparent outline-none transition-all font-mono"
                                />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">USDC</span>
                            </div>
                        </div>

                        {/* Amount Input */}
                        <div className="pb-2">
                            <label className="block text-xs font-medium text-gray-500 mb-1.5 ml-1">Amount ({selectedChain.id === 'Solana' ? 'SOL' : 'ETH'})</label>
                            <div className="relative">
                                <input
                                    type="text"
                                    inputMode="decimal"
                                    placeholder="0.00"
                                    value={amount}
                                    onChange={(e) => setAmount(e.target.value)}
                                    className="w-full bg-[#2a2a2a] border border-gray-700 text-white rounded-xl p-3 pr-16 focus:ring-2 focus:ring-purple-500/50 focus:border-transparent outline-none transition-all font-mono"
                                />
                                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">
                                    {selectedChain.id === 'Solana' ? 'SOL' : 'ETH'}
                                </span>
                            </div>
                        </div>

                        {/* Policy Selection */}
                        <div className="pt-2">
                            <label className="block text-xs font-medium text-gray-500 mb-3 ml-1">Select Delegation Policies</label>
                            <div className="space-y-2">
                                {POLICIES.map(policy => {
                                    const isSelected = selectedPolicies.includes(policy.id);
                                    const togglePolicy = () => {
                                        if (isSelected) {
                                            setSelectedPolicies(prev => prev.filter(id => id !== policy.id));
                                        } else {
                                            setSelectedPolicies(prev => [...prev, policy.id]);
                                        }
                                    };

                                    // Show dynamic amount for policies that use it
                                    const showDynamicAmount = (policy.id === 'amount_restricted' || policy.id === 'jupiter_strict') && amount;
                                    const displayAmount = amount || '1';

                                    return (
                                        <button
                                            key={policy.id}
                                            onClick={togglePolicy}
                                            className={`w-full p-3 rounded-xl border transition-all text-left ${isSelected
                                                ? 'bg-purple-500/10 border-purple-500/50 text-white'
                                                : 'bg-[#2a2a2a] border-gray-700 text-gray-400 hover:border-gray-600'
                                                }`}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${isSelected
                                                    ? 'bg-purple-500 border-purple-500'
                                                    : 'border-gray-600'
                                                    }`}>
                                                    {isSelected && (
                                                        <svg className="w-3 h-3 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                                        </svg>
                                                    )}
                                                </div>
                                                <div className="flex-1">
                                                    <div className="font-medium text-sm">
                                                        {policy.name}
                                                        {showDynamicAmount && (
                                                            <span className="ml-2 text-xs text-purple-400 font-normal">
                                                                (Max: {displayAmount} SOL)
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="text-xs text-gray-500 mt-0.5">{policy.description}</div>
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                            {selectedPolicies.length === 0 && (
                                <p className="text-xs text-yellow-500 mt-2 ml-1">⚠ Please select at least one policy</p>
                            )}
                        </div>

                        {/* Status Message Area */}
                        {statusMessage && (
                            <div className={`p-3 rounded-lg text-xs font-medium flex items-center gap-2 ${orderStatus === 'error' ? 'bg-red-500/10 text-red-400 border border-red-500/20' :
                                orderStatus === 'success' ? 'bg-green-500/10 text-green-400 border border-green-500/20' :
                                    'bg-blue-500/10 text-blue-400 border border-blue-500/20'
                                }`}>
                                {(orderStatus === 'registering' || orderStatus === 'creating_user' || orderStatus === 'creating_policy' || orderStatus === 'placing_order') && (
                                    <svg className="animate-spin h-3 w-3" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                )}
                                {statusMessage}
                            </div>
                        )}

                        <button
                            onClick={handlePlaceOrder}
                            disabled={orderStatus !== 'idle'}
                            className={`w-full py-3.5 rounded-xl text-sm font-bold shadow-lg shadow-purple-900/20 transition-all transform active:scale-[0.98] ${orderStatus === 'idle'
                                ? 'bg-[#a855f7] hover:bg-[#9333ea] text-white'
                                : 'bg-gray-700 text-gray-400 cursor-not-allowed'
                                }`}
                        >
                            {orderStatus === 'idle' ? 'Place Limit Order' : 'Processing...'}
                        </button>
                    </div>
                </div>

            </div>
        </main>
    );
}
