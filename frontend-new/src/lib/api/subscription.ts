import { api } from './client';

export interface CheckoutSessionResponse {
    status: string;
    checkout_url: string;
}

export const subscriptionApi = {
    createCheckoutSession: (workplaceId: number) =>
        api.post<CheckoutSessionResponse>(`/api/tenants/billing/add-dentist/`, {
            additional_dentists: 1,
            workplace_id: workplaceId,
            success_url: `${window.location.origin}/dashboard?payment=success`,
            cancel_url: `${window.location.origin}/dashboard?payment=cancelled`,
        }),
};
