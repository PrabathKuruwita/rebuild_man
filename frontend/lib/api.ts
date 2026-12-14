// API Configuration and Helper Functions

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

/**
 * Error class preserving HTTP status and DRF field-level validation errors.
 */
export class ApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;
  isNetworkError: boolean;
  isTimeout: boolean;

  constructor(
    message: string,
    status: number,
    fieldErrors: Record<string, string> = {},
    isNetworkError = false,
    isTimeout = false,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.isNetworkError = isNetworkError;
    this.isTimeout = isTimeout;
  }
}

function dispatchNetworkStatus(reachable: boolean) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent("api:network_status", { detail: { reachable } }),
  );
}

async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000,
): Promise<Response> {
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
    dispatchNetworkStatus(true);
    return response;
  } catch (err: unknown) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    if (!callerSignal?.aborted) {
      dispatchNetworkStatus(false);
    }
    if (isAbort) {
      throw new ApiError(
        "Request timed out. Please check your connection and try again.",
        408,
        {},
        true,
        true,
      );
    }
    throw new ApiError(
      "Unable to reach the server. Please check your internet connection.",
      0,
      {},
      true,
      false,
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
  results?: T[];
}

function unwrapListResponse<T>(response: ApiListResponse<T> | T[]): T[] {
  return Array.isArray(response) ? response : response.results || [];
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

  refreshPromise = (async (): Promise<RefreshResult> => {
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
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        return { token: null, invalidSession: true };
      }

      return { token: null, invalidSession: false };
    } catch (error) {
      console.warn("Token refresh network failure:", error);
      return { token: null, invalidSession: false };
    } finally {
      refreshPromise = null;
    }
  })();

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
}

// API Functions
async function fetchAPI<T>(
  endpoint: string,
  options?: FetchAPIOptions,
): Promise<T> {
  const { timeoutMs = 15000, ...fetchOptions } = options || {};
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
        : `API Error: ${response.status} ${response.statusText}`;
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
            messages.push(`${field}: ${joined}`);
          } else if (typeof errors === "string") {
            fieldErrors[field] = errors;
            messages.push(`${field}: ${errors}`);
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
  return fetchAPI<User>("/auth/me/", {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

// --- END AUTH FUNCTIONS ---

// Organizations
export const getOrganizations = async (all?: boolean) => {
  const query = all ? "?all=true" : "";
  const response = await fetchAPI<
    ApiListResponse<Organization> | Organization[]
  >(`/organizations/${query}`);
  return unwrapListResponse(response);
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
export const getSections = async () => {
  const response = await fetchAPI<ApiListResponse<Section> | Section[]>(
    "/sections/",
  );
  return unwrapListResponse(response);
};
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
  const response = await fetchAPI<ApiListResponse<NeedItem> | NeedItem[]>(
    query ? `/needs/${query}` : "/needs/",
  );
  return unwrapListResponse(response);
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
export const getDocuments = async () => {
  const response = await fetchAPI<
    ApiListResponse<DocumentUpload> | DocumentUpload[]
  >("/documents/");
  return unwrapListResponse(response);
};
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

// Donations
export const createDonation = (data: Partial<Donation>) =>
  fetchAPI<Donation>("/donations/", {
    method: "POST",
    body: JSON.stringify(data),
  });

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
};

export const unitLabels = {
  UNIT: "Units",
  BOX: "Boxes",
  KG: "Kilograms",
  LITER: "Liters",
};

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
export const getDonors = async () => {
  const response = await fetchAPI<ApiListResponse<DonorUser> | DonorUser[]>(
    "/donors/",
  );
  return unwrapListResponse(response);
};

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

