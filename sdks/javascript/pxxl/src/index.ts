import { access, chmod, copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { dirname, join, relative, resolve, basename } from "node:path";
import { zipSync } from "fflate";
import ignore from "ignore";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import {
  PxxlAnalytics,
  PxxlAssets,
  PxxlBilling,
  PxxlCronJobs,
  PxxlCustomers,
  PxxlDatabases,
  PxxlDeployments,
  PxxlDomains,
  PxxlEnvironmentVariables,
  PxxlIdentity,
  PxxlInvoices,
  PxxlMCP,
  PxxlRawAPI,
  PxxlProjects,
  PxxlStorage,
  PxxlTeams,
} from "./resources.js";
export { PxxlS3 } from "./s3.js";
export type { PxxlS3Credentials } from "./s3.js";
import { PxxlTools, PxxlTunnels, PxxlWebhooks } from "./tools.js";
import { PxxlReseller } from "./reseller.js";
import { PxxlServers } from "./servers.js";
import { PxxlSandboxes } from "./sandboxes.js";
export * from "./tools.js";
export * from "./reseller.js";
export * from "./sandboxes.js";
export { PxxlServers } from "./servers.js";
export type { ServerAction } from "./servers.js";

export type CDNVisibility = "private" | "public";
export type CDNAssetKind = "file" | "artifact";
export const PXXL_API_BASE_URL = "https://server.pxxl.app/api/v3";

/**
 * The API base URL. PXXL_API_URL may point the SDK at a Pxxl staging Gateway
 * (https://*.pxxl.app) or a local one (localhost) for testing; any other host
 * is refused so an API key is never sent elsewhere.
 */
export function resolvePxxlAPIBaseURL(): string {
  const raw = typeof process !== "undefined" ? String(process.env?.PXXL_API_URL || "").trim() : "";
  if (!raw) return PXXL_API_BASE_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("PXXL_API_URL must be a URL, like https://staging-gateway.pxxl.app");
  }
  const host = url.hostname;
  const pxxlHost = url.protocol === "https:" && (host === "pxxl.app" || host.endsWith(".pxxl.app"));
  const localHost = ["localhost", "127.0.0.1", "[::1]", "::1"].includes(host);
  if (!pxxlHost && !localHost) throw new Error("PXXL_API_URL must be an https://*.pxxl.app Gateway or localhost");
  const base = `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  return base.endsWith("/api/v3") ? base : `${base}/api/v3`;
}
export const MAX_DEPLOY_FILES = 12000;
export const MAX_DEPLOY_SOURCE_BYTES = 220 * 1024 * 1024;

export interface PxxlClientOptions {
  apiKey?: string;
  /** @deprecated The public SDK always uses the official Pxxl API base URL. */
  baseUrl?: string;
  teamId?: string;
  fetchImpl?: typeof fetch;
  mcpApiKey?: string;
  mcpEndpoint?: string;
  /** A reseller key (pxxl_rsl_...) for `pxxl.reseller`. Defaults to PXXL_RESELLER_KEY, then apiKey. */
  resellerKey?: string;
}

export const PXXL_MCP_ENDPOINT = "https://mcp.pxxl.app/mcp";
export const PXXL_MCP_PROTOCOL_VERSION = "2025-06-18";

export interface PxxlRequestOptions extends RequestInit {
  skipContentType?: boolean;
}

export interface EdgeFunctionInput {
  name: string;
  projectId?: string;
  route?: string;
  runtime?: string;
  source?: string;
  status?: string;
  metadata?: Record<string, unknown>;
}

export type DomainCurrency = "NGN" | "USD";

export interface CustomerInput {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address1: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  organization?: string;
  address2?: string;
  isDefault?: boolean;
}

export interface Customer extends CustomerInput {
  id: number | string;
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type UpdateCustomerInput = Partial<CustomerInput>;

export interface DomainPurchaseItem {
  domainName: string;
  tld?: string;
  name?: string;
  price?: string;
  years?: number;
  isFreeDomain?: boolean;
  addons?: Array<{ id: string }>;
  nameservers?: string[];
}

export interface DomainInvoiceContact {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  phonecc?: string;
  phonenum?: string;
  [key: string]: unknown;
}

export interface DomainInvoiceAddress {
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
  [key: string]: unknown;
}

export interface PurchaseDomainInput {
  domains: DomainPurchaseItem[];
  customerId?: number | string;
  contactId?: number | string;
  contact?: DomainInvoiceContact;
  address?: DomainInvoiceAddress;
  total?: string;
  currency?: DomainCurrency;
  teamId?: string;
}

export interface DomainAddon {
  id: string;
  name: string;
  description?: string;
  price?: number;
  priceDollar?: number;
  type?: string | null;
  [key: string]: unknown;
}

export interface PaymentUrl {
  paymentUrl: string;
  checkoutUrl?: string;
  reference?: string;
  invoiceId: string;
  currency?: DomainCurrency | string;
  paymentUrlExpiresAt?: string;
  [key: string]: unknown;
}

export interface DomainPurchaseResult {
  invoiceId: string;
  invoice: DomainInvoice;
  computedTotal?: number;
  taxAmount?: number;
  grandTotal?: number;
  currency?: DomainCurrency | string;
  domains?: DomainPurchaseItem[];
  domainErrors?: string[];
  [key: string]: unknown;
}

export interface DomainOrder {
  id: number | string;
  contactId?: number | null;
  status?: string;
  createdAt?: string;
  [key: string]: unknown;
}

export interface DomainRegistrationVerification {
  domain: DomainSearchResult;
  [key: string]: unknown;
}

export interface DomainDNSRecord {
  type: string;
  value: string[];
  ttl?: number;
}

export interface DomainDNSLookupResult {
  domain: string;
  nameservers?: string[];
  records: Record<string, DomainDNSRecord>;
  status: string;
  [key: string]: unknown;
}

export type StorageVisibility = "private" | "public";
export type StorageKeyPermission = "read" | "read_write";

export interface StorageBucket {
  id: string;
  userId?: string;
  name: string;
  slug?: string;
  visibility: StorageVisibility;
  status: string;
  storageLimitBytes?: number;
  bandwidthLimitBytes?: number;
  storageBytes?: number;
  bandwidthBytes?: number;
  objectCount?: number;
  metadata?: Record<string, unknown>;
  suspendedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface StorageAccessKey {
  id: string;
  name: string;
  accessKeyId: string;
  secretAccessKey?: string;
  secretPrefix?: string;
  permission: StorageKeyPermission;
  status: string;
  endpoint: string;
  region: string;
  bucket: string;
  pathStyle: boolean;
  createdAt?: string;
  lastUsedAt?: string | null;
}

export interface StorageBucketAnalytics {
  requests: number;
  bandwidthBytes: number;
  uploadedBytes: number;
  downloadedBytes: number;
  uploadCount: number;
  downloadCount: number;
  objectCount: number;
  publicObjects: number;
  privateObjects: number;
  largestObjectBytes: number;
  averageObjectBytes: number;
  contentTypes: Record<string, number>;
  recentActivity: Array<Record<string, unknown>>;
  timeline?: Array<Record<string, unknown>>;
  storageExhaustion?: Record<string, unknown> | null;
  bandwidthExhaustion?: Record<string, unknown> | null;
}

export interface StorageBillingResponse {
  billing: Record<string, unknown>;
  entries: Array<Record<string, unknown>>;
  usageMonths?: Array<Record<string, unknown>>;
  invoices?: Array<Record<string, unknown>>;
}

export interface CreateStorageBucketInput {
  name: string;
  visibility?: StorageVisibility;
  region?: string;
  cacheMode?: string;
  versioning?: boolean;
}

export interface UpdateStorageBucketInput {
  name?: string;
  visibility?: StorageVisibility;
}

export interface CreateStorageAccessKeyInput {
  name?: string;
  permission?: StorageKeyPermission;
}

export type AnalyticsTimeframe = "24h" | "48h" | "72h" | "7d" | "30d" | string;

export interface CDNAsset {
  id: string;
  userId: string;
  projectId?: string | null;
  deploymentId?: string | null;
  storageName?: string;
  key: string;
  fileName: string;
  contentType?: string;
  size: number;
  publicUrl?: string;
  sha256?: string;
  etag?: string;
  visibility: CDNVisibility;
  kind: CDNAssetKind | string;
  metadata?: Record<string, unknown>;
  createdAt: string;
  updatedAt?: string;
}

export interface CDNSummary {
  totalFiles: number;
  storageBytes: number;
  uploadedBytes: number;
  downloadedBytes: number;
  uploadsLast24h: number;
  recentAssets: CDNAsset[];
  configured: boolean;
  storageName: string;
}

export interface CDNSpace {
  id: string;
  name: string;
  status: string;
  suspendedAt?: string | null;
}

export interface UploadAssetInput {
  file: Blob;
  fileName: string;
  visibility?: CDNVisibility;
  kind?: CDNAssetKind;
  projectId?: string;
  deploymentId?: string;
  bucketId?: string;
  path?: string;
}

export interface ListAssetsInput {
  page?: number;
  limit?: number;
  search?: string;
  kind?: CDNAssetKind;
  bucketId?: string;
}

export interface DomainTLD {
  id?: number;
  tld: string;
  usage?: string;
  registerDollar?: number;
  registerNaira?: number;
  renewDollar?: number;
  renewNaira?: number;
  transferDollar?: number;
  transferNaira?: number;
  restoreDollar?: number;
  restoreNaira?: number;
  bonusAmount?: number;
  bonusAmountUsd?: number;
  bonusEndingDate?: string | null;
  minimumPeriod?: number;
  maxDuration?: number;
  privacy?: string;
  idn?: string;
  restrictions?: string;
}

export interface DomainSearchResult {
  domain: string;
  available: boolean;
  isPremium: boolean;
  purchaseType?: string;
  reason?: string;
  provider?: string;
  tld: string;
  usage?: string;
  registerDollar?: number;
  registerNaira?: number;
  renewDollar?: number;
  renewNaira?: number;
  transferDollar?: number;
  transferNaira?: number;
  bonusAmount?: number;
  bonusAmountUSD?: number;
  bonusEndingDate?: string | null;
  minimumPeriod?: number;
  maxDuration?: number;
  privacy?: string;
  idn?: string;
  restrictions?: string;
}

export interface DomainSearchInput {
  query: string;
  type?: string;
}

export interface DomainSummary {
  id?: string;
  name?: string;
  domain?: string;
  status?: string;
  type?: string;
  projectId?: string | null;
  serviceAlias?: string;
  servicePort?: number;
  serviceScope?: string;
  createdAt?: string;
}

export interface ConnectDomainInput {
  domain: string;
  projectId: string;
  alias?: boolean;
  serviceAlias?: string;
  serviceId?: string;
  microserviceId?: string;
  servicePort?: number;
  teamId?: string;
}

export interface ConnectDomainsResult {
  accepted: unknown[];
  rejected: Array<{ domain: string; status: number; message: string; details?: unknown }>;
  attempted: number;
}

export interface VerifyDomainRecordInput {
  domain: string;
  projectId: string;
  teamId?: string;
}

export interface DomainDNSRecordInput {
  type?: string;
  name?: string;
  value?: string;
  ttl?: number;
  proxied?: boolean;
  priority?: number;
  id?: string;
  recordId?: string;
  zoneId?: string;
  records?: DomainDNSRecordInput[];
}

export interface ManagedSubdomainInput {
  label?: string;
  subdomain?: string;
  projectId?: string;
  teamId?: string;
}

export interface DomainSettingsInput {
  isPxxlManaged?: boolean;
  isPxxlNS?: boolean;
  forceHttps?: boolean;
  allowWebsocket?: boolean;
  isActive?: boolean;
  projectId?: string | null;
  proxyRules?: Record<string, unknown>;
  teamId?: string;
}

export interface CronJob {
  id: string;
  userId?: string;
  projectId?: string | null;
  teamId?: string | null;
  name: string;
  schedule: string;
  url: string;
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | string;
  headers?: Record<string, string>;
  timeoutSeconds: number;
  status: "active" | "paused" | "disabled" | string;
  consecutiveFailures?: number;
  disabledReason?: string | null;
  lastRunAt?: string | null;
  nextRunAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CronJobRun {
  id: string;
  cronJobId: string;
  status: "running" | "success" | "failed" | string;
  statusCode?: number | null;
  output?: string | null;
  error?: string | null;
  timedOut?: boolean;
  startedAt: string;
  finishedAt?: string | null;
}

export interface CreateCronJobInput {
  name: string;
  schedule: string;
  /** Required for HTTP cron jobs. */
  url?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | string;
  headers?: Record<string, string>;
  timeoutSeconds?: number;
  projectId?: string;
  teamId?: string;
  /** "command" runs `command` in a job container of the project (needs projectId). Default "http". */
  kind?: "http" | "command";
  command?: string;
  /** IANA timezone the schedule is read in. Default "UTC". */
  timezone?: string;
  /** "forbid" (default) skips a run while the previous one is still going; "allow" runs them side by side. */
  concurrencyPolicy?: "forbid" | "allow";
  /** Command cron jobs only: retries after a failed run, 0 to 3. Default 0. */
  retries?: number;
}

export interface UpdateCronJobInput {
  name?: string;
  schedule?: string;
  url?: string;
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" | string;
  headers?: Record<string, string>;
  timeoutSeconds?: number;
  status?: "active" | "paused" | "disabled" | string;
  projectId?: string;
  teamId?: string;
  command?: string;
  timezone?: string;
  concurrencyPolicy?: "forbid" | "allow";
  retries?: number;
}

export interface TeamSummary {
  id: string;
  name: string;
  description?: string | null;
  avatarUrl?: string | null;
  ownerId?: string;
  status?: string;
  myRole?: string;
  totalMembers?: number;
  totalProjects?: number;
  totalDatabases?: number;
  totalDomains?: number;
}

export interface DatabaseSummary {
  id: string;
  name: string;
  actualDatabaseName?: string;
  type: string;
  description?: string | null;
  status: string;
  dbUser?: string | null;
  dbName?: string | null;
  externalUrl?: string | null;
  port?: number | null;
  proxyHost?: string | null;
  proxyPort?: number | null;
  routeKey?: string | null;
  projectId?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateDatabaseInput {
  name: string;
  type: "postgres" | "postgresql" | "clickhouse" | "dragonfly" | "redis" | "keydb" | "mariadb" | "mysql" | "mongodb" | string;
  description?: string;
  projectId?: string;
  dailyBackupsEnabled?: boolean;
  teamId?: string;
}

export interface UpdateDatabaseInput {
  name?: string;
  description?: string;
  teamId?: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  status?: string;
  projectType?: string;
  githubUrl?: string | null;
  githubBranch?: string | null;
  baseDirectory?: string | null;
  installCommand?: string | null;
  buildCommand?: string | null;
  startCommand?: string | null;
  framework?: string;
  language?: string;
}

export interface EnvVarInput {
  key: string;
  value: string;
  isSecret?: boolean;
}

export interface EnvDiffRow {
  key: string;
  status: "same" | "changed" | "missing_remote" | "missing_local" | string;
  local: boolean;
  remote: boolean;
  same: boolean;
  localHash?: string;
  remoteHash?: string;
}

export interface EnvDiffResult {
  success?: boolean;
  projectId: string;
  scope: string;
  counts: Record<string, number>;
  diff: EnvDiffRow[];
}

export interface RedeployInput {
  commitSha?: string;
  commitMessage?: string;
}

export interface DomainInvoice {
  id: string;
  userId?: string;
  teamId?: string | null;
  type?: string;
  status: string;
  domains?: unknown;
  total?: number;
  taxAmount?: number;
  totalNgn?: number;
  taxAmountNgn?: number;
  totalUsd?: number;
  taxAmountUsd?: number;
  currency?: string;
  paymentUrl?: string | null;
  expiresAt?: string;
  paidAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  grandTotal?: number;
}

export interface InvoiceListItem {
  id: string;
  invoiceId?: string;
  invoiceNumber?: string;
  source?: string;
  type?: string;
  status: string;
  total?: number;
  taxAmount?: number;
  grandTotal?: number;
  currency?: string;
  paymentUrl?: string | null;
  expiresAt?: string;
  paidAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface InvoiceListResult {
  invoices: InvoiceListItem[];
  count: number;
  error?: boolean;
}

export interface InvoiceDetailResult {
  invoice: Record<string, unknown>;
  domains?: unknown[];
  registrations?: unknown[];
  grandTotal?: number;
  source?: string;
  error?: boolean;
  [key: string]: unknown;
}

export interface CreateInvoiceInput {
  domainOrderId: number | string;
}

export interface PaymentLinkResult {
  paymentUrl?: string;
  authorizationUrl?: string;
  reference?: string;
  invoiceId?: string;
  [key: string]: unknown;
}

export interface DeployConfig {
  name?: string;
  domainChoice?: string;
  environment?: string;
  deployEnvironment?: string;
  port?: number;
  language?: string;
  framework?: string;
  packageManager?: string;
  installCommand?: string;
  buildCommand?: string;
  startCommand?: string;
  baseDirectory?: string;
  entryFile?: string;
  projectId?: string;
  deploymentId?: string;
  projectUrl?: string;
  deploymentUrl?: string;
  lastDeployedAt?: string;
  commitMessage?: string;
}

export interface BoilerplateManifest extends DeployConfig {
  id: string;
  name?: string;
  displayName?: string;
  family?: string;
  description?: string;
}

export interface DeployInput extends DeployConfig {
  cwd?: string;
  archivePath?: string;
}

export class PxxlAPIError extends Error {
  status: number;
  details: unknown;
  code?: string;
  limit?: number;
  current?: number;
  requiredPlan?: string;
  upgradeRequired: boolean;

  constructor(message: string, status: number, details: unknown) {
    super(message);
    this.name = "PxxlAPIError";
    this.status = status;
    this.details = details;
    const data = errorDetails(details);
    this.code = typeof data.code === "string" ? data.code : undefined;
    this.limit = typeof data.limit === "number" ? data.limit : undefined;
    this.current = typeof data.current === "number" ? data.current : typeof data.used === "number" ? data.used : undefined;
    this.requiredPlan = typeof data.requiredPlan === "string" ? data.requiredPlan : undefined;
    this.upgradeRequired = Boolean(data.upgradeRequired) || status === 402 || /(?:PLAN|LIMIT|UPGRADE)/i.test(this.code || "");
  }
}

function errorDetails(details: unknown): Record<string, unknown> {
  if (!details || typeof details !== "object") return {};
  const record = details as Record<string, unknown>;
  const nested = record.details;
  return nested && typeof nested === "object" ? { ...record, ...(nested as Record<string, unknown>) } : record;
}

export function isPlanGateError(error: unknown): error is PxxlAPIError {
  return error instanceof PxxlAPIError && error.upgradeRequired;
}

function readStringPath(value: unknown, path: string[]): string | undefined {
  let current: unknown = value;
  for (const key of path) {
    if (!current || typeof current !== "object" || !(key in current)) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return typeof current === "string" && current.trim() ? current.trim() : undefined;
}

function domainNameFromResponse(value: unknown): string {
  const candidates = [
    ["name"],
    ["domainName"],
    ["domain"],
    ["domain", "name"],
    ["domain", "domain"],
    ["data", "name"],
    ["data", "domainName"],
    ["data", "domain"],
    ["data", "domain", "name"],
    ["data", "domain", "domain"],
  ];
  for (const path of candidates) {
    const candidate = readStringPath(value, path);
    if (candidate) return candidate.toLowerCase().replace(/\.$/, "");
  }
  return "";
}

function isCvDomainName(domain: string): boolean {
  return domain.toLowerCase().replace(/\.$/, "").endsWith(".cv");
}

function isCvZoneOnlyError(error: unknown): boolean {
  return error instanceof PxxlAPIError && /zone status .*only available for \.cv domains/i.test(error.message);
}

export class PxxlClient {
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly teamId?: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: PxxlClientOptions = {}) {
    this.apiKey = (options.apiKey || "").trim() || undefined;
    this.baseUrl = resolvePxxlAPIBaseURL();
    this.teamId = (options.teamId || "").trim() || undefined;
    this.fetchImpl = options.fetchImpl || fetch;
  }

  async whoami(): Promise<unknown> {
    return this.request("/cli/whoami");
  }

  async stats(teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/stats${teamQuery(teamId)}`);
  }

  async platformUsage(teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/usage${teamQuery(teamId)}`);
  }

  async summary(): Promise<CDNSummary> {
    const response = await this.request<{ data: CDNSummary }>("/cdn/summary");
    return response.data;
  }

  async getCDNSpace(): Promise<{ space: CDNSpace; storageName?: string }> {
    return this.request("/cdn/space");
  }

  async createCDNSpace(input: { name?: string } = {}): Promise<{ space: CDNSpace; storageName?: string }> {
    return this.request("/cdn/space", { method: "POST", body: JSON.stringify(input) });
  }

  async listAssets(input: ListAssetsInput = {}): Promise<{ assets: CDNAsset[]; pagination: unknown }> {
    const params = new URLSearchParams();
    Object.entries(input).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
    });
    const suffix = params.size ? `?${params.toString()}` : "";
    return this.request(`/cdn/assets${suffix}`);
  }

  async uploadAsset(input: UploadAssetInput): Promise<CDNAsset> {
    if (!input.fileName || !input.fileName.trim()) throw new Error("uploadAsset requires fileName");
    const form = new FormData();
    form.append("file", input.file, input.fileName);
    form.append("visibility", input.visibility || "public");
    if (input.kind) form.append("kind", input.kind);
    if (input.projectId) form.append("projectId", input.projectId);
    if (input.deploymentId) form.append("deploymentId", input.deploymentId);
    if (input.bucketId) form.append("bucketId", input.bucketId);
    if (input.path) form.append("path", input.path);
    const response = await this.request<{ asset: CDNAsset }>("/cdn/assets", { method: "POST", body: form, skipContentType: true });
    return response.asset;
  }

  async downloadAsset(id: string): Promise<Blob> {
    const response = await this.rawRequest(`/cdn/assets/${encodeURIComponent(id)}/download`);
    return response.blob();
  }

  async deleteAsset(id: string): Promise<void> {
    await this.request(`/cdn/assets/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async listStorageObjects(bucketId: string, input: Omit<ListAssetsInput, "bucketId"> = {}): Promise<{ assets: CDNAsset[]; pagination: unknown }> {
    return this.listAssets({ ...input, bucketId });
  }

  async uploadStorageObject(bucketId: string, input: Omit<UploadAssetInput, "bucketId">): Promise<CDNAsset> {
    return this.uploadAsset({ ...input, bucketId });
  }

  async downloadStorageObject(id: string): Promise<Blob> {
    return this.downloadAsset(id);
  }

  async deleteStorageObject(id: string): Promise<void> {
    return this.deleteAsset(id);
  }

  async usage(limit = 100): Promise<unknown[]> {
    const response = await this.request<{ events: unknown[] }>(`/cdn/usage?limit=${encodeURIComponent(limit)}`);
    return response.events;
  }

  async cdnProxyLogs(input: { limit?: number; projectId?: string } = {}): Promise<unknown> {
    return this.request(`/cdn/proxy-logs${queryString(input)}`);
  }

  async listEdgeFunctions(input: { projectId?: string; status?: string; limit?: number } = {}): Promise<unknown> {
    return this.request(`/cdn/edge-functions${queryString(input)}`);
  }

  async createEdgeFunction(input: EdgeFunctionInput): Promise<unknown> {
    return this.request("/cdn/edge-functions", { method: "POST", body: JSON.stringify(input) });
  }

  async listStorageBuckets(): Promise<{ buckets: StorageBucket[]; total?: number; access?: unknown }> {
    return this.request("/storage/buckets");
  }

  async getStorageBucket(id: string): Promise<{ bucket: StorageBucket; access?: unknown }> {
    return this.request(`/storage/buckets/${encodeURIComponent(id)}`);
  }

  async createStorageBucket(input: CreateStorageBucketInput): Promise<{ bucket: StorageBucket; access?: unknown }> {
    return this.request("/storage/buckets", { method: "POST", body: JSON.stringify(input) });
  }

  async updateStorageBucket(id: string, input: UpdateStorageBucketInput): Promise<{ bucket: StorageBucket; access?: unknown }> {
    return this.request(`/storage/buckets/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
  }

  async deleteStorageBucket(id: string): Promise<void> {
    await this.request(`/storage/buckets/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async storageAnalytics(id: string, timeframe = "30d"): Promise<StorageBucketAnalytics> {
    const result = await this.request<{ analytics: StorageBucketAnalytics }>(
      `/storage/buckets/${encodeURIComponent(id)}/analytics?timeframe=${encodeURIComponent(timeframe)}`,
    );
    return result.analytics;
  }

  async storageBilling(input: { bucketId?: string; limit?: number } = {}): Promise<StorageBillingResponse> {
    return this.request(`/storage/billing${querySuffix(input)}`);
  }

  async listStorageAccessKeys(bucketId: string): Promise<{ keys: StorageAccessKey[] }> {
    const result = await this.request<StorageAccessKey[] | { keys: StorageAccessKey[] }>(
      `/storage/buckets/${encodeURIComponent(bucketId)}/access-keys`,
    );
    return Array.isArray(result) ? { keys: result } : result;
  }

  async createStorageAccessKey(bucketId: string, input: CreateStorageAccessKeyInput = {}): Promise<{ key: StorageAccessKey; notice?: string }> {
    return this.request(`/storage/buckets/${encodeURIComponent(bucketId)}/access-keys`, { method: "POST", body: JSON.stringify(input) });
  }

  async deleteStorageAccessKey(bucketId: string, keyId: string): Promise<void> {
    await this.request(`/storage/buckets/${encodeURIComponent(bucketId)}/access-keys/${encodeURIComponent(keyId)}`, { method: "DELETE" });
  }

  async projectTraffic(projectId: string, input: { timeframe?: AnalyticsTimeframe; domain?: string } = {}): Promise<unknown> {
    return this.request(`/projects/${encodeURIComponent(projectId)}/analytics/traffic${querySuffix(input)}`);
  }

  async domainTraffic(domainId: string, input: { timeframe?: AnalyticsTimeframe; teamId?: string } = {}): Promise<unknown> {
    return this.request(`/domains/my/${encodeURIComponent(domainId)}/analytics${querySuffix(input)}`);
  }

  async userDomainTraffic(domain: string, timeframe: AnalyticsTimeframe = "24h"): Promise<unknown> {
    return this.request(`/user/analytics${querySuffix({ domain, timeframe })}`);
  }

  async listTLDs(): Promise<{ tlds: DomainTLD[]; count: number }> {
    return this.request("/domains/tlds");
  }

  async popularTLDs(): Promise<{ tlds: DomainTLD[]; count: number }> {
    return this.request("/domains/tlds/popular");
  }

  async searchTLDs(q: string): Promise<{ tlds: DomainTLD[]; count: number; query: string }> {
    return this.request(`/domains/tlds/search?q=${encodeURIComponent(q)}`);
  }

  async searchDomains(input: DomainSearchInput): Promise<{ query: string; results: DomainSearchResult[]; count: number; latency?: number; cached?: boolean }> {
    return this.request("/domains/search", { method: "POST", body: JSON.stringify(input) });
  }

  async getTLD(tld: string): Promise<{ tld: DomainTLD }> {
    return this.request(`/domains/tlds/${encodeURIComponent(tld)}`);
  }

  async listTLDTypes(): Promise<unknown> {
    return this.request("/domains/types");
  }

  async listTLDsByType(type: string): Promise<unknown> {
    return this.request(`/domains/types/${encodeURIComponent(type)}/tlds`);
  }

  async checkDomainAvailability(domain: string): Promise<unknown> {
    return this.request("/domains/check-availability", { method: "POST", body: JSON.stringify({ domain }) });
  }

  async domainDNSLookup(domain: string, type?: string): Promise<DomainDNSLookupResult> {
    return this.request("/domains/dns/lookup", {
      method: "POST",
      body: JSON.stringify({ domain, ...(type ? { type } : {}) }),
    });
  }

  async bulkDomainDNSLookup(domains: string[]): Promise<{ results: Record<string, DomainDNSLookupResult>; count: number }> {
    return this.request("/domains/dns/bulk-lookup", { method: "POST", body: JSON.stringify({ domains }) });
  }

  async verifyDomainRegistration(domain: string): Promise<DomainRegistrationVerification> {
    return this.request("/domains/verify-registration", { method: "POST", body: JSON.stringify({ domain }) });
  }

  async listDomainAddons(input: { type?: string } = {}): Promise<{ addons: DomainAddon[]; count: number }> {
    return this.request(`/cli/domains/addons${querySuffix(input)}`);
  }

  async getDomainAddon(id: string): Promise<{ addon: DomainAddon }> {
    return this.request(`/cli/domains/addons/${encodeURIComponent(id)}`);
  }

  async purchaseDomain(input: PurchaseDomainInput): Promise<DomainPurchaseResult> {
    const payload = { ...input } as Record<string, unknown>;
    const customerId = input.customerId ?? input.contactId;
    delete payload.customerId;
    if (customerId !== undefined) {
      payload.contactId = typeof customerId === "string" && /^\d+$/.test(customerId) ? Number(customerId) : customerId;
    }
    const result = await this.request<{ error: boolean; data: { invoice?: DomainInvoice; invoiceId: string; [key: string]: unknown } }>(
      "/cli/domainprovider/domain/register",
      { method: "POST", body: JSON.stringify(payload) },
    );
    return {
      ...result.data,
      invoice: result.data.invoice ?? { id: result.data.invoiceId, status: "pending" },
    } as DomainPurchaseResult;
  }

  async purchaseDomainCheckout(input: PurchaseDomainInput): Promise<{ purchase: DomainPurchaseResult; payment: PaymentUrl }> {
    const purchase = await this.purchaseDomain(input);
    const payment = await this.getPaymentUrl(purchase.invoiceId, input.currency, input.teamId);
    return { purchase, payment };
  }

  async createDomainAddonInvoice(domainId: string, addonIds: string[], currency: DomainCurrency = "NGN"): Promise<unknown> {
    const result = await this.request<{ data: unknown }>(
      `/cli/domainprovider/domain/${encodeURIComponent(domainId)}/addons/invoice`,
      { method: "POST", body: JSON.stringify({ addonIds, currency }) },
    );
    return result.data;
  }

  async createDomainOrder(input: { domains: string[]; customerId?: number | string; contactId?: number | string }): Promise<unknown> {
    const contactId = input.contactId ?? input.customerId;
    return this.request("/cli/domain-orders", { method: "POST", body: JSON.stringify({ domains: input.domains, contactId }) });
  }

  async listDomainOrders(): Promise<{ orders: DomainOrder[]; count: number }> {
    return this.request("/cli/domain-orders");
  }

  async getDomainOrder(id: number | string): Promise<unknown> {
    return this.request(`/cli/domain-orders/${encodeURIComponent(id)}`);
  }

  async updateDomainOrderDuration(domainId: number | string, duration: number): Promise<unknown> {
    return this.request(`/cli/domain-orders/domains/${encodeURIComponent(domainId)}/duration`, { method: "PUT", body: JSON.stringify({ duration }) });
  }

  async addDomainOrderAddons(domainId: number | string, addonIds: string[]): Promise<unknown> {
    return this.request(`/cli/domain-orders/domains/${encodeURIComponent(domainId)}/addons`, { method: "POST", body: JSON.stringify({ addonIds }) });
  }

  async createCustomer(input: CustomerInput): Promise<Customer> {
    const result = await this.request<{ contact: Customer }>("/cli/contacts", { method: "POST", body: JSON.stringify(input) });
    return result.contact;
  }

  async listCustomers(): Promise<{ customers: Customer[]; count: number }> {
    const result = await this.request<{ contacts: Customer[]; count: number }>("/cli/contacts");
    return { customers: result.contacts, count: result.count };
  }

  async getCustomer(id: number | string): Promise<Customer> {
    const result = await this.request<{ contact: Customer }>(`/cli/contacts/${encodeURIComponent(id)}`);
    return result.contact;
  }

  async updateCustomer(id: number | string, input: UpdateCustomerInput): Promise<Customer> {
    const result = await this.request<{ contact: Customer }>(`/cli/contacts/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) });
    return result.contact;
  }

  async deleteCustomer(id: number | string): Promise<void> {
    await this.request(`/cli/contacts/${encodeURIComponent(id)}`, { method: "DELETE" });
  }

  async listDomains(teamId = this.teamId): Promise<{ domains: Array<DomainSummary | string>; total?: number; success?: boolean }> {
    return this.request(`/cli/domains${teamQuery(teamId)}`);
  }

  async domainStats(domain: string, input: { timeframe?: string; teamId?: string } = {}): Promise<unknown> {
    const params = new URLSearchParams();
    if (input.timeframe) params.set("timeframe", input.timeframe);
    const teamId = input.teamId || this.teamId;
    if (teamId) params.set("teamId", teamId);
    const suffix = params.size ? `?${params.toString()}` : "";
    return this.request(`/cli/domains/${encodeURIComponent(domain)}/stats${suffix}`);
  }

  async checkDomain(domain: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(domain)}/check${teamQuery(teamId)}`);
  }

  async connectDomain(input: ConnectDomainInput): Promise<unknown> {
    const teamId = input.teamId || this.teamId;
    const serviceAlias = input.serviceAlias || input.microserviceId || input.serviceId;
    return this.request(`/cli/domains${teamQuery(teamId)}`, {
      method: "POST",
      body: JSON.stringify({
        domain: input.domain,
        projectId: input.projectId,
        alias: Boolean(input.alias),
        ...(serviceAlias ? { serviceAlias } : {}),
        ...(input.servicePort ? { servicePort: input.servicePort } : {}),
      }),
    });
  }

  async connectDomains(input: ConnectDomainInput[]): Promise<ConnectDomainsResult> {
    const result: ConnectDomainsResult = { accepted: [], rejected: [], attempted: input.length };
    for (const item of input) {
      try {
        result.accepted.push(await this.connectDomain(item));
      } catch (error) {
        if (error instanceof PxxlAPIError) {
          result.rejected.push({ domain: item.domain, status: error.status, message: error.message, details: error.details });
          continue;
        }
        throw error;
      }
    }
    return result;
  }

  async verifyDomainRecord(input: VerifyDomainRecordInput): Promise<unknown> {
    const teamId = input.teamId || this.teamId;
    return this.request(`/cli/domains/checkrecord${teamQuery(teamId)}`, {
      method: "POST",
      body: JSON.stringify({ domain: input.domain, projectId: input.projectId, teamId }),
    });
  }

  async verifyDomainDNSRecord(input: VerifyDomainRecordInput): Promise<unknown> {
    return this.verifyDomainRecord(input);
  }

  async getDomain(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}${teamQuery(teamId)}`);
  }

  async updateDomain(id: string, input: DomainSettingsInput): Promise<unknown> {
    const teamId = input.teamId || this.teamId;
    const { teamId: _teamId, ...body } = input;
    return this.request(`/cli/domains/${encodeURIComponent(id)}${teamQuery(teamId)}`, { method: "PATCH", body: JSON.stringify(body) });
  }

  async disconnectDomain(domain: string, input: { projectId?: string; teamId?: string } = {}): Promise<unknown> {
    const params = new URLSearchParams();
    const teamId = input.teamId || this.teamId;
    if (input.projectId) params.set("projectId", input.projectId);
    if (teamId) params.set("teamId", teamId);
    const suffix = params.size ? `?${params.toString()}` : "";
    return this.request(`/cli/domains/${encodeURIComponent(domain)}${suffix}`, { method: "DELETE" });
  }

  async resyncDomainProxy(domain: string, input: { teamId?: string } = {}): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(domain)}/resync${teamQuery(input.teamId || this.teamId)}`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  async domainInfraAction(domain: string, type: "resync" | "fetch" | "certificate" | "ssl", input: { teamId?: string } = {}): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(domain)}/infra/${encodeURIComponent(type)}${teamQuery(input.teamId || this.teamId)}`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  async downloadDomainCertificate(id: string, teamId = this.teamId): Promise<Blob> {
    const response = await this.rawRequest(`/cli/domains/${encodeURIComponent(id)}/certificate/download${teamQuery(teamId)}`);
    return response.blob();
  }

  async listDomainDNSRecords(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/dns-records${teamQuery(teamId)}`);
  }

  async createDomainDNSRecord(id: string, input: DomainDNSRecordInput & { teamId?: string }): Promise<unknown> {
    const teamId = input.teamId || this.teamId;
    const { teamId: _teamId, ...body } = input;
    return this.request(`/cli/domains/${encodeURIComponent(id)}/dns-records${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify(body) });
  }

  async updateDomainDNSRecords(id: string, input: DomainDNSRecordInput & { teamId?: string }): Promise<unknown> {
    const teamId = input.teamId || this.teamId;
    const { teamId: _teamId, ...body } = input;
    return this.request(`/cli/domains/${encodeURIComponent(id)}/dns-records${teamQuery(teamId)}`, { method: "PUT", body: JSON.stringify(body) });
  }

  async deleteDomainDNSRecord(id: string, input: Pick<DomainDNSRecordInput, "id" | "recordId" | "zoneId"> & { teamId?: string }): Promise<unknown> {
    const teamId = input.teamId || this.teamId;
    const { teamId: _teamId, ...body } = input;
    return this.request(`/cli/domains/${encodeURIComponent(id)}/dns-records${teamQuery(teamId)}`, { method: "DELETE", body: JSON.stringify(body) });
  }

  async listDomainDNSChangeLogs(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/dns-change-logs${teamQuery(teamId)}`);
  }

  async rollbackDomainDNSChange(id: string, logId: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/dns-change-logs/${encodeURIComponent(logId)}/rollback${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async createManagedSubdomain(id: string, input: ManagedSubdomainInput): Promise<unknown> {
    const teamId = input.teamId || this.teamId;
    return this.request(`/cli/domains/${encodeURIComponent(id)}/subdomains${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({ ...input, teamId }) });
  }

  async updateDomainNameservers(id: string, nameservers: string[], teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/nameservers${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({ nameservers }) });
  }

  async resetDomainNameservers(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/nameservers/reset${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async verifyDomainNameservers(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/nameservers/verify${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async getDomainZoneStatus(id: string, teamId = this.teamId): Promise<unknown> {
    return this.getDomainConnectionStatus(id, teamId);
  }

  async getDomainConnectionStatus(id: string, teamId = this.teamId): Promise<unknown> {
    const domain = await this.getDomain(id, teamId);
    const name = domainNameFromResponse(domain);
    if (isCvDomainName(name)) {
      try {
        return await this.getDomainZoneStatusRaw(id, teamId);
      } catch (error) {
        if (!isCvZoneOnlyError(error)) throw error;
      }
    }
    return this.activateDomain(id, teamId);
  }

  private async getDomainZoneStatusRaw(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/zone-status${teamQuery(teamId)}`);
  }

  async switchDomainToPxxlDNS(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/switch-to-pxxl-dns${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async activateDomain(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domains/${encodeURIComponent(id)}/activate${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async listCronJobs(input: { teamId?: string } = {}): Promise<{ cronJobs: CronJob[] }> {
    return this.request(`/cli/cronjobs${teamQuery(input.teamId || this.teamId)}`);
  }

  async createCronJob(input: CreateCronJobInput): Promise<CronJob> {
    const teamId = input.teamId || this.teamId;
    const { teamId: _teamId, ...body } = input;
    return this.request(`/cli/cronjobs${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify(body) });
  }

  async getCronJob(id: string, teamId = this.teamId): Promise<CronJob> {
    return this.request(`/cli/cronjobs/${encodeURIComponent(id)}${teamQuery(teamId)}`);
  }

  async updateCronJob(id: string, input: UpdateCronJobInput): Promise<CronJob> {
    const teamId = input.teamId || this.teamId;
    const { teamId: _teamId, ...body } = input;
    return this.request(`/cli/cronjobs/${encodeURIComponent(id)}${teamQuery(teamId)}`, { method: "PUT", body: JSON.stringify(body) });
  }

  async deleteCronJob(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/cronjobs/${encodeURIComponent(id)}${teamQuery(teamId)}`, { method: "DELETE" });
  }

  async startCronJob(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/cronjobs/${encodeURIComponent(id)}/start${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async stopCronJob(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/cronjobs/${encodeURIComponent(id)}/stop${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async triggerCronJob(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/cronjobs/${encodeURIComponent(id)}/trigger${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async listCronJobRuns(id: string, input: { page?: number; limit?: number; teamId?: string } = {}): Promise<{ runs: CronJobRun[]; total?: number; page?: number; limit?: number; totalPages?: number }> {
    const params = new URLSearchParams();
    if (input.page) params.set("page", String(input.page));
    if (input.limit) params.set("limit", String(input.limit));
    const teamId = input.teamId || this.teamId;
    if (teamId) params.set("teamId", teamId);
    const suffix = params.size ? `?${params.toString()}` : "";
    return this.request(`/cli/cronjobs/${encodeURIComponent(id)}/runs${suffix}`);
  }

  async validateCronSchedule(schedule: string): Promise<unknown> {
    return this.request("/cli/cronjobs/validate-schedule", { method: "POST", body: JSON.stringify({ schedule }) });
  }

  async validateCronURL(url: string): Promise<unknown> {
    return this.request("/cli/cronjobs/validate-url", { method: "POST", body: JSON.stringify({ url }) });
  }

  async listTeams(): Promise<{ teams: TeamSummary[]; total: number }> {
    return this.request("/teams");
  }

  async getTeam(id: string): Promise<{ team: TeamSummary; success?: boolean }> {
    return this.request(`/teams/${encodeURIComponent(id)}`);
  }

  async listTeamDatabases(id: string): Promise<unknown> {
    return this.request(`/teams/${encodeURIComponent(id)}/databases`);
  }

  async listDatabases(teamId = this.teamId): Promise<{ databases: DatabaseSummary[]; total: number; success?: boolean }> {
    return this.request(`/databases${teamQuery(teamId)}`);
  }

  async getDatabase(id: string, teamId = this.teamId): Promise<{ database: DatabaseSummary; success?: boolean }> {
    return this.request(`/databases/${encodeURIComponent(id)}${teamQuery(teamId)}`);
  }

  async createDatabase(input: CreateDatabaseInput): Promise<{ database: DatabaseSummary; success?: boolean }> {
    const teamId = input.teamId || this.teamId;
    const body = {
      name: input.name,
      type: input.type,
      description: input.description,
      projectId: input.projectId,
      dailyBackupsEnabled: Boolean(input.dailyBackupsEnabled),
    };
    return this.request(`/databases${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify(body) });
  }

  async updateDatabase(id: string, input: UpdateDatabaseInput): Promise<{ database: DatabaseSummary; success?: boolean }> {
    return this.request(`/databases/${encodeURIComponent(id)}${teamQuery(input.teamId || this.teamId)}`, { method: "PATCH", body: JSON.stringify({ name: input.name, description: input.description }) });
  }

  async deleteDatabase(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}${teamQuery(teamId)}`, { method: "DELETE" });
  }

  async startDatabase(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/start${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async stopDatabase(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/stop${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async restartDatabase(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/restart${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async databaseStats(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/stats${teamQuery(teamId)}`);
  }

  async databaseMetrics(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/metrics${teamQuery(teamId)}`);
  }

  async databaseUsage(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/usage${teamQuery(teamId)}`);
  }

  async revealDatabaseCredential(id: string, field: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/credentials/${encodeURIComponent(field)}${teamQuery(teamId)}`);
  }

  async databaseTables(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/databases/${encodeURIComponent(id)}/tables${teamQuery(teamId)}`);
  }

  async getProject(id: string): Promise<{ project?: ProjectSummary; data?: ProjectSummary; success?: boolean } & Record<string, unknown>> {
    return this.request(`/cli/projects/${encodeURIComponent(id)}`);
  }

  async listProjects(input: { teamId?: string; page?: number; limit?: number } | string = {}): Promise<unknown> {
    const options = typeof input === "string" ? { teamId: input } : input;
    const params = new URLSearchParams();
    if (options.page) params.set("page", String(options.page));
    if (options.limit) params.set("limit", String(options.limit));
    const teamId = options.teamId || this.teamId;
    if (teamId) params.set("teamId", teamId);
    const suffix = params.size ? `?${params.toString()}` : "";
    return this.request(`/cli/projects${suffix}`);
  }

  async listDeployments(input: { projectId?: string; page?: number; limit?: number; teamId?: string } = {}): Promise<unknown> {
    const params = new URLSearchParams();
    if (input.page) params.set("page", String(input.page));
    if (input.limit) params.set("limit", String(input.limit));
    const teamId = input.teamId || this.teamId;
    if (teamId) params.set("teamId", teamId);
    const suffix = params.size ? `?${params.toString()}` : "";
    if (input.projectId) return this.request(`/cli/projects/${encodeURIComponent(input.projectId)}/deployments${suffix}`);
    return this.request(`/cli/deployments${suffix}`);
  }

  async getDeployment(id: string): Promise<unknown> {
    return this.request(`/cli/deployments/${encodeURIComponent(id)}`);
  }

  async projectLogs(id: string, input: { lines?: number; live?: boolean; since?: string } = {}): Promise<unknown> {
    const params = new URLSearchParams();
    if (input.lines) params.set(input.live ? "tail" : "lines", String(input.lines));
    if (input.since) params.set("since", input.since);
    const suffix = params.size ? `?${params.toString()}` : "";
    const path = input.live ? "live-logs" : "logs";
    return this.request(`/cli/projects/${encodeURIComponent(id)}/${path}${suffix}`);
  }

  async deploymentLogs(id: string, input: { build?: boolean; since?: string } = {}): Promise<unknown> {
    const params = new URLSearchParams();
    if (input.since) params.set("since", input.since);
    const suffix = params.size ? `?${params.toString()}` : "";
    const path = input.build === false ? "logs" : "build-logs";
    return this.request(`/cli/deployments/${encodeURIComponent(id)}/${path}${suffix}`);
  }

  async deployDomainOptions(): Promise<unknown> {
    return this.request("/cli/domains/deploy-options");
  }

  async redeployProject(id: string, input: RedeployInput = {}): Promise<unknown> {
    return this.request(`/cli/projects/${encodeURIComponent(id)}/redeploy`, { method: "POST", body: JSON.stringify(input) });
  }

  async pushProjectEnv(id: string, vars: EnvVarInput[], options: { global?: boolean; replace?: boolean } = {}): Promise<unknown> {
    const path = options.global ? `/cli/projects/${encodeURIComponent(id)}/global-envs/bulk` : `/cli/projects/${encodeURIComponent(id)}/envs/bulk`;
    return this.request(path, { method: "POST", body: JSON.stringify({ vars, replace: Boolean(options.replace) }) });
  }

  async diffProjectEnv(id: string, vars: EnvVarInput[], options: { global?: boolean } = {}): Promise<EnvDiffResult> {
    const path = options.global ? `/cli/projects/${encodeURIComponent(id)}/global-envs/diff` : `/cli/projects/${encodeURIComponent(id)}/envs/diff`;
    return this.request(path, { method: "POST", body: JSON.stringify({ vars }) });
  }

  async listProjectEnv(id: string, options: { global?: boolean } = {}): Promise<unknown> {
    const path = options.global ? `/cli/projects/${encodeURIComponent(id)}/global-envs` : `/cli/projects/${encodeURIComponent(id)}/envs`;
    return this.request(path);
  }

  // ---- project control (rollback, restart, settings, env, status) ----

  private projectPath(id: string, suffix = "") { return `/cli/projects/${encodeURIComponent(id)}${suffix}`; }
  private deploymentPath(id: string, suffix = "") { return `/cli/deployments/${encodeURIComponent(id)}${suffix}`; }

  /** Whether the app is up: containers, health and the live URL. */
  projectLiveStatus(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/live-status")); }
  /** CPU, memory, network and request metrics (Pro and above for history). */
  projectMetrics(id: string, input: { range?: string } = {}) { return this.request<Record<string, unknown>>(this.projectPath(id, `/metrics${input.range ? `?range=${encodeURIComponent(input.range)}` : ""}`)); }
  projectComputeUsage(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/compute-usage")); }
  projectRollbacks(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/rollbacks")); }
  projectDiagnostics(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/runtime-diagnostics")); }
  /** Change build and runtime settings: buildCommand, startCommand, installCommand, baseDirectory, port, branch, name, framework, nodeVersion, healthCheckPath… */
  updateProject(id: string, settings: Record<string, unknown>) { return this.request<Record<string, unknown>>(this.projectPath(id), { method: "PUT", body: JSON.stringify(settings) }); }
  deleteProject(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id), { method: "DELETE" }); }
  /** Run a command once in a new container of the project's running app (same image, env and private network). Plus and above. */
  runProjectJob(id: string, input: { command: string; timeoutSeconds?: number }) { return this.request<Record<string, unknown>>(this.projectPath(id, "/jobs"), { method: "POST", body: JSON.stringify(input) }); }
  projectJobs(id: string, input: { limit?: number; cronJobId?: string } = {}) { return this.request<Record<string, unknown>>(this.projectPath(id, `/jobs${queryString(input)}`)); }
  projectJob(id: string, jobId: string) { return this.request<Record<string, unknown>>(this.projectPath(id, `/jobs/${encodeURIComponent(jobId)}`)); }
  /** Output lines after line number `after`, with the job's status; poll until `done`. */
  projectJobLogs(id: string, jobId: string, after = 0) { return this.request<Record<string, unknown>>(this.projectPath(id, `/jobs/${encodeURIComponent(jobId)}/logs?after=${after}`)); }
  cancelProjectJob(id: string, jobId: string) { return this.request<Record<string, unknown>>(this.projectPath(id, `/jobs/${encodeURIComponent(jobId)}/cancel`), { method: "POST" }); }
  restartProject(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/restart"), { method: "POST" }); }
  pauseProject(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/pause"), { method: "POST" }); }
  setAutoDeploy(id: string, enabled: boolean) { return this.request<Record<string, unknown>>(this.projectPath(id, "/auto-deploy"), { method: "PUT", body: JSON.stringify({ enabled }) }); }
  /** Purge the CDN cache. `id` makes the request idempotent (one is generated if omitted). */
  purgeProjectCache(id: string, input: { id?: string; deploymentId?: string } = {}) {
    const purgeId = input.id || `sdk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    return this.request<Record<string, unknown>>(this.projectPath(id, "/cache/purges"), { method: "POST", body: JSON.stringify({ id: purgeId, deployment_id: input.deploymentId }) });
  }
  projectCachePurge(id: string, purgeId: string) { return this.request<Record<string, unknown>>(this.projectPath(id, `/cache/purges/${encodeURIComponent(purgeId)}`)); }

  activeDeployments() { return this.request<Record<string, unknown>>("/cli/deployments/active"); }
  deploymentBuildErrors(id: string) { return this.request<Record<string, unknown>>(this.deploymentPath(id, "/build-errors")); }
  /** Make a previous deployment live again. */
  rollbackDeployment(id: string) { return this.request<Record<string, unknown>>(this.deploymentPath(id, "/rollback"), { method: "POST" }); }
  cancelDeployment(id: string) { return this.request<Record<string, unknown>>(this.deploymentPath(id, "/cancel"), { method: "POST" }); }
  rebuildDeployment(id: string) { return this.request<Record<string, unknown>>(this.deploymentPath(id, "/rebuild"), { method: "POST" }); }

  /** Add one variable (secret by default). */
  addProjectEnv(id: string, input: { key: string; value: string; secret?: boolean; serviceAlias?: string }) {
    return this.request<Record<string, unknown>>(this.projectPath(id, "/envs"), { method: "POST", body: JSON.stringify({ key: input.key, value: input.value, isSecret: input.secret ?? true, serviceAlias: input.serviceAlias }) });
  }
  updateProjectEnv(id: string, input: { key: string; value: string; secret?: boolean; serviceAlias?: string }) {
    return this.request<Record<string, unknown>>(this.projectPath(id, "/envs"), { method: "PUT", body: JSON.stringify({ key: input.key, value: input.value, isSecret: input.secret, serviceAlias: input.serviceAlias }) });
  }
  deleteProjectEnv(id: string, key: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/envs"), { method: "DELETE", body: JSON.stringify({ key }) }); }
  /** One variable's value, secrets included (needs a read-and-write key). */
  revealProjectEnv(id: string, key: string) { return this.request<Record<string, unknown>>(this.projectPath(id, `/envs/reveal?key=${encodeURIComponent(key)}`)); }
  projectEnvHistory(id: string) { return this.request<Record<string, unknown>>(this.projectPath(id, "/envs/history")); }

  async listDomainInvoices(teamId = this.teamId): Promise<{ invoices: DomainInvoice[]; error?: boolean }> {
    return this.request(`/cli/domainprovider/invoices${teamQuery(teamId)}`);
  }

  async getDomainInvoice(id: string, teamId = this.teamId): Promise<{ invoice: DomainInvoice; registrations?: unknown[]; grandTotal?: number; error?: boolean }> {
    return this.request(`/cli/domainprovider/invoice/${encodeURIComponent(id)}${teamQuery(teamId)}`);
  }

  async getDomainInvoicePaymentUrl(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domainprovider/invoice/${encodeURIComponent(id)}/payment-url${teamQuery(teamId)}`);
  }

  async getPaymentUrl(id: string, currency?: DomainCurrency, teamId = this.teamId): Promise<PaymentUrl> {
    const result = await this.request<{ data: PaymentUrl }>(
      `/cli/domainprovider/invoice/${encodeURIComponent(id)}/payment-url${querySuffix({ currency, teamId })}`,
    );
    return result.data ?? result as unknown as PaymentUrl;
  }

  async payDomainInvoice(id: string, teamId = this.teamId): Promise<PaymentUrl> {
    const result = await this.request<{ data: PaymentUrl }>(
      "/cli/domainprovider/invoice/pay",
      { method: "POST", body: JSON.stringify({ invoiceId: id, ...(teamId ? { teamId } : {}) }) },
    );
    return result.data ?? result as unknown as PaymentUrl;
  }

  async bachsPayDomainInvoice(id: string, input: { currency?: string; baseCurrency?: string; paymentMethod?: string; teamId?: string } = {}): Promise<unknown> {
    return this.request("/cli/domainprovider/invoice/bachs-pay", { method: "POST", body: JSON.stringify({ invoiceId: id, ...input }) });
  }

  async polarPayDomainInvoice(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request("/cli/domainprovider/invoice/polar-pay", { method: "POST", body: JSON.stringify({ invoiceId: id, ...(teamId ? { teamId } : {}) }) });
  }

  async listPurchasedDomains(): Promise<{ domains: Array<Record<string, unknown>>; count: number }> {
    return this.request("/cli/purchased-domains");
  }

  async listInvoices(input: { status?: string; teamId?: string } = {}): Promise<InvoiceListResult> {
    return this.request(`/cli/invoices${querySuffix(input)}`);
  }

  async getInvoice(id: string, teamId = this.teamId): Promise<InvoiceDetailResult> {
    return this.request(`/cli/invoices/${encodeURIComponent(id)}${teamQuery(teamId)}`);
  }

  async createInvoice(input: CreateInvoiceInput): Promise<InvoiceDetailResult> {
    return this.request("/cli/invoices", { method: "POST", body: JSON.stringify(input) });
  }

  async createInvoicePaymentLink(id: string): Promise<PaymentLinkResult> {
    return this.request(`/cli/invoices/${encodeURIComponent(id)}/payment-link`, { method: "POST", body: JSON.stringify({}) });
  }

  async cancelDomainInvoice(id: string, teamId = this.teamId): Promise<unknown> {
    return this.request(`/cli/domainprovider/invoice/${encodeURIComponent(id)}/cancel${teamQuery(teamId)}`, { method: "POST", body: JSON.stringify({}) });
  }

  async deploy(input: DeployInput): Promise<unknown> {
    const cwd = resolve(input.cwd || process.cwd());
    const config = { ...(await readPxxlToml(cwd)), ...input };
    const archive = input.archivePath ? await readFile(input.archivePath) : await createProjectZip(cwd);
    const form = new FormData();
    const archiveBytes = archive instanceof Uint8Array ? archive : new Uint8Array(archive);
    const archivePart = archiveBytes.buffer.slice(archiveBytes.byteOffset, archiveBytes.byteOffset + archiveBytes.byteLength) as ArrayBuffer;
    form.append("file", new Blob([archivePart]), basename(input.archivePath || "pxxl-source.zip"));
    if (config.projectId) form.append("projectId", config.projectId);
    if (config.projectId) {
      if (config.name) form.append("name", config.name);
      if (config.domainChoice) form.append("domainChoice", config.domainChoice);
    } else {
      form.append("name", requiredConfig(config.name, "name"));
      form.append("domainChoice", requiredConfig(config.domainChoice, "domainChoice"));
    }
    form.append("environment", config.environment || "production");
    form.append("sourceShape", "clideploy");
    form.append("deploymentSource", "clideploy");
    for (const key of ["deployEnvironment", "port", "language", "framework", "packageManager", "installCommand", "buildCommand", "startCommand", "baseDirectory", "entryFile", "commitMessage"] as const) {
      const value = config[key];
      if (value !== undefined && value !== null && value !== "") form.append(key, String(value));
    }
    return this.request("/projects/spacedrop", { method: "POST", body: form, skipContentType: true });
  }

  /** @internal The full API URL for a path (used by connections that are not fetch, like tunnels). */
  apiURL(path: string): string {
    if (!path.startsWith("/")) throw new Error("Pxxl request path must start with /");
    return `${this.baseUrl}${path}`;
  }

  /** @internal The Authorization header for connections that are not fetch. */
  authHeaders(): Record<string, string> {
    return this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {};
  }

  async request<T = unknown>(path: string, init: PxxlRequestOptions = {}): Promise<T> {
    if (!path.startsWith("/")) throw new Error("Pxxl request path must start with /");
    const response = await this.rawRequest(path, init);
    const data = await response.json().catch(() => ({}));
    return data as T;
  }

  async rawRequest(path: string, init: PxxlRequestOptions = {}): Promise<Response> {
    if (!path.startsWith("/")) throw new Error("Pxxl request path must start with /");
    const headers = new Headers(init.headers);
    if (this.apiKey) headers.set("Authorization", `Bearer ${this.apiKey}`);
    if (!init.skipContentType && init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    let response: Response;
    try {
      response = await this.fetchImpl(`${this.baseUrl}${path}`, { ...init, headers });
    } catch (error) {
      const cause = error instanceof Error && error.message ? ` (${error.message})` : "";
      throw new PxxlAPIError(`Could not reach Pxxl Gateway${cause}. Check your internet connection and try again.`, 0, { cause: error instanceof Error ? error.message : String(error) });
    }
    if (!response.ok) {
      let details: unknown = null;
      try {
        details = await response.json();
      } catch {
        details = await response.text().catch(() => "");
      }
      const record = typeof details === "object" && details ? (details as { message?: unknown; error?: unknown }) : {};
      const base = record.message !== undefined ? String(record.message) : `Pxxl request failed with ${response.status}`;
      // Add the server's error detail when it says more than the message.
      const detail = typeof record.error === "string" && record.error && !base.includes(record.error) ? `: ${record.error}` : "";
      const message = `${base}${detail}`;
      throw new PxxlAPIError(message, response.status, details);
    }
    return response;
  }

  async mcpRPC<T = Record<string, unknown>>(
    method: string,
    params?: Record<string, unknown>,
    endpoint = PXXL_MCP_ENDPOINT,
  ): Promise<T> {
    if (!this.apiKey) throw new Error("Pxxl MCP requires an API key");
    const response = await this.fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        "MCP-Protocol-Version": PXXL_MCP_PROTOCOL_VERSION,
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: `pxxl-sdk-${Date.now()}`,
        method,
        ...(params ? { params } : {}),
      }),
    });
    const payload = await response.json().catch(() => ({})) as { result?: T; error?: { message?: string } };
    if (!response.ok || payload.error || payload.result === undefined) {
      throw new PxxlAPIError(payload.error?.message || `Pxxl MCP request failed with ${response.status}`, response.status, payload.error || payload);
    }
    return payload.result;
  }
}

export const PxxlCDN = PxxlClient;
export const PxxlCDNError = PxxlAPIError;

/**
 * Unified platform client. Flat PxxlClient methods remain available for
 * compatibility, while grouped resources keep larger integrations readable.
 */
export class Pxxl extends PxxlClient {
  readonly identity: PxxlIdentity;
  readonly api: PxxlRawAPI;
  readonly assets: PxxlAssets;
  readonly cdn: PxxlAssets;
  readonly storage: PxxlStorage;
  readonly analytics: PxxlAnalytics;
  readonly projects: PxxlProjects;
  readonly env: PxxlEnvironmentVariables;
  readonly environments: PxxlEnvironmentVariables;
  readonly deployments: PxxlDeployments;
  readonly domains: PxxlDomains;
  readonly customers: PxxlCustomers;
  readonly invoices: PxxlInvoices;
  readonly billing: PxxlBilling;
  readonly cronjobs: PxxlCronJobs;
  readonly cron: PxxlCronJobs;
  readonly teams: PxxlTeams;
  readonly databases: PxxlDatabases;
  readonly mcp: PxxlMCP;
  readonly tools: PxxlTools;
  readonly tunnels: PxxlTunnels;
  readonly webhooks: PxxlWebhooks;
  readonly servers: PxxlServers;
  /** Domain reselling with a reseller key (Pro and up), charged to your wallet. */
  readonly reseller: PxxlReseller;
  /** Isolated Linux sandboxes, billed per second from your wallet (Plus and up). */
  readonly sandboxes: PxxlSandboxes;

  constructor(options: PxxlClientOptions = {}) {
    super(options);
    const resellerKey = (options.resellerKey || (typeof process !== "undefined" ? process.env?.PXXL_RESELLER_KEY : "") || "").trim();
    this.reseller = new PxxlReseller(resellerKey ? new PxxlClient({ ...options, apiKey: resellerKey }) : this);
    this.servers = new PxxlServers(this, (options.teamId || "").trim() || undefined);
    this.sandboxes = new PxxlSandboxes(this, (options.teamId || "").trim() || undefined);
    this.tools = new PxxlTools(this);
    this.tunnels = new PxxlTunnels(this);
    this.webhooks = new PxxlWebhooks(this);
    this.identity = new PxxlIdentity(this);
    this.api = new PxxlRawAPI(this);
    this.assets = new PxxlAssets(this);
    this.cdn = this.assets;
    this.storage = new PxxlStorage(this);
    this.analytics = new PxxlAnalytics(this);
    this.projects = new PxxlProjects(this);
    this.env = new PxxlEnvironmentVariables(this);
    this.environments = this.env;
    this.deployments = new PxxlDeployments(this);
    this.domains = new PxxlDomains(this);
    this.customers = new PxxlCustomers(this);
    this.invoices = new PxxlInvoices(this);
    this.billing = new PxxlBilling(this);
    this.cronjobs = new PxxlCronJobs(this);
    this.cron = this.cronjobs;
    this.teams = new PxxlTeams(this);
    this.databases = new PxxlDatabases(this);
    this.mcp = new PxxlMCP({
      apiKey: options.mcpApiKey || options.apiKey,
      endpoint: options.mcpEndpoint,
      fetchImpl: options.fetchImpl,
    });
  }
}

export {
  PxxlAnalytics,
  PxxlAssets,
  PxxlBilling,
  PxxlCronJobs,
  PxxlCustomers,
  PxxlDatabases,
  PxxlDeployments,
  PxxlDomains,
  PxxlEnvironmentVariables,
  PxxlIdentity,
  PxxlInvoices,
  PxxlMCP,
  PxxlRawAPI,
  PxxlProjects,
  PxxlStorage,
  PxxlTeams,
};

export const defaultPxxlIgnore = [
  ".git",
  ".git/**",
  "node_modules",
  "node_modules/**",
  ".env",
  ".env.*",
  "*.log",
  "dist",
  "dist/**",
  "build",
  "build/**",
  ".next",
  ".next/**",
  ".turbo",
  ".turbo/**",
  ".cache",
  ".cache/**",
  ".config/pxxl",
  ".config/pxxl/**",
  ".pxxlignore",
  "pxxl-source.zip",
];

export async function createProjectZip(cwd: string): Promise<Uint8Array> {
  const root = resolve(cwd);
  const matcher = ignore().add(defaultPxxlIgnore);
  try {
    matcher.add((await readFile(join(root, ".pxxlignore"), "utf8")).split(/\r?\n/));
  } catch {
    // no local ignore file
  }
  const files: Record<string, Uint8Array> = {};
  const limits = { count: 0, bytes: 0 };
  await collectFiles(root, root, matcher, files, limits);
  if (Object.keys(files).length === 0) throw new Error("No deployable files found after applying .pxxlignore");
  return zipSync(files, { level: 6, mtime: new Date(Date.UTC(1980, 0, 1)) });
}

async function collectFiles(root: string, dir: string, matcher: ReturnType<typeof ignore>, files: Record<string, Uint8Array>, limits: { count: number; bytes: number }) {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    const rel = relative(root, full).replace(/\\/g, "/");
    if (!rel || matcher.ignores(rel) || matcher.ignores(`${rel}/`)) continue;
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      await collectFiles(root, full, matcher, files, limits);
      continue;
    }
    if (!entry.isFile()) continue;
    if (looksSensitive(rel)) throw new Error(`Refusing to package sensitive file: ${rel}`);
    const bytes = await readFile(full);
    limits.count += 1;
    limits.bytes += bytes.byteLength;
    if (limits.count > MAX_DEPLOY_FILES) throw new Error(`Refusing to package more than ${MAX_DEPLOY_FILES} files. Add entries to .pxxlignore.`);
    if (limits.bytes > MAX_DEPLOY_SOURCE_BYTES) throw new Error(`Refusing to package more than ${Math.round(MAX_DEPLOY_SOURCE_BYTES / 1024 / 1024)} MiB of source files. Add entries to .pxxlignore.`);
    files[rel] = new Uint8Array(bytes);
  }
}

function looksSensitive(path: string): boolean {
  const lower = path.toLowerCase();
  return lower.endsWith(".pem") || lower.endsWith(".key") || lower.includes("id_rsa") || lower.includes("service-account") || lower.includes("credentials.json");
}

export async function readPxxlToml(cwd: string): Promise<DeployConfig> {
  try {
    return parseToml(await readFile(join(cwd, "pxxl.toml"), "utf8")) as DeployConfig;
  } catch {
    return {};
  }
}

export async function writeDefaultPxxlFiles(cwd: string, config: DeployConfig) {
  await writeFile(join(cwd, "pxxl.toml"), stringifyToml(config as Record<string, unknown>));
  await writeFile(join(cwd, ".pxxlignore"), `${defaultPxxlIgnore.join("\n")}\n`);
}

export async function copyBoilerplate(name: string, destination: string, repoRoot = resolve(dirname(new URL(import.meta.url).pathname), "..")) {
  const src = join(repoRoot, "boilerplates", name);
  if (!(await exists(src))) throw new Error(`Unknown boilerplate: ${name}`);
  await copyDirectory(src, destination);
}

export async function readBoilerplateManifest(name: string, repoRoot = resolve(dirname(new URL(import.meta.url).pathname), "..")): Promise<BoilerplateManifest | undefined> {
  try {
    const data = await readFile(join(repoRoot, "boilerplates", name, "pxxl.boilerplate.json"), "utf8");
    return JSON.parse(data) as BoilerplateManifest;
  } catch {
    return undefined;
  }
}

async function copyDirectory(src: string, dest: string) {
  await mkdir(dest, { recursive: true });
  for (const entry of await readdir(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dest, entry.name);
    if (entry.isDirectory()) await copyDirectory(from, to);
    else if (entry.isFile()) await copyFile(from, to);
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

export async function saveAuthConfig(apiKey: string, _baseUrl?: string) {
  const existing = await readStoredAuthConfig();
  const path = configPath();
  await mkdir(dirname(path), { recursive: true });
  const { baseUrl: _ignored, ...rest } = existing;
  await writeFile(path, JSON.stringify({ ...rest, apiKey }, null, 2), { mode: 0o600 });
  await chmod(path, 0o600).catch(() => undefined);
}

export async function saveTeamSelection(teamId?: string) {
  const existing = await readStoredAuthConfig();
  const next = { ...existing, selectedTeamId: teamId || undefined };
  const { baseUrl: _ignored, ...stored } = next;
  if (!stored.apiKey && !stored.selectedTeamId && !stored.resellerKey) return clearAuthConfig();
  const path = configPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(stored, null, 2), { mode: 0o600 });
  await chmod(path, 0o600).catch(() => undefined);
}

/** Store a reseller key (pxxl_rsl_...) next to the CLI's API key; pass "" to remove it. */
export async function saveResellerKey(resellerKey: string) {
  const existing = await readStoredAuthConfig();
  const { baseUrl: _ignored, ...rest } = existing;
  const next = { ...rest, resellerKey: resellerKey.trim() || undefined };
  if (!next.apiKey && !next.selectedTeamId && !next.resellerKey) return clearAuthConfig();
  const path = configPath();
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(next, null, 2), { mode: 0o600 });
  await chmod(path, 0o600).catch(() => undefined);
}

/** The reseller key: PXXL_RESELLER_KEY, then the stored one. */
export async function readResellerKey(): Promise<string | undefined> {
  return process.env.PXXL_RESELLER_KEY || (await readStoredAuthConfig()).resellerKey || undefined;
}

export async function readAuthConfig(): Promise<{ apiKey?: string; selectedTeamId?: string }> {
  const stored = await readStoredAuthConfig();
  return {
    apiKey: process.env.PXXL_API_KEY || stored.apiKey,
    selectedTeamId: process.env.PXXL_TEAM_ID || stored.selectedTeamId,
  };
}

async function readStoredAuthConfig(): Promise<{ apiKey?: string; baseUrl?: string; selectedTeamId?: string; resellerKey?: string }> {
  try {
    return JSON.parse(await readFile(configPath(), "utf8"));
  } catch {
    return {};
  }
}

export async function clearAuthConfig() {
  await rm(configPath(), { force: true });
}

export function configPath(): string {
  return join(process.env.XDG_CONFIG_HOME || join(homedir(), ".config"), "pxxl", "config.json");
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function requiredConfig(value: string | undefined, key: string): string {
  if (!value || !String(value).trim()) throw new Error(`Missing ${key}. Add it to pxxl.toml or pass a CLI flag.`);
  return String(value).trim();
}

function querySuffix(input: object): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  return params.size ? `?${params.toString()}` : "";
}

function teamQuery(teamId?: string): string {
  return teamId && teamId.trim() ? `?teamId=${encodeURIComponent(teamId.trim())}` : "";
}

function queryString(values: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  return params.size ? `?${params.toString()}` : "";
}
