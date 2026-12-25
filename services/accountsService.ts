export type BankCashEntryType =
  | 'Customer'
  | 'Advance Payment'
  | 'Hotel'
  | 'Reimbursement'
  | 'Office Expense'
  | 'Salary'
  | 'Other Expenses'
  | 'Miscellaneous'
  | 'Manual Entry';

export type BankCashPartyKind = 'Customer' | 'Hotel' | 'Manual Entry';

export interface BankCashEntry {
  id: string;
  entryDate: string;
  entryType: BankCashEntryType;
  entryTypeCustom: string;
  note: string;
  partyKind: BankCashPartyKind;
  partyName: string;
  leadId: string | null;
  tripId: string;
  hotelId: string | null;
  bankCash: string;
  credit: number;
  debit: number;
  createdBy: string;
  createdByName: string;
  createdAt: string;
  updatedBy: string;
  updatedByName: string;
  updatedAt: string;
}

export interface BankCashSummary {
  count: number;
  totalCredit: number;
  totalDebit: number;
  netBalance: number;
}

export interface LeadLookupItem {
  leadId: string;
  tripId: string;
  name: string;
  destination: string;
  phone: string;
  status: string;
}

export interface HotelLookupItem {
  hotelId: string | null;
  name: string;
  city: string;
  source: 'hotel_rates' | 'ops_vouchers';
}

export interface BankCashPayload {
  entryDate: string;
  entryType: BankCashEntryType;
  entryTypeCustom?: string;
  note?: string;
  partyKind: BankCashPartyKind;
  partyName: string;
  leadId?: string | null;
  tripId?: string;
  hotelId?: string | null;
  bankCash: string;
  credit?: string | number;
  debit?: string | number;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Request failed');
  }
  return data as T;
}

export async function fetchBankCashEntries(filters: {
  dateFrom?: string;
  dateTo?: string;
  entryType?: string;
  bankCash?: string;
  search?: string;
}): Promise<{ entries: BankCashEntry[]; summary: BankCashSummary }> {
  const params = new URLSearchParams();
  if (filters.dateFrom) params.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) params.set('dateTo', filters.dateTo);
  if (filters.entryType && filters.entryType !== 'all') params.set('entryType', filters.entryType);
  if (filters.bankCash) params.set('bankCash', filters.bankCash);
  if (filters.search) params.set('search', filters.search);
  const qs = params.toString();
  return requestJson(`/api/accounts/bank-cash${qs ? `?${qs}` : ''}`);
}

export async function createBankCashEntry(payload: BankCashPayload): Promise<BankCashEntry> {
  return requestJson('/api/accounts/bank-cash', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateBankCashEntry(id: string, payload: BankCashPayload): Promise<BankCashEntry> {
  return requestJson(`/api/accounts/bank-cash/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteBankCashEntry(id: string): Promise<{ success: boolean; id: string }> {
  return requestJson(`/api/accounts/bank-cash/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export async function searchAccountLeads(q: string): Promise<LeadLookupItem[]> {
  return requestJson(`/api/accounts/lookups/leads?q=${encodeURIComponent(q)}`);
}

export async function searchAccountHotels(q: string): Promise<HotelLookupItem[]> {
  return requestJson(`/api/accounts/lookups/hotels?q=${encodeURIComponent(q)}`);
}
