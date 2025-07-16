/* The shapes the billing dialog reads: plans, the subscription, the card on file, and invoices. Amounts are in cents. */

export type PlanDto = { id: string; name: string; monthlyCents: number; annualCents: number | null; recommended: boolean };

export type SubscriptionDto = { planId: string; planName: string; interval: "month" | "year"; status: "active" | "canceling" | "past-due"; priceCents: number; startedAt: string; renewsAt: string; overdueSince: string | null };

export type InvoiceDto = { id: string; number: string; planId: string; amountCents: number; status: "paid" | "open" | "failed" | "refunded"; issuedAt: string };

export type BillingDto = { plans: PlanDto[]; subscription: SubscriptionDto | null; card: { brand: string; last4: string; expMonth: number; expYear: number } | null; invoices: InvoiceDto[]; invoiceTotal: number };
