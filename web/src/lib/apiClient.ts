import type { Channel, PaymentMethod, Role } from '@warungku/shared';

export type { Channel, PaymentMethod, Role };

const API_BASE = import.meta.env.VITE_API_BASE ?? '';

/** Ambil nilai cookie menurut nama. */
function getCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return match ? match[2] : undefined;
}

/** Respons error standar API. */
export interface ApiError {
  error: string;
  message: string;
  details?: unknown;
}

/** Klien HTTP sederhana untuk WarungKu API. Mengirim cookie otomatis dan CSRF token pada permintaan tulis. */
export class ApiClient {
  private base: string;

  constructor(base = API_BASE) {
    this.base = base;
  }

  private headers(method: string): HeadersInit {
    const h: HeadersInit = {};
    if (method !== 'GET' && method !== 'HEAD') {
      const csrf = getCookie('csrf');
      if (csrf) h['X-CSRF-Token'] = csrf;
    }
    return h;
  }

  private async handleResponse<T>(response: Response): Promise<T> {
    if (!response.ok) {
      let body: ApiError;
      try {
        body = (await response.json()) as ApiError;
      } catch {
        body = { error: 'UNKNOWN', message: 'Gagal membaca respons server' };
      }
      const err = new Error(body.message) as Error & {
        status: number;
        code: string;
        details?: unknown;
      };
      err.status = response.status;
      err.code = body.error;
      err.details = body.details;
      throw err;
    }
    if (response.status === 204) return undefined as unknown as T;
    return response.json();
  }

  /** GET dengan cookie sesi. */
  async get<T>(path: string): Promise<T> {
    const response = await fetch(`${this.base}${path}`, {
      headers: this.headers('GET'),
      credentials: 'include',
    });
    return this.handleResponse<T>(response);
  }

  /** POST/PATCH/DELETE dengan cookie sesi + CSRF. */
  async post<T>(path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${this.base}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...this.headers('POST'),
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include',
    });
    return this.handleResponse<T>(response);
  }

  async patch<T>(path: string, body?: unknown): Promise<T> {
    const response = await fetch(`${this.base}${path}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...this.headers('PATCH'),
      },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'include',
    });
    return this.handleResponse<T>(response);
  }

  async del<T>(path: string): Promise<T> {
    const response = await fetch(`${this.base}${path}`, {
      method: 'DELETE',
      headers: this.headers('DELETE'),
      credentials: 'include',
    });
    return this.handleResponse<T>(response);
  }
}

/** Instansi tunggal (satu klien, satu server). */
export const api = new ApiClient();

/** Bentuk data yang dikembalikan endpoint. */
export interface Staff {
  id: number;
  name: string;
  email: string;
  roles: Role[];
  active: boolean;
  createdAt: string;
}

export interface SessionInfo {
  sessionId: string;
  expiresAt: string;
  issuedAt?: string;
}

export interface LoginResponse {
  staff: Staff;
  session: SessionInfo;
}

export interface MenuItem {
  id: number;
  name: string;
  price: number;
  description: string | null;
  photoUrl: string | null;
  soldOut: boolean;
  categoryId: number | null;
  categoryName: string | null;
  optionGroups: never[];
  createdAt: string;
  updatedAt: string;
}

export interface MenuListResponse {
  data: MenuItem[];
}

export interface CreateMenuItemInput {
  name: string;
  price: number;
  description?: string | null;
  photoUrl?: string | null;
  soldOut?: boolean;
  categoryId?: number | null;
}

export interface PatchMenuItemInput {
  name?: string;
  price?: number;
  description?: string | null;
  photoUrl?: string | null;
  soldOut?: boolean;
  categoryId?: number | null;
}

export interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  roles: Role[];
}

export interface PatchUserInput {
  name?: string;
  email?: string;
  password?: string;
  roles?: Role[];
  active?: boolean;
}

export interface User {
  id: number;
  name: string;
  email: string;
  roles: Role[];
  active: boolean;
  createdAt: string;
}

export interface UserListResponse {
  data: User[];
}

export interface Outlet {
  id: number;
  name: string;
  address: string | null;
  qrisImage: string | null;
  bankAccount: string | null;
  timezone: string;
  updatedAt: string;
}

export interface PatchOutletInput {
  name?: string;
  address?: string | null;
}

export interface ProductFeature {
  menuCategories: boolean;
  itemOptions: boolean;
  channels: Channel[];
  tableManagement: boolean;
  qrSelfOrder: boolean;
  kitchenDisplay: boolean;
  paymentMethods: PaymentMethod[];
  paymentTiming: 'PAY_FIRST' | 'PAY_LATER';
  loyaltyPoints: boolean;
  csvExport: boolean;
  language: 'id' | 'en';
}

export interface LoyaltyConfig {
  rupiahPerPoint: number;
  pointValue: number;
  maxRedeemPercent: number;
}

export interface ScreenContribution {
  path: string;
  roles: Role[];
  navKey: string;
}

export interface ConfigResponse {
  product: string;
  timezone: string;
  locale: string;
  features: ProductFeature;
  loyalty: LoyaltyConfig | null;
  outlet: Outlet | null;
  screens: ScreenContribution[];
}

/** Auth === */
export async function login(email: string, password: string): Promise<LoginResponse> {
  return api.post<LoginResponse>('/api/auth/login', { email, password });
}

export async function logout(): Promise<void> {
  await api.post('/api/auth/logout');
}

export async function me(): Promise<LoginResponse> {
  return api.get<LoginResponse>('/api/auth/me');
}

/** Config === */
export async function getConfig(): Promise<ConfigResponse> {
  return api.get<ConfigResponse>('/api/config');
}

/** Menu === */
export async function listMenuItems(params?: {
  categoryId?: number;
  q?: string;
  includeSoldOut?: boolean;
  includeDeleted?: boolean;
}): Promise<MenuListResponse> {
  const qs = new URLSearchParams();
  if (params?.categoryId !== undefined) qs.set('categoryId', String(params.categoryId));
  if (params?.q) qs.set('q', params.q);
  if (params?.includeSoldOut !== undefined) qs.set('includeSoldOut', String(params.includeSoldOut));
  if (params?.includeDeleted !== undefined) qs.set('includeDeleted', String(params.includeDeleted));
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return api.get<MenuListResponse>(`/api/menu-items${query}`);
}

export async function createMenuItem(input: CreateMenuItemInput): Promise<MenuItem> {
  return api.post<MenuItem>('/api/menu-items', input);
}

export async function updateMenuItem(id: number, input: PatchMenuItemInput): Promise<MenuItem> {
  return api.patch<MenuItem>(`/api/menu-items/${id}`, input);
}

export async function deleteMenuItem(id: number): Promise<void> {
  await api.del<void>(`/api/menu-items/${id}`);
}

/** Users === */
export async function listUsers(): Promise<UserListResponse> {
  return api.get<UserListResponse>('/api/users');
}

export async function createUser(input: CreateUserInput): Promise<User> {
  return api.post<User>('/api/users', input);
}

export async function updateUser(id: number, input: PatchUserInput): Promise<User> {
  return api.patch<User>(`/api/users/${id}`, input);
}

/** Outlet === */
export async function updateOutlet(input: PatchOutletInput): Promise<Outlet> {
  return api.patch<Outlet>('/api/outlet', input);
}
