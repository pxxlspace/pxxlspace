const enc = encodeURIComponent;
export class PxxlReseller {
    client;
    constructor(client) {
        this.client = client;
    }
    read(path) {
        return this.client.request(`/domain-reseller${path}`);
    }
    write(method, path, body, idempotencyKey) {
        const headers = {};
        if (idempotencyKey)
            headers["Idempotency-Key"] = idempotencyKey;
        return this.client.request(`/domain-reseller${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    }
    /** Your plan access, wallet balance, markup settings and wholesale terms. */
    account() { return this.read("/account"); }
    /** Save markup and flow defaults. */
    async updateSettings(input) {
        return (await this.write("PATCH", "/account", input)).account;
    }
    /** Wholesale and customer prices per TLD, e.g. prices([".cv", ".com"]). */
    async prices(tlds) {
        const query = tlds?.length ? `?tld=${enc(tlds.join(","))}` : "";
        return (await this.read(`/prices${query}`)).prices;
    }
    /** Is a domain free, and what does it cost you and your customer? */
    async quote(domain, years) {
        return (await this.read(`/availability?domain=${enc(domain)}${years ? `&years=${years}` : ""}`)).quote;
    }
    availability(domain, years) { return this.quote(domain, years); }
    /** Register a domain and charge your wallet. */
    register(input) {
        const { idempotencyKey, ...body } = input;
        return this.write("POST", "/domains", body, idempotencyKey);
    }
    buy(input) { return this.register(input); }
    /** Renew for more years and charge your wallet. */
    renew(domain, input = {}) {
        const { idempotencyKey, ...body } = input;
        return this.write("POST", `/domains/${enc(domain)}/renew`, body, idempotencyKey);
    }
    /** Transfer a domain in from another registrar (not .cv) and charge your wallet. */
    transferIn(input) {
        const { idempotencyKey, ...body } = input;
        return this.write("POST", "/transfers", body, idempotencyKey);
    }
    /** Domains you resold, newest first. */
    list(input = {}) {
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(input))
            if (value !== undefined && value !== "")
                params.set(key, String(value));
        const query = params.toString();
        return this.read(`/domains${query ? `?${query}` : ""}`);
    }
    /** One domain with its registrar status. */
    async get(domain) { return (await this.read(`/domains/${enc(domain)}`)).domain; }
    status(domain) { return this.get(domain); }
    /** Change who a domain was sold to. */
    async updateCustomer(domain, customer) {
        return (await this.write("PATCH", `/domains/${enc(domain)}`, { customer })).domain;
    }
    dnsRecords(domain) { return this.read(`/domains/${enc(domain)}/dns-records`); }
    /** Add or update one DNS record. */
    setDNSRecord(domain, record) { return this.write("POST", `/domains/${enc(domain)}/dns-records`, record); }
    /** Replace a record set (same type and name). */
    replaceDNSRecords(domain, record) { return this.write("PUT", `/domains/${enc(domain)}/dns-records`, record); }
    /** Delete a record. For .cv domains pass its id and zoneId (both are in dnsRecords' raw.data). */
    deleteDNSRecord(domain, record) {
        return this.write("DELETE", `/domains/${enc(domain)}/dns-records`, record);
    }
    dnsChangeLogs(domain) { return this.read(`/domains/${enc(domain)}/dns-change-logs`); }
    rollbackDNSChange(domain, logId) { return this.write("POST", `/domains/${enc(domain)}/dns-change-logs/${enc(logId)}/rollback`); }
    /** Point the domain at other nameservers. */
    setNameservers(domain, nameservers) { return this.write("POST", `/domains/${enc(domain)}/nameservers`, { nameservers }); }
    /** Back to Pxxl's nameservers (Pxxl hosts the DNS). */
    resetNameservers(domain) { return this.write("POST", `/domains/${enc(domain)}/nameservers/reset`); }
    verifyNameservers(domain) { return this.write("POST", `/domains/${enc(domain)}/nameservers/verify`); }
    zoneStatus(domain) { return this.read(`/domains/${enc(domain)}/zone-status`); }
    /** Lock or unlock the domain at the registrar. */
    setRegistrarLock(domain, locked) { return this.write("POST", `/domains/${enc(domain)}/registrar-lock`, { locked }); }
    /** The EPP code to move the domain to another registrar (unlocks it). */
    transferCode(domain) { return this.write("POST", `/domains/${enc(domain)}/transfer-code`); }
    /** Wallet charges for reseller purchases. */
    async charges(limit) {
        return (await this.read(`/charges${limit ? `?limit=${limit}` : ""}`)).charges;
    }
}
