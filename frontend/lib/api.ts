import type { TextKey } from "./i18n/text";
// API Configuration and Helper Functions
import type { PaletteId } from "./colorPalettes";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

/**
 * The text to show for a server error on one field. Most messages are complete
 * sentences. Only the general ones ("This field is required.") need the field's
 * name, written as normal words: "donor_name" becomes "Donor name".
 */
function readableFieldError(field: string, message: string): string {
  if (field === "non_field_errors" || !/^(This |Ensure |A valid |Enter |Invalid |Not a |")/.test(message)) return message;
  const name = field.replace(/_/g, " ");
  return `${name.charAt(0).toUpperCase()}${name.slice(1)}: ${message}`;
}

/**
 * Error class preserving HTTP status and DRF field-level validation errors.
 */
export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;
  isNetworkError: boolean;
  isTimeout: boolean;
  code: string;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
    isNetworkError = false,
    isTimeout = false,
    code = "",
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
    this.code = code;
  }
}

let apiOfflineFlag =
  typeof navigator !== "undefined" ? !navigator.onLine : false;

export function setOfflineMode(offline: boolean) {
  apiOfflineFlag = offline;
}

export function isCurrentlyOffline(): boolean {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return true;
  }
  return apiOfflineFlag;
}

export function isOfflineError(err: unknown): boolean {
  return err instanceof ApiError && err.code === "OFFLINE";
}

if (typeof window !== "undefined") {
  window.addEventListener("offline", () => {
    apiOfflineFlag = true;
  });
}

export function isNetworkApiError(err: unknown): boolean {
  if (err instanceof ApiError) {
    return err.isNetworkError || err.isTimeout || err.code === "OFFLINE";
  }
  if (err instanceof TypeError) {
    return true;
  }
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return true;
  }
  return false;
}

const EXTERNAL_CONNECTIVITY_PROBES = [
  "https://www.gstatic.com/generate_204",
  "https://www.cloudflare.com/cdn-cgi/trace",
];

export function isLoopbackEnvironment(): boolean {
  if (typeof window === "undefined") return false;
  const host = window.location.hostname;
  const pageIsLoopback =
    host === "localhost" || host === "127.0.0.1" || host === "[::1]";
  const apiIsLoopback =
    /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i.test(
      API_BASE_URL,
    ) || API_BASE_URL.startsWith("/");
  return pageIsLoopback && apiIsLoopback;
}

async function probeSingleExternalUrl(
  url: string,
  timeoutMs: number,
): Promise<void> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    await fetch(url, {
      method: "GET",
      mode: "no-cors",
      cache: "no-store",
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function checkInternetReachability(timeoutMs = 5000): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return false;
  }
  try {
    await Promise.any(
      EXTERNAL_CONNECTIVITY_PROBES.map((url) =>
        probeSingleExternalUrl(url, timeoutMs),
      ),
    );
    return true;
  } catch {
    return false;
  }
}

/**
 * Pure connectivity probe returning true when both internet (on loopback dev
 * hosts) and the backend API respond. State transitions and failure debouncing
 * are managed centrally by useNetworkStatus.ts.
 */
