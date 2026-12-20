import type { PxxlClient } from "./index.js";
/**
 * Domain reselling (Pro plan and up). Buy, renew, transfer and manage domains
 * for your own users; every purchase is charged to your Pxxl wallet at the
 * wholesale price. Authenticate with a reseller key (pxxl_rsl_...) from
 * Tools > Domain reseller: `new Pxxl({ resellerKey })` or PXXL_RESELLER_KEY.
 */
export type ResellerCustomer = {
    reference?: string;
    email?: string;
    name?: string;
};
export type ResellerContact = {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    organization?: string;
};
export type ResellerAddress = {
    street: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
};
export type ResellerQuote = {
    domain: string;
    tld: string;
    available: boolean;
    premium: boolean;
    reason?: string;
    action: "register" | "renew" | "transfer";
    years: number;
    /** Wholesale for the whole term. */
    wholesaleNgn: number;
    wholesaleUsd: number;
    /** What your wallet is charged, in US cents. */
    chargeMinor: number;
    /** Wholesale plus your markup: what you'd charge your customer. */
    customerPriceNgn: number;
    customerPriceUsd: number;
    renewalPerYearNgn: number;
    renewalPerYearUsd: number;
    fixedPrice: boolean;
    nairaPerUsd: number;
    minYears?: number;
    maxYears?: number;
};
export type ResellerDomain = {
    id: string;
    domain: string;
    domainId?: string;
    tld: string;
    kind: "registration" | "transfer";
    status: "pending" | "registering" | "transferring" | "active" | "failed" | string;
    customer: {
        reference: string;
        email: string;
        name: string;
    };
    years: number;
    invoiceId: string;
    wholesaleMinor: number;
    wholesaleNgn: number;
    customerPriceUsd: number;
    customerPriceNgn: number;
    lastRenewedAt?: string | null;
    createdAt: string;
    updatedAt: string;
    registrar?: {
        status: string;
        active: boolean;
        expiresAt?: string | null;
        provider?: string;
        lockStatus?: string;
    };
    pxxlNameservers?: string[];
};
export type ResellerSettings = {
    brandName: string;
    supportEmail: string;
    markupPercent: number;
    markupFixedUsd: number;
    markupFixedNgn: number;
    roundCustomerPrices: boolean;
    defaultNameservers: string[];
    defaultContactId: number | null;
    defaultYears: number;
    autoRenew: boolean;
};
export type ResellerAccount = {
    account: ResellerSettings;
    plan: {
        allowed: boolean;
        planName: string;
        requiredPlan: string;
    };
    wallet: {
        balanceMinor: number;
        currency: "USD";
        status: string;
    };
    terms: Record<string, unknown> & {
        cvWholesaleNgn: number;
        nairaPerUsd: number;
    };
};
export type ResellerPurchase = {
    message: string;
    domain: ResellerDomain;
    quote: ResellerQuote;
    invoiceId: string;
    chargedMinor: number;
    balanceMinor: number;
};
export type ResellerRegisterInput = {
    domain: string;
    years?: number;
    /** Nameservers to register with; your default ones, then Pxxl's, when left out. */
    nameservers?: string[];
    /** A saved contact's id, instead of contact and address. */
    contactId?: number;
    contact?: ResellerContact;
    address?: ResellerAddress;
    customer?: ResellerCustomer;
    /** Refuse (nothing charged) if the wallet charge would be more than this, in US cents. */
    maxChargeMinor?: number;
    /** Retries with the same key never buy twice. */
    idempotencyKey?: string;
};
export type ResellerTransferInput = {
    domain: string;
    authCode: string;
    years?: number;
    nameservers?: string[];
    customer?: ResellerCustomer;
    maxChargeMinor?: number;
    idempotencyKey?: string;
};
export type ResellerDNSRecord = {
    type: string;
    name: string;
    value: string;
    ttl?: number;
    priority?: number;
    proxied?: boolean;
};
export declare class PxxlReseller {
    private readonly client;
    constructor(client: PxxlClient);
    private read;
    private write;
    /** Your plan access, wallet balance, markup settings and wholesale terms. */
    account(): Promise<ResellerAccount>;
    /** Save markup and flow defaults. */
    updateSettings(input: Partial<Omit<ResellerSettings, "defaultContactId">> & {
        defaultContactId?: number;
        clearDefaultContact?: boolean;
    }): Promise<ResellerSettings>;
    /** Wholesale and customer prices per TLD, e.g. prices([".cv", ".com"]). */
    prices(tlds?: string[]): Promise<Record<string, unknown>[]>;
    /** Is a domain free, and what does it cost you and your customer? */
    quote(domain: string, years?: number): Promise<ResellerQuote>;
    availability(domain: string, years?: number): Promise<ResellerQuote>;
    /** Register a domain and charge your wallet. */
    register(input: ResellerRegisterInput): Promise<ResellerPurchase>;
    buy(input: ResellerRegisterInput): Promise<ResellerPurchase>;
    /** Renew for more years and charge your wallet. */
    renew(domain: string, input?: {
        years?: number;
        maxChargeMinor?: number;
        idempotencyKey?: string;
    }): Promise<Omit<ResellerPurchase, "domain">>;
    /** Transfer a domain in from another registrar (not .cv) and charge your wallet. */
    transferIn(input: ResellerTransferInput): Promise<ResellerPurchase>;
    /** Domains you resold, newest first. */
    list(input?: {
        customerRef?: string;
        status?: string;
        search?: string;
        limit?: number;
        offset?: number;
    }): Promise<{
        domains: ResellerDomain[];
        total: number;
        limit: number;
        offset: number;
    }>;
    /** One domain with its registrar status. */
    get(domain: string): Promise<ResellerDomain>;
    status(domain: string): Promise<ResellerDomain>;
    /** Change who a domain was sold to. */
    updateCustomer(domain: string, customer: ResellerCustomer): Promise<ResellerDomain>;
    dnsRecords(domain: string): Promise<Record<string, unknown>>;
    /** Add or update one DNS record. */
    setDNSRecord(domain: string, record: ResellerDNSRecord): Promise<Record<string, unknown>>;
    /** Replace a record set (same type and name). */
    replaceDNSRecords(domain: string, record: ResellerDNSRecord): Promise<Record<string, unknown>>;
    /** Delete a record. For .cv domains pass its id and zoneId (both are in dnsRecords' raw.data). */
    deleteDNSRecord(domain: string, record: {
        id?: string;
        recordId?: string;
        zoneId?: string;
        type?: string;
        name?: string;
        value?: string;
    }): Promise<Record<string, unknown>>;
    dnsChangeLogs(domain: string): Promise<Record<string, unknown>>;
    rollbackDNSChange(domain: string, logId: string): Promise<Record<string, unknown>>;
    /** Point the domain at other nameservers. */
    setNameservers(domain: string, nameservers: string[]): Promise<Record<string, unknown>>;
    /** Back to Pxxl's nameservers (Pxxl hosts the DNS). */
    resetNameservers(domain: string): Promise<Record<string, unknown>>;
    verifyNameservers(domain: string): Promise<Record<string, unknown>>;
    zoneStatus(domain: string): Promise<Record<string, unknown>>;
    /** Lock or unlock the domain at the registrar. */
    setRegistrarLock(domain: string, locked: boolean): Promise<Record<string, unknown>>;
    /** The EPP code to move the domain to another registrar (unlocks it). */
    transferCode(domain: string): Promise<{
        authCode: string;
        registrarLockStatus: string;
    }>;
    /** Wallet charges for reseller purchases. */
    charges(limit?: number): Promise<Record<string, unknown>[]>;
}
//# sourceMappingURL=reseller.d.ts.map