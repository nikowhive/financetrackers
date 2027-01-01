import { Account, Category, Entity, Transaction } from '../types/finance';

const BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8000/api/v1';
const DEMO_EMAIL = (import.meta.env.VITE_DEMO_EMAIL as string | undefined) ?? 'test@example.com';
const DEMO_PASSWORD = (import.meta.env.VITE_DEMO_PASSWORD as string | undefined) ?? 'password';

const TOKEN_KEY = 'artha_api_token';

let authPromise: Promise<string> | null = null;

function getStoredToken(): string | null {
  return window.localStorage.getItem(TOKEN_KEY);
}

async function login(): Promise<string> {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ email: DEMO_EMAIL, password: DEMO_PASSWORD }),
  });
  if (!response.ok) {
    throw new Error(`Login failed with status ${response.status}`);
  }
  const json = (await response.json()) as { token: string };
  window.localStorage.setItem(TOKEN_KEY, json.token);
  return json.token;
}

async function getToken(): Promise<string> {
  const existing = getStoredToken();
  if (existing) return existing;
  if (!authPromise) {
    authPromise = login().finally(() => {
      authPromise = null;
    });
  }
  return authPromise;
}

async function request<T>(path: string, options: RequestInit = {}, retried = false): Promise<T> {
  const token = await getToken();
  const response = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...options.headers,
    },
  });

  if (response.status === 401 && !retried) {
    window.localStorage.removeItem(TOKEN_KEY);
    return request<T>(path, options, true);
  }

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`API request to ${path} failed with status ${response.status}: ${body}`);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

interface ResourceEnvelope<T> {
  data: T;
}

interface PaginatedEnvelope<T> {
  data: T[];
  meta: { current_page: number; last_page: number };
}

export interface RawFinanceData {
  entities: Entity[];
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
}

export async function fetchAllFinanceData(): Promise<RawFinanceData> {
  const [entities, accounts, categories, transactions] = await Promise.all([
    request<ResourceEnvelope<Entity[]>>('/entities'),
    request<ResourceEnvelope<Account[]>>('/accounts'),
    request<ResourceEnvelope<Category[]>>('/categories'),
    fetchAllTransactions(),
  ]);

  return {
    entities: entities.data,
    accounts: accounts.data,
    categories: categories.data,
    transactions,
  };
}

async function fetchAllTransactions(): Promise<Transaction[]> {
  const all: Transaction[] = [];
  let page = 1;
  let lastPage = 1;

  do {
    const response = await request<PaginatedEnvelope<Transaction>>(
      `/transactions?per_page=500&page=${page}`
    );
    all.push(...response.data);
    lastPage = response.meta.last_page;
    page += 1;
  } while (page <= lastPage);

  return all;
}

export async function apiCreateEntity(payload: { name: string; type: string }): Promise<Entity> {
  const response = await request<ResourceEnvelope<Entity>>('/entities', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function apiUpdateEntity(id: number, payload: Partial<Entity>): Promise<Entity> {
  const response = await request<ResourceEnvelope<Entity>>(`/entities/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function apiCreateAccount(payload: {
  name: string;
  type: string;
  owner_entity_id: number;
  opening_balance: number;
}): Promise<Account> {
  const response = await request<ResourceEnvelope<Account>>('/accounts', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function apiUpdateAccount(id: number, payload: Partial<Account>): Promise<Account> {
  const response = await request<ResourceEnvelope<Account>>(`/accounts/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function apiDeleteAccount(id: number): Promise<void> {
  await request<void>(`/accounts/${id}`, { method: 'DELETE' });
}

export async function apiCreateCategory(payload: {
  name: string;
  type: string;
  entity_id: number | null;
}): Promise<Category> {
  const response = await request<ResourceEnvelope<Category>>('/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function apiDeleteCategory(id: number): Promise<void> {
  await request<void>(`/categories/${id}`, { method: 'DELETE' });
}

export async function apiCreateTransaction(payload: {
  account_id: number;
  entity_id: number;
  category_id: number | null;
  type: 'income' | 'expense';
  amount: number;
  transaction_date: string;
  description: string;
}): Promise<Transaction> {
  const response = await request<ResourceEnvelope<Transaction>>('/transactions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return response.data;
}

export async function apiDeleteTransaction(id: number): Promise<void> {
  await request<void>(`/transactions/${id}`, { method: 'DELETE' });
}

export async function apiCreateTransfer(input: {
  fromAccountId: number;
  fromEntityId: number;
  toAccountId: number;
  toEntityId: number;
  amount: number;
  transactionDate: string;
  description: string;
}): Promise<{ transfer_out: Transaction; transfer_in: Transaction }> {
  return request('/transfers', {
    method: 'POST',
    body: JSON.stringify({
      from_account_id: input.fromAccountId,
      from_entity_id: input.fromEntityId,
      to_account_id: input.toAccountId,
      to_entity_id: input.toEntityId,
      amount: input.amount,
      transaction_date: input.transactionDate,
      description: input.description,
    }),
  });
}