export async function checkServerConnectivity(
  timeoutMs = 5000,
): Promise<boolean> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return false;
  }

  // On localhost dev environments (e.g. Docker/WSL loopback), turning off Wi-Fi
  // leaves localhost:8000 returning 200 OK while navigator.onLine may stay true.
  // Verify actual external internet reachability so real disconnects are caught.
  if (isLoopbackEnvironment()) {
    const hasInternet = await checkInternetReachability(timeoutMs);
    if (!hasInternet) {
      return false;
    }
  }

  try {
    const res = await fetchWithTimeout(
      `${API_BASE_URL}/theme/`,
      {
        method: "GET",
        cache: "no-store",
        headers: { Accept: "application/json" },
      },
      timeoutMs,
      true,
    );
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

function dispatchNetworkStatus(reachable: boolean) {
  if (typeof window === "undefined") return;
  apiOfflineFlag = !reachable;
  window.dispatchEvent(
    new CustomEvent("api:network_status", { detail: { reachable } }),
  );
}

function dispatchNetworkSuspect() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("api:network_suspect"));
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000,
  allowWhenOffline = false,
): Promise<Response> {
  if (!allowWhenOffline && isCurrentlyOffline()) {
    dispatchNetworkStatus(false);
    throw new ApiError(
      "No internet connection. Operations are paused until you are back online.",
      0,
      {},
      true,
      false,
      "OFFLINE",
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const callerSignal = options.signal;
  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort();
    } else {
      callerSignal.addEventListener("abort", () => controller.abort(), {
        once: true,
      });
    }
  }

  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    if (
      response.status === 502 ||
      response.status === 503 ||
      response.status === 504
    ) {
      if (!allowWhenOffline) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          dispatchNetworkStatus(false);
        } else {
          dispatchNetworkSuspect();
        }
      }
    } else if (!allowWhenOffline && (!isLoopbackEnvironment() || !apiOfflineFlag)) {
      // On loopback hosts, do not let a local 200 OK override a confirmed internet outage.
      // Full recovery is verified exclusively via checkServerConnectivity().
      apiOfflineFlag = false;
      if (!isLoopbackEnvironment()) {
        dispatchNetworkStatus(true);
      }
    }
    return response;
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    if (!callerSignal?.aborted && !allowWhenOffline) {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        dispatchNetworkStatus(false);
      } else {
        // Trigger a confirmed connectivity probe instead of locking the entire app
        // on a single transient reload, slow query, or navigation-canceled fetch.
        dispatchNetworkSuspect();
      }
    }
    if (isAbort) {
      throw new ApiError(
        "Request timed out. Please check your connection and try again.",
        408,
        {},
        true,
        true,
        "TIMEOUT",
      );
    }
    throw new ApiError(
      "No internet connection. Operations are paused until you are back online.",
      0,
      {},
      true,
      false,
      "OFFLINE",
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

// Types based on Django models
export interface User {
  id: number;
  username: string;
  email: string;
  role: "ADMIN" | "ORG_ADMIN" | "DONOR";
  phone_number: string;
  first_name?: string;
  last_name?: string;
}

export interface DonorUser {
  id: number;
  username: string;
  email: string;
  first_name?: string;
  last_name?: string;
  phone_number: string;
  date_joined: string;
  donations_count: number;
}

export interface AuthResponse {
  access: string;
  refresh: string;
  user?: User; // Optional because standard JWT response might only have tokens, but we'll try to include user or fetch it separately
}

export interface RegisterUserData {
  username: string;
  email: string;
  password: string;
  password2: string;
  phone_number: string;
  first_name: string;
  last_name: string;
}

export interface RegisterOrgAdminData extends RegisterUserData {
  organization_name: string;
  organization_type?: string;
}

export interface OrgAdminInviteData {
  username: string;
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  phone_number?: string;
}

export interface AdminApprovalRequest {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  phone_number: string;
  approval_status: "PENDING" | "APPROVED" | "REJECTED";
  organization_name: string;
  organization_type: string;
  rejection_reason?: string;
  approval_requested_at?: string;
  approval_decided_at?: string;
  approval_decided_by_username?: string;
}

export interface ApprovalActionResponse {
  message?: string;
  user?: AdminApprovalRequest;
}

interface ApiListResponse<T> {
  count?: number;
  results?: T[];
  next?: string | null;
}

function unwrapListResponse<T>(response: ApiListResponse<T> | T[]): T[] {
  return Array.isArray(response) ? response : response.results || [];
}

/** The API sends long lists in pages. This loads all of them, so nothing is missing. */
async function fetchEveryPage<T>(endpoint: string): Promise<T[]> {
  const loadPage = (page: number) =>
    fetchAPI<ApiListResponse<T> | T[]>(
      `${endpoint}${endpoint.includes("?") ? "&" : "?"}page_size=100&page=${page}`,
    );
  const first = await loadPage(1);
  const rows = unwrapListResponse(first);
  if (Array.isArray(first) || !first.next || rows.length === 0) return rows;

  const pageCount = Math.ceil((first.count ?? 0) / rows.length);
  const otherPages = await Promise.all(
    Array.from({ length: pageCount - 1 }, (_, index) => loadPage(index + 2)),
  );
  return rows.concat(...otherPages.map((page) => unwrapListResponse(page)));
}

export interface NeedItem {
  id: number;
  section: number;
  name: string;
  priority: "CRITICAL" | "ESSENTIAL" | "NICE";
  quantity_required: number;
  quantity_received: number;
  quantity_confirmed: number;
  unit: "UNIT" | "BOX" | "KG" | "LITER";
  description: string;
  created_at: string;
  section_detail?: {
    id: number;
    name: string;
    organization: number;
    organization_name: string;
    created_by?: number;
    created_by_username?: string;
    created_by_role?: "ADMIN" | "ORG_ADMIN" | "DONOR";
  };
}

export interface Section {
  id: number;
  organization: number;
  name: string;
  head_of_section: string;
  needs: NeedItem[];
  created_by?: number;
  created_by_username?: string;
  created_by_role?: "ADMIN" | "ORG_ADMIN" | "DONOR";
}

/** Sort sections alphabetically by name (case-insensitive, natural numeric order). */
export function sortSectionsByName<T extends { name: string }>(sections: T[]): T[] {
  return [...sections].sort((a, b) =>
    (a.name || "").trim().localeCompare((b.name || "").trim(), undefined, {
      sensitivity: "base",
      numeric: true,
    }),
  );
}

export interface Organization {
  id: number;
  name: string;
  registration_number: string;
  address?: string;
  district: string;
  org_type?:
    | "HOSPITAL"
    | "CLINIC"
    | "SCHOOL"
    | "NGO"
    | "CHARITY"
    | "GOVERNMENT"
    | "OTHER";
  description?: string;
  phone?: string;
  email_contact?: string;
  website?: string;
  established_year?: number;
  latitude?: number | null;
  longitude?: number | null;
  sections: Section[];
}

export interface DocumentUpload {
  id: number;
  uploaded_by: number;
  organization: number;
  file: string;
  uploaded_at: string;
  status: "PENDING" | "PROCESSED" | "APPROVED" | "FAILED";
  ai_extracted_json: Record<string, unknown> | null;
  /** The sections and items that approving this document will create */
  review_sections: {
    name: string;
    items: Pick<
      NeedItem,
      "name" | "priority" | "quantity_required" | "unit" | "description"
    >[];
  }[];
}

export interface Donation {
  id: number;
  donor: number | null;
  need_item: number;
  quantity: number;
  status: "PENDING" | "CONFIRMED" | "FULFILLED" | "CANCELLED";
  message: string;
  estimated_delivery_date: string | null;
  created_at: string;
  donor_type: "private" | "organization";
  donor_name: string;
  donor_contact: string;
  donor_organization: string;
  donor_address: string;
  donor_email: string;
  donor_phone: string;
  organization_name?: string;
  organization_program?: string;
  organization_officer_name?: string;
  organization_officer_designation?: string;
  organization_officer_contact?: string;
  organization_email?: string;
  government_department?: string;
  government_program?: string;
  government_officer_name?: string;
  government_officer_designation?: string;
  government_officer_contact?: string;
  government_email?: string;
  donation_letter_file: string | null;
  confirmed_by_name?: string;
  confirmed_by_role?: string;
  cancelled_by_name?: string;
  cancelled_by_role?: string;
  cancellation_reason?: string;
  cancelled_at?: string;
  received_by_name?: string;
  received_by_role?: string;
  received_at?: string;
  need_item_detail?: {
    id: number;
    name: string;
    unit: string;
  };
}

// Helper to decode JWT payload without external library
export function parseJwtPayload(token: string): { exp?: number; [key: string]: unknown } | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2))
        .join("")
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

export function isTokenExpired(token: string): boolean {
  const payload = parseJwtPayload(token);
  if (!payload || !payload.exp) return true;
  // Expired if current time is within 15 seconds of expiration
  return Date.now() >= payload.exp * 1000 - 15000;
}

interface RefreshResult {
  token: string | null;
  invalidSession: boolean;
}

// Token refresh mutex to prevent duplicate concurrent refresh requests
let refreshPromise: Promise<RefreshResult> | null = null;

