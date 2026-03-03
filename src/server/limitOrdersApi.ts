"use server";

const API_URL = process.env.LIMIT_ORDERS_API_URL || "http://localhost:8005";

export interface RegisterUserParams {
    userId: string;
    walletAddress: string;
    subOrganizationId: string;
}

export interface RegisterUserResponse {
    success: boolean;
    user?: {
        id: string;
        sub_organization_id: string;
        wallet_address: string;
        created_at: string;
    };
    token?: string;
    error?: string;
}

export interface CreateOrderParams {
    inputMint: string;
    outputMint: string;
    inputAmount: number;
    triggerPrice: number;
    side: "buy" | "sell";
    stopLoss?: number;
    takeProfit?: number;
}

export interface LimitOrder {
    id: string;
    user_id: string;
    input_mint: string;
    output_mint: string;
    input_amount: number;
    trigger_price: number;
    side: "buy" | "sell";
    status: "pending" | "executing" | "filled" | "cancelled";
    created_at: string;
    stop_loss?: number;
    take_profit?: number;
}

export interface CreateOrderResponse {
    success: boolean;
    order?: LimitOrder;
    error?: string;
}

export async function registerUser(
    params: RegisterUserParams
): Promise<RegisterUserResponse> {
    try {
        const response = await fetch(`${API_URL}/users/register`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                user_id: params.userId,
                wallet_address: params.walletAddress,
                sub_organization_id: params.subOrganizationId,
            }),
        });

        const data = await response.json();

        if (!response.ok) {
            return { success: false, error: data.error || "Registration failed" };
        }

        return {
            success: true,
            user: data.user,
            token: data.token,
        };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Network error";
        return { success: false, error: message };
    }
}

export async function createLimitOrder(
    token: string,
    params: CreateOrderParams
): Promise<CreateOrderResponse> {
    try {
        const body: Record<string, unknown> = {
            input_mint: params.inputMint,
            output_mint: params.outputMint,
            input_amount: params.inputAmount,
            trigger_price: params.triggerPrice,
            side: params.side,
        };

        if (params.stopLoss !== undefined) {
            body.stop_loss = params.stopLoss;
        }
        if (params.takeProfit !== undefined) {
            body.take_profit = params.takeProfit;
        }

        const response = await fetch(`${API_URL}/orders`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify(body),
        });

        const data = await response.json();

        if (!response.ok) {
            return { success: false, error: data.error || "Order creation failed" };
        }

        return { success: true, order: data.order };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Network error";
        return { success: false, error: message };
    }
}

export async function getOrders(
    token: string,
    filters?: { status?: string; side?: string; limit?: number; offset?: number }
): Promise<{ success: boolean; orders?: LimitOrder[]; total?: number; error?: string }> {
    try {
        const params = new URLSearchParams();
        if (filters?.status) params.append("status", filters.status);
        if (filters?.side) params.append("side", filters.side);
        if (filters?.limit) params.append("limit", filters.limit.toString());
        if (filters?.offset) params.append("offset", filters.offset.toString());

        const url = `${API_URL}/orders${params.toString() ? `?${params}` : ""}`;

        const response = await fetch(url, {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();

        if (!response.ok) {
            return { success: false, error: data.error || "Failed to fetch orders" };
        }

        return { success: true, orders: data.orders, total: data.total };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Network error";
        return { success: false, error: message };
    }
}

export async function cancelOrder(
    token: string,
    orderId: string
): Promise<{ success: boolean; order?: LimitOrder; error?: string }> {
    try {
        const response = await fetch(`${API_URL}/orders/${orderId}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
        });

        const data = await response.json();

        if (!response.ok) {
            return { success: false, error: data.error || "Failed to cancel order" };
        }

        return { success: true, order: data.order };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Network error";
        return { success: false, error: message };
    }
}