async function refreshAccessTokenWithStatus(): Promise<RefreshResult> {
  if (typeof window === "undefined") {
    return { token: null, invalidSession: false };
  }

  const refreshToken = localStorage.getItem("refreshToken");
  if (!refreshToken) {
    return { token: null, invalidSession: true };
  }

  if (isTokenExpired(refreshToken)) {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    return { token: null, invalidSession: true };
  }

  if (refreshPromise) {
    return refreshPromise;
  }

  const refresh = async (): Promise<RefreshResult> => {
    // A refresh token works only once. If another tab already used this one
    // (or the user logged in again or out), take what is saved now.
    const replacedElsewhere = (): RefreshResult | null => {
      if (localStorage.getItem("refreshToken") === refreshToken) return null;
      const savedToken = localStorage.getItem("accessToken");
      return { token: savedToken, invalidSession: !savedToken };
    };
    const replaced = replacedElsewhere();
    if (replaced) return replaced;

    try {
      const response = await fetchWithTimeout(
        `${API_BASE_URL}/auth/refresh/`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ refresh: refreshToken }),
        },
        10000,
      );

      if (response.ok) {
        const data = await response.json();
        const newAccessToken = data.access;
        localStorage.setItem("accessToken", newAccessToken);
        // Important: SimpleJWT rotates refresh tokens if ROTATE_REFRESH_TOKENS=True. Save new refresh token!
        if (data.refresh) {
          localStorage.setItem("refreshToken", data.refresh);
        }
        return { token: newAccessToken, invalidSession: false };
      }

      // Clear tokens only when the refresh token is actually rejected (400/401/403)
      if (
        response.status === 400 ||
        response.status === 401 ||
        response.status === 403
      ) {
        const replaced = replacedElsewhere();
        if (replaced) return replaced;
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        return { token: null, invalidSession: true };
      }

      return { token: null, invalidSession: false };
    } catch (error) {
      console.warn("Token refresh network failure:", error);
      return { token: null, invalidSession: false };
    }
  };

  // The lock makes tabs take turns. Browsers without it fall back to the check above.
  const takeTurn = async (): Promise<RefreshResult> =>
    navigator.locks
      ? await navigator.locks.request("needmap-token-refresh", refresh)
      : await refresh();
  refreshPromise = takeTurn().finally(() => {
    refreshPromise = null;
  });

  return refreshPromise;
}

// Token refresh function
export async function refreshAccessToken(): Promise<string | null> {
  const result = await refreshAccessTokenWithStatus();
  return result.token;
}

const PUBLIC_ENDPOINTS = [
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/token",
  "/auth/forgot-password",
  "/auth/reset-password",
  "/needs",
  "/organizations",
  "/sections",
  "/stats",
  "/theme",
  "/donations/public_recent",
  "/donations/public_impact",
  "/search",
];

function isEndpointPublic(endpoint: string): boolean {
  // /auth/me specifically requires an authenticated session
  if (endpoint.startsWith("/auth/me")) {
    return false;
  }
  return PUBLIC_ENDPOINTS.some((prefix) => endpoint.startsWith(prefix));
}

interface FetchAPIOptions extends RequestInit {
  timeoutMs?: number;
  /** Return the raw file instead of reading the response as JSON */
  asBlob?: boolean;
}

// API Functions
async function fetchAPI<T>(
  endpoint: string,
  options?: FetchAPIOptions,
): Promise<T> {
  const { timeoutMs = 15000, asBlob = false, ...fetchOptions } = options || {};
  const isFormData =
    typeof FormData !== "undefined" && fetchOptions.body instanceof FormData;
  const isPublic = isEndpointPublic(endpoint);

  // Get token from localStorage if available
  let token: string | null = null;
  if (typeof window !== "undefined") {
    token = localStorage.getItem("accessToken");
    const refreshToken = localStorage.getItem("refreshToken");

    // Proactively refresh access token before firing request if expired or close to expiring
    if (token && isTokenExpired(token)) {
      if (refreshToken && !isTokenExpired(refreshToken)) {
        const refreshResult = await refreshAccessTokenWithStatus();
        if (refreshResult.token) {
          token = refreshResult.token;
        } else if (refreshResult.invalidSession) {
          token = null;
          localStorage.removeItem("accessToken");
          localStorage.removeItem("refreshToken");
          window.dispatchEvent(new Event("auth:session_expired"));
        } else {
          token = null;
          if (!isPublic) {
            throw new ApiError(
              "Unable to reach the server. Please check your internet connection.",
              0,
              {},
              true,
              false,
            );
          }
        }
      } else {
        token = null;
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        window.dispatchEvent(new Event("auth:session_expired"));
      }
    }
  }

  // If endpoint requires authentication and there is no valid token, prevent doomed request
  if (!token && !isPublic) {
    throw new ApiError(
      "Authentication required: Session expired or not logged in",
      401,
    );
  }

  const baseHeaders: Record<string, string> = isFormData
    ? {}
    : { "Content-Type": "application/json" };

  const headers: HeadersInit = {
    ...baseHeaders,
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(fetchOptions.headers as Record<string, string>),
  };

  const fullUrl = `${API_BASE_URL}${endpoint}`;
  console.debug(`[API] Fetching: ${fullUrl}`);
  let response = await fetchWithTimeout(
    fullUrl,
    {
      ...fetchOptions,
      headers,
    },
    timeoutMs,
  );

  // If we get a 401 fallback (e.g. backend revoked token unexpectedly) and have a refresh token, try to refresh and retry
  if (response.status === 401 && typeof window !== "undefined") {
    const refreshToken = localStorage.getItem("refreshToken");
    if (refreshToken && !isTokenExpired(refreshToken)) {
      const refreshResult = await refreshAccessTokenWithStatus();
      if (refreshResult.token) {
        // Retry with new token
        const retryHeaders: HeadersInit = {
          ...baseHeaders,
          Authorization: `Bearer ${refreshResult.token}`,
          ...(fetchOptions.headers as Record<string, string>),
        };
        response = await fetchWithTimeout(
          fullUrl,
          {
            ...fetchOptions,
            headers: retryHeaders,
          },
          timeoutMs,
        );
      } else if (refreshResult.invalidSession) {
        // Refresh token failed/expired; clear tokens and notify auth context
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        window.dispatchEvent(new Event("auth:session_expired"));

        // Only retry anonymously if endpoint is known to be public
        if (isPublic && (!fetchOptions.method || fetchOptions.method === "GET")) {
          const publicHeaders = { ...(fetchOptions.headers as Record<string, string>) };
          delete publicHeaders["Authorization"];
          delete publicHeaders["authorization"];
          response = await fetchWithTimeout(
            fullUrl,
            {
              ...fetchOptions,
              headers: publicHeaders,
            },
            timeoutMs,
          );
        }
      }
    } else {
      // No refresh token available; notify auth context
      localStorage.removeItem("accessToken");
      localStorage.removeItem("refreshToken");
      window.dispatchEvent(new Event("auth:session_expired"));

      // Only retry anonymously if endpoint is known to be public
      if (isPublic && (!fetchOptions.method || fetchOptions.method === "GET")) {
        const publicHeaders = { ...(fetchOptions.headers as Record<string, string>) };
        delete publicHeaders["Authorization"];
        delete publicHeaders["authorization"];
        response = await fetchWithTimeout(
          fullUrl,
          {
            ...fetchOptions,
            headers: publicHeaders,
          },
          timeoutMs,
        );
      }
    }
  }

  if (!response.ok) {
    const errorText = await response.text();
    let errorMessage =
      response.status >= 500
        ? "Server error occurred. Please try again shortly."
        : "Something went wrong. Please try again.";
    const fieldErrors: Record<string, string> = {};
    try {
      const errorJson = JSON.parse(errorText);
      if (errorJson.detail) {
        errorMessage = errorJson.detail;
      } else if (errorJson.error) {
        errorMessage = errorJson.error;
      } else if (errorJson.message) {
        errorMessage = errorJson.message;
      } else {
        // Django REST Framework returns field-level errors like {"password": ["Too common."]}
        const messages: string[] = [];
        for (const [field, errors] of Object.entries(errorJson)) {
          if (Array.isArray(errors)) {
            const joined = (errors as string[]).join(", ");
            fieldErrors[field] = joined;
            messages.push(readableFieldError(field, joined));
          } else if (typeof errors === "string") {
            fieldErrors[field] = errors;
            messages.push(readableFieldError(field, errors));
          }
        }
        if (messages.length > 0) {
          errorMessage = messages.join("\n");
        }
      }
    } catch {}

    throw new ApiError(errorMessage, response.status, fieldErrors);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  if (asBlob) return (await response.blob()) as T;
  return response.json();
}

// --- AUTH FUNCTIONS (Phase 2: Real Backend) ---

export async function loginUser(
  username: string,
  password: string,
): Promise<AuthResponse> {
  return fetchAPI<AuthResponse>("/auth/login/", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function registerUser(
  data: RegisterUserData,
): Promise<AuthResponse> {
  return fetchAPI<AuthResponse>("/auth/register/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function registerOrgAdmin(
  data: RegisterOrgAdminData,
): Promise<AuthResponse> {
  return fetchAPI<AuthResponse>("/auth/register-org-admin/", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export async function getAdminApprovals(): Promise<AdminApprovalRequest[]> {
  const response = await fetchAPI<
    ApiListResponse<AdminApprovalRequest> | AdminApprovalRequest[]
  >("/admin/approvals/", {
    method: "GET",
  });
  return unwrapListResponse(response);
}

export async function approveOrgAdmin(
  userId: number,
): Promise<ApprovalActionResponse> {
  return fetchAPI<ApprovalActionResponse>(
    `/admin/approvals/${userId}/approve/`,
    {
      method: "POST",
    },
  );
}

export async function rejectOrgAdmin(
  userId: number,
  reason: string,
): Promise<ApprovalActionResponse> {
  return fetchAPI<ApprovalActionResponse>(
    `/admin/approvals/${userId}/reject/`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    },
  );
}

export async function getApprovedOrgAdmins(): Promise<AdminApprovalRequest[]> {
  const response = await fetchAPI<
    ApiListResponse<AdminApprovalRequest> | AdminApprovalRequest[]
  >("/admin/approvals/approved_list/", {
    method: "GET",
  });
  return unwrapListResponse(response);
}

export async function getRejectedOrgAdmins(): Promise<AdminApprovalRequest[]> {
  const response = await fetchAPI<
    ApiListResponse<AdminApprovalRequest> | AdminApprovalRequest[]
  >("/admin/approvals/rejected_list/", {
    method: "GET",
  });
  return unwrapListResponse(response);
}

export async function getCurrentUser(): Promise<User> {
  return fetchAPI<User>("/auth/me/", {
    method: "GET",
  });
}

export async function forgotPassword(email: string): Promise<{ message: string }> {
  return fetchAPI<{ message: string }>("/auth/forgot-password/", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export async function resetPassword(payload: {
  uid: string;
  token: string;
  new_password: string;
}): Promise<{ message: string }> {
  return fetchAPI<{ message: string }>("/auth/reset-password/", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateCurrentUser(data: {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone_number?: string;
  current_password?: string;
  new_password?: string;
  new_password2?: string;
}): Promise<User> {
  const { tokens, ...user } = await fetchAPI<
    User & { tokens?: { access: string; refresh: string } }
  >("/auth/me/", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
  // A password change ends all sessions and returns a new one for this browser
  if (tokens) {
    localStorage.setItem("accessToken", tokens.access);
    localStorage.setItem("refreshToken", tokens.refresh);
  }
  return user;
}

/** End the session on the server too, so a copied token stops working. */
export function logoutUser(): void {
  const refresh = localStorage.getItem("refreshToken");
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  if (!refresh) return;
  // Logging out must work offline as well, so nobody waits for this
  void fetch(`${API_BASE_URL}/auth/logout/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh }),
    keepalive: true,
  }).catch(() => undefined);
}

// --- END AUTH FUNCTIONS ---

// Organizations
export const getOrganizations = async (all?: boolean) => {
  const query = all ? "?all=true" : "";
  return fetchEveryPage<Organization>(`/organizations/${query}`);
};
export const getOrganization = (id: number) =>
  fetchAPI<Organization>(`/organizations/${id}/`);
export const getOrganizationHierarchy = (id: number) =>
  fetchAPI<Organization>(`/organizations/${id}/hierarchy/`);
export const createOrganization = (data: Partial<Organization>) =>
  fetchAPI<Organization>("/organizations/", {
    method: "POST",
    body: JSON.stringify(data),
  });
export const updateOrganization = (id: number, data: Partial<Organization>) =>
  fetchAPI<Organization>(`/organizations/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
export const deleteOrganization = (id: number) =>
  fetchAPI(`/organizations/${id}/`, { method: "DELETE" });

export const getOrgAdmins = async (orgId: number) => {
  const response = await fetchAPI<ApiListResponse<User> | User[]>(
    `/organizations/${orgId}/admins/`,
  );
  return unwrapListResponse(response);
};

export const inviteOrgAdmin = (orgId: number, data: OrgAdminInviteData) =>
  fetchAPI<{ message?: string }>(`/organizations/${orgId}/invite_admin/`, {
    method: "POST",
    body: JSON.stringify(data),
  });

// Sections
export const getSections = () => fetchEveryPage<Section>("/sections/");
export const getSection = (id: number) => fetchAPI<Section>(`/sections/${id}/`);
export const createSection = (data: Partial<Section>) =>
  fetchAPI<Section>("/sections/", {
    method: "POST",
    body: JSON.stringify(data),
  });
export const updateSection = (id: number, data: Partial<Section>) =>
  fetchAPI<Section>(`/sections/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
export const deleteSection = (id: number) =>
  fetchAPI<void>(`/sections/${id}/`, { method: "DELETE" });

// Needs
export const getNeeds = async (
  priority?: string,
  excludeFulfilled?: boolean,
  all?: boolean,
) => {
  const params = new URLSearchParams();
  if (priority) params.append("priority", priority);
  if (excludeFulfilled) params.append("exclude_fulfilled", "true");
  if (all) params.append("all", "true");
  const query = params.toString() ? `?${params.toString()}` : "";
  return fetchEveryPage<NeedItem>(`/needs/${query}`);
};
export const getNeed = (id: number) => fetchAPI<NeedItem>(`/needs/${id}/`);
export const createNeed = (data: Partial<NeedItem>) =>
  fetchAPI<NeedItem>("/needs/", { method: "POST", body: JSON.stringify(data) });
export const updateNeed = (id: number, data: Partial<NeedItem>) =>
  fetchAPI<NeedItem>(`/needs/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
export const deleteNeed = (id: number) =>
  fetchAPI<void>(`/needs/${id}/`, { method: "DELETE" });

// Documents
export const getDocuments = () =>
  fetchEveryPage<DocumentUpload>("/documents/");
export const uploadDocument = async (
  file: File,
  organizationId: number,
  userId: number,
): Promise<DocumentUpload> => {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("organization", organizationId.toString());
  formData.append("uploaded_by", userId.toString());

  return fetchAPI<DocumentUpload>("/documents/", {
    method: "POST",
    body: formData,
    timeoutMs: 60000,
  });
};

export const processDocumentWithAI = (documentId: number) =>
  fetchAPI<{ message: string; data?: Record<string, unknown> }>(
    `/documents/${documentId}/process_with_ai/`,
    {
      method: "POST",
      timeoutMs: 60000,
    },
  );

/** Download the PDF. It is private, so a plain link without the login would fail. */
export const downloadDocument = async (documentId: number) => {
  const blob = await fetchAPI<Blob>(`/documents/${documentId}/file/`, {
    asBlob: true,
    timeoutMs: 60000,
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `document-${documentId}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
};

export const approveDocument = (documentId: number) =>
  fetchAPI<{ message: string; items_created: number }>(
    `/documents/${documentId}/approve_and_create_needs/`,
    { method: "POST" },
  );

// Donations
const unconfirmedPledges = new Map<number, { key: string; startedAt: number }>();

function newSubmissionKey(): string {
  // crypto.randomUUID only exists on https pages
  const hex = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
}

/**
 * Send a pledge. When no answer arrives, the pledge may still have been saved, so
 * trying again within 10 minutes sends the same key and the server counts it once.
 */
export const createDonation = async (
  data: Partial<Donation> & { need_item: number },
): Promise<Donation> => {
  const earlier = unconfirmedPledges.get(data.need_item);
  const pledge =
    earlier && Date.now() - earlier.startedAt < 10 * 60 * 1000
      ? earlier
      : { key: newSubmissionKey(), startedAt: Date.now() };
  unconfirmedPledges.set(data.need_item, pledge);

  try {
    const donation = await fetchAPI<Donation>("/donations/", {
      method: "POST",
      body: JSON.stringify({ ...data, submission_key: pledge.key }),
      timeoutMs: 30000,
    });
    unconfirmedPledges.delete(data.need_item);
    return donation;
  } catch (err) {
    const noAnswer =
      isNetworkApiError(err) || (err instanceof ApiError && err.status >= 500);
    if (noAnswer) {
      throw new Error(
        "We could not confirm that your pledge was saved. Please press the button again. It will only be counted once.",
      );
    }
    throw err;
  }
};

export interface PublicDonation {
  id: number;
  donor_name: string;
  donor_type?: "private" | "organization";
  need_item_name: string;
  quantity: number;
  unit: string;
  organization_name: string;
  created_at: string;
  status: string;
}

export const getPublicRecentDonations = async (): Promise<PublicDonation[]> => {
  return fetchAPI<PublicDonation[]>("/donations/public_recent/");
};

export const getPublicImpactDonations = async (): Promise<Donation[]> => {
  const response = await fetchAPI<ApiListResponse<Donation> | Donation[]>(
    "/donations/public_impact/",
  );
  return unwrapListResponse(response);
};

export const getDonations = async () => {
  const response = await fetchAPI<ApiListResponse<Donation> | Donation[]>(
    "/donations/",
  );
  return unwrapListResponse(response);
};

export const getDonation = (id: number) =>
  fetchAPI<Donation>(`/donations/${id}/`);

export const updateDonation = (id: number, data: Partial<Donation>) =>
  fetchAPI<Donation>(`/donations/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });

export const confirmDonation = (id: number, confirmedQuantity?: number) =>
  fetchAPI<void>(`/donations/${id}/confirm/`, {
    method: "POST",
    body: confirmedQuantity !== undefined ? JSON.stringify({ confirmed_quantity: confirmedQuantity }) : undefined,
  });

export const cancelDonation = (id: number, reason?: string) =>
  fetchAPI<void>(`/donations/${id}/cancel/`, {
    method: "POST",
    body: JSON.stringify({ reason }),
  });

export const receiveDonation = (id: number) =>
  fetchAPI<void>(`/donations/${id}/receive/`, {
    method: "POST",
  });

export const deleteDonation = (id: number) =>
  fetchAPI<void>(`/donations/${id}/`, { method: "DELETE" });

// Priority helpers
export const priorityColors = {
  CRITICAL: "bg-red-100 text-red-800 border-red-300",
  ESSENTIAL: "bg-yellow-100 text-yellow-800 border-yellow-300",
  NICE: "bg-green-100 text-green-800 border-green-300",
};

export const priorityLabels = {
  CRITICAL: "Critical",
  ESSENTIAL: "Essential",
  NICE: "Nice to Have",
} as const satisfies Record<string, TextKey>;

export const unitLabels = {
  UNIT: "Units",
  BOX: "Boxes",
  KG: "Kilograms",
  LITER: "Liters",
} as const satisfies Record<string, TextKey>;

export const statusColors = {
  PENDING: "bg-gray-100 text-gray-800",
  PROCESSED: "bg-blue-100 text-blue-800",
  APPROVED: "bg-green-100 text-green-800",
  FAILED: "bg-red-100 text-red-800",
};

// Search interface and function
export interface SearchResult {
  organizations: Organization[];
  needs: NeedItem[];
  total: number;
}

export async function search(
  query: string,
  type: "organization" | "need" | "all" = "all",
  options?: {
    priority?: string;
    org_type?: string;
    limit?: number;
    offset?: number;
    excludeFulfilled?: boolean;
  },
): Promise<SearchResult> {
  const params = new URLSearchParams({
    q: query,
    type,
    ...(options?.priority && { priority: options.priority }),
    ...(options?.org_type && { org_type: options.org_type }),
    ...(options?.excludeFulfilled && { exclude_fulfilled: "true" }),
    limit: String(options?.limit || 50),
    offset: String(options?.offset || 0),
  });

  return fetchAPI<SearchResult>(`/search/?${params.toString()}`, {
    method: "GET",
  });
}

// Donors
export const getDonors = () => fetchEveryPage<DonorUser>("/donors/");

// System Stats
export interface SystemStats {
  provinces_covered: number;
  verified_hospitals: number;
  donors_onboarded: number;
  delivery_success_rate: number;
  monthly_trends?: {
    month: string;
    donations: number;
    fulfilled: number;
  }[];
}

export const getSystemStats = async (): Promise<SystemStats> => {
  return fetchAPI<SystemStats>("/stats/");
};


// Notifications
export interface Notification {
  id: number;
  recipient: number;
  sender: number | null;
  sender_username: string | null;
  notification_type:
    | "PLEDGE_CREATED"
    | "PLEDGE_CONFIRMED"
    | "PLEDGE_CANCELLED"
    | "PLEDGE_RECEIVED"
    | "ADMIN_APPROVAL_REQUEST"
    | "REGISTRATION_DECISION"
    | "PLEDGE_REMINDER"
    | "SYSTEM_BROADCAST";
  title: string;
  message: string;
  action_url: string | null;
  is_read: boolean;
  created_at: string;
  read_at: string | null;
}

export const getNotifications = async (): Promise<Notification[]> => {
  const response = await fetchAPI<
    ApiListResponse<Notification> | Notification[]
  >("/notifications/");
  return unwrapListResponse(response);
};

export const markNotificationAsRead = (id: number) =>
  fetchAPI<{ status: string }>(`/notifications/${id}/mark_as_read/`, {
    method: "POST",
  });

export const markAllNotificationsAsRead = () =>
  fetchAPI<{ status: string }>("/notifications/mark_all_as_read/", {
    method: "POST",
  });

export const deleteNotification = (id: number) =>
  fetchAPI<void>(`/notifications/${id}/`, {
    method: "DELETE",
  });

export const clearAllNotifications = () =>
  fetchAPI<{ status: string }>("/notifications/clear_all/", {
    method: "POST",
  });

export const sendBroadcastNotification = (payload: { audience: string; title: string; message: string }) =>
  fetchAPI<{ status: string }>("/notifications/broadcast/", {
    method: "POST",
    body: JSON.stringify(payload),
  });

// News, Special Occasion & Fundraising Broadcasts
export type NewsBroadcastCategory =
  | "SPECIAL_OCCASION"
  | "FUNDRAISING"
  | "URGENT_NEED"
  | "ANNOUNCEMENT";

export interface NewsBroadcast {
  id: string;
  title: string;
  category: NewsBroadcastCategory;
  content: string;
  imageUrl?: string;
  image_url?: string;
  ctaText?: string;
  cta_text?: string;
  ctaLink?: string;
  cta_link?: string;
  audience?: string;
  sendEmail: boolean;
  send_email?: boolean;
  showPopup: boolean;
  show_popup?: boolean;
  isActive: boolean;
  is_active?: boolean;
  emailsQueued?: number;
  emails_queued?: number;
  createdAt: string;
  created_at?: string;
  createdBy?: number | null;
  created_by_username?: string | null;
}

export interface CreateNewsBroadcastInput {
  title: string;
  category: NewsBroadcastCategory;
  content: string;
  imageFile?: File | null;
  imageUrl?: string;
  ctaText?: string;
  ctaLink?: string;
  audience?: string;
  sendEmail: boolean;
  showPopup: boolean;
  isActive?: boolean;
}

export const getNewsBroadcasts = async (): Promise<NewsBroadcast[]> => {
  const response = await fetchAPI<ApiListResponse<NewsBroadcast> | NewsBroadcast[]>(
    "/broadcasts/",
  );
  return unwrapListResponse(response);
};

export const getLatestPopupBroadcast = async (): Promise<NewsBroadcast | null> => {
  try {
    const res = await fetchAPI<NewsBroadcast | null>("/broadcasts/latest-popup/");
    if (!res || !res.id) return null;
    return res;
  } catch {
    return null;
  }
};

export const createNewsBroadcast = async (
  input: CreateNewsBroadcastInput,
): Promise<NewsBroadcast> => {
  if (input.imageFile) {
    const formData = new FormData();
    formData.append("title", input.title);
    formData.append("category", input.category);
    formData.append("content", input.content);
    formData.append("image", input.imageFile);
    if (input.imageUrl) formData.append("image_url", input.imageUrl);
    if (input.ctaText !== undefined) formData.append("cta_text", input.ctaText);
    if (input.ctaLink !== undefined) formData.append("cta_link", input.ctaLink);
    if (input.audience) formData.append("audience", input.audience);
    formData.append("send_email", String(input.sendEmail));
    formData.append("show_popup", String(input.showPopup));
    formData.append("is_active", String(input.isActive ?? true));

    let token: string | null = null;
    if (typeof window !== "undefined") {
      token = localStorage.getItem("accessToken");
    }

    let response = await fetchWithTimeout(`${API_BASE_URL}/broadcasts/`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    }, 30000);

    if (response.status === 401 && typeof window !== "undefined") {
      const newToken = await refreshAccessToken();
      if (newToken) {
        response = await fetchWithTimeout(`${API_BASE_URL}/broadcasts/`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${newToken}`,
          },
          body: formData,
        }, 30000);
      }
    }

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(errText || `Broadcast upload failed (${response.status})`);
    }

    return response.json();
  }

  return fetchAPI<NewsBroadcast>("/broadcasts/", {
    method: "POST",
    body: JSON.stringify({
      title: input.title,
      category: input.category,
      content: input.content,
      imageUrl: input.imageUrl || "",
      image_url: input.imageUrl || "",
      ctaText: input.ctaText || "Support This Campaign",
      cta_text: input.ctaText || "Support This Campaign",
      ctaLink: input.ctaLink || "/needs",
      cta_link: input.ctaLink || "/needs",
      audience: input.audience || "ALL",
      sendEmail: input.sendEmail,
      send_email: input.sendEmail,
      showPopup: input.showPopup,
      show_popup: input.showPopup,
      isActive: input.isActive ?? true,
      is_active: input.isActive ?? true,
    }),
  });
};

export const updateNewsBroadcast = (
  id: string,
  data: Partial<{
    isActive: boolean;
    is_active: boolean;
    showPopup: boolean;
    show_popup: boolean;
    title: string;
    content: string;
  }>,
): Promise<NewsBroadcast> =>
  fetchAPI<NewsBroadcast>(`/broadcasts/${id}/`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });

export const deleteNewsBroadcast = (id: string): Promise<void> =>
  fetchAPI<void>(`/broadcasts/${id}/`, {
    method: "DELETE",
  });

// ============================================================================
// Community Issue & Improvement Reports (Public + Donors -> Orgs & Admin)
// ============================================================================

export type IssueReportCategory =
  | "BROKEN_EQUIPMENT"
  | "FACILITY_REPAIR"
  | "SUPPLY_SHORTAGE"
  | "SANITATION_SAFETY"
  | "IMPROVEMENT"
  | "OTHER";

export type IssueReportStatus =
  | "PENDING_REVIEW"
  | "VERIFIED_OPEN"
  | "IN_PROGRESS"
  | "RESOLVED"
  | "REJECTED";

export const issueCategoryLabels = {
  BROKEN_EQUIPMENT: "Broken Equipment",
  FACILITY_REPAIR: "Facility / Infrastructure Repair",
  SUPPLY_SHORTAGE: "Medical / Essential Supply Shortage",
  SANITATION_SAFETY: "Sanitation & Safety Hazard",
  IMPROVEMENT: "General Improvement",
  OTHER: "Other",
} as const satisfies Record<IssueReportCategory, TextKey>;

export const issueStatusLabels = {
  PENDING_REVIEW: "Pending Review",
  VERIFIED_OPEN: "Verified & Open",
  IN_PROGRESS: "Donor Pledged",
  RESOLVED: "Resolved",
  REJECTED: "Rejected",
} as const satisfies Record<IssueReportStatus, TextKey>;

export interface CommunityIssueReport {
  id: string;
  reference_code: string;
  organization: number;
  organization_name: string;
  organization_district: string;
  organization_type: string;
  title: string;
  category: IssueReportCategory;
  location_detail: string;
  message: string;
  photo?: string | null;
  photo_url?: string;
  reported_by?: number | null;
  reported_by_username?: string | null;
  reported_by_role?: string | null;
  is_verified_donor_report: boolean;
  reporter_name: string;
  reporter_contact: string;
  reporter_email: string;
  status: IssueReportStatus;
  review_notes: string;
  reviewed_by?: number | null;
  reviewed_by_username?: string | null;
  reviewed_at?: string | null;
  pledged_by?: number | null;
  pledged_by_username?: string | null;
  pledged_by_name?: string | null;
  pledge_note: string;
  pledged_at?: string | null;
  converted_need_item?: number | null;
  converted_need_name?: string | null;
  created_at: string;
  updated_at: string;
  resolved_at?: string | null;
  expires_at?: string | null;
  expires_in_hours?: number | null;
}

export interface IssueChallengeResponse {
  challenge_token: string;
  question: string;
  min_delay_seconds: number;
}

export interface SubmitIssueReportInput {
  organization: number;
  title: string;
  category: IssueReportCategory;
  location_detail?: string;
  message: string;
  photoFile?: File | null;
  reporter_name: string;
  reporter_contact?: string;
  reporter_email?: string;
  challenge_token?: string;
  challenge_answer?: string;
  website_url?: string; // Honeypot field (always left blank by real users)
}

export const getIssueChallenge = async (): Promise<IssueChallengeResponse> => {
  const response = await fetchWithTimeout(`${API_BASE_URL}/issue-reports/challenge/`, {
    method: "GET",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error("Could not load anti-bot verification challenge.");
  }
  return response.json();
};

export const getIssueReports = async (params?: {
  scope?: "all" | "mine" | "verified";
  status?: string;
  organization?: string | number;
  category?: string;
  search?: string;
}): Promise<CommunityIssueReport[]> => {
  const query = new URLSearchParams();
  if (params?.scope) query.set("scope", params.scope);
  if (params?.status && params.status !== "ALL") query.set("status", params.status);
  if (params?.organization && params.organization !== "ALL") {
    query.set("organization", String(params.organization));
  }
  if (params?.category && params.category !== "ALL") query.set("category", params.category);
  if (params?.search?.trim()) query.set("search", params.search.trim());
  const qs = query.toString() ? `?${query.toString()}` : "";
  const response = await fetchAPI<
    ApiListResponse<CommunityIssueReport> | CommunityIssueReport[]
  >(`/issue-reports/${qs}`);
  return unwrapListResponse(response);
};

export const submitIssueReport = async (
  input: SubmitIssueReportInput,
): Promise<CommunityIssueReport> => {
  const formData = new FormData();
  formData.append("organization", String(input.organization));
  formData.append("title", input.title);
  formData.append("category", input.category);
  formData.append("location_detail", input.location_detail || "");
  formData.append("message", input.message);
  formData.append("reporter_name", input.reporter_name);
  formData.append("reporter_contact", input.reporter_contact || "");
  formData.append("reporter_email", input.reporter_email || "");
  if (input.photoFile) {
    formData.append("photo", input.photoFile);
  }
  if (input.challenge_token) {
    formData.append("challenge_token", input.challenge_token);
  }
  if (input.challenge_answer !== undefined) {
    formData.append("challenge_answer", input.challenge_answer);
  }
  formData.append("website_url", input.website_url || "");

  let token: string | null = null;
  if (typeof window !== "undefined") {
    token = localStorage.getItem("accessToken");
  }

  let response = await fetchWithTimeout(`${API_BASE_URL}/issue-reports/`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: formData,
  }, 30000);

  // If access token expired while logged in, attempt refresh once; if guest, leave unauthenticated
  if (response.status === 401 && token && typeof window !== "undefined") {
    const newToken = await refreshAccessToken();
    response = await fetchWithTimeout(`${API_BASE_URL}/issue-reports/`, {
      method: "POST",
      headers: {
        ...(newToken ? { Authorization: `Bearer ${newToken}` } : {}),
      },
      body: formData,
    }, 30000);
  }

  if (!response.ok) {
    let message = `Failed to submit issue report (${response.status})`;
    try {
      const errData = await response.json();
      if (typeof errData === "string") {
        message = errData;
      } else if (errData.error) {
        message = errData.error;
      } else if (errData.detail) {
        message = errData.detail;
      } else {
        const firstKey = Object.keys(errData)[0];
        if (firstKey) {
          const val = errData[firstKey];
          message = `${firstKey}: ${Array.isArray(val) ? val[0] : val}`;
        }
      }
    } catch {
      // keep default message
    }
    throw new Error(message);
  }

  return response.json();
};

export const verifyIssueReport = (
  id: string,
  review_notes?: string,
): Promise<CommunityIssueReport> =>
  fetchAPI<CommunityIssueReport>(`/issue-reports/${id}/verify/`, {
    method: "POST",
    body: JSON.stringify({ review_notes: review_notes || "" }),
  });

export const resolveIssueReport = (
  id: string,
  retention_days = 7,
  review_notes?: string,
): Promise<CommunityIssueReport | { status: string; reference_code: string }> =>
  fetchAPI<CommunityIssueReport | { status: string; reference_code: string }>(
    `/issue-reports/${id}/resolve/`,
    {
      method: "POST",
      body: JSON.stringify({ retention_days, review_notes: review_notes || "" }),
    },
  );

export const rejectIssueReport = (
  id: string,
  review_notes?: string,
): Promise<CommunityIssueReport> =>
  fetchAPI<CommunityIssueReport>(`/issue-reports/${id}/reject/`, {
    method: "POST",
    body: JSON.stringify({ review_notes: review_notes || "Marked as invalid or spam." }),
  });

export const contributeToIssueReport = (
  id: string,
  pledge_note: string,
): Promise<CommunityIssueReport> =>
  fetchAPI<CommunityIssueReport>(`/issue-reports/${id}/contribute/`, {
    method: "POST",
    body: JSON.stringify({ pledge_note }),
  });

export const convertIssueToNeed = (
  id: string,
  options?: { priority?: "CRITICAL" | "ESSENTIAL" | "NICE"; quantity_required?: number; unit?: "UNIT" | "BOX" | "KG" | "LITER" },
): Promise<CommunityIssueReport> =>
  fetchAPI<CommunityIssueReport>(`/issue-reports/${id}/convert-to-need/`, {
    method: "POST",
    body: JSON.stringify(options || {}),
  });

export const deleteIssueReport = (id: string): Promise<void> =>
  fetchAPI<void>(`/issue-reports/${id}/`, {
    method: "DELETE",
  });

export const purgeExpiredIssueReports = (): Promise<{ purged_count: number }> =>
  fetchAPI<{ purged_count: number }>(`/issue-reports/purge-expired/`, {
    method: "POST",
  });

// Global Platform Theme (Public read, System Admin write)
export interface PlatformTheme {
  palette_id: PaletteId;
  custom_hex: string;
  updated_at?: string;
  updated_by_username?: string | null;
}

export const getPlatformTheme = async (): Promise<PlatformTheme> => {
  const response = await fetchWithTimeout(`${API_BASE_URL}/theme/`, {
    method: "GET",
    cache: "no-store",
    headers: { Accept: "application/json" },
  });
  if (!response.ok) {
    throw new Error(`Failed to load platform theme (${response.status})`);
  }
  return response.json();
};

export const updatePlatformTheme = (data: {
  palette_id: PaletteId;
  custom_hex: string;
}): Promise<PlatformTheme> =>
  fetchAPI<PlatformTheme>("/theme/", {
    method: "PATCH",
    body: JSON.stringify(data),
  });



