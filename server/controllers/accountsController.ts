import { randomUUID } from 'crypto';
import { queryAll, queryOne, runQuery } from '../db/connection';

export const VALID_ENTRY_TYPES = [
  'Customer',
  'Advance Payment',
  'Hotel',
  'Reimbursement',
  'Office Expense',
  'Salary',
  'Other Expenses',
  'Miscellaneous',
  'Manual Entry',
] as const;

export const VALID_PARTY_KINDS = ['Customer', 'Hotel', 'Manual Entry'] as const;

const fail = (message: string, status = 400) => Object.assign(new Error(message), { status });

function parsePositiveAmountPaise(raw: unknown, label: string): number {
  if (raw === undefined || raw === null || raw === '') return 0;
  const str = String(raw).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(str)) {
    throw fail(`${label} must be a positive number with up to 2 decimal places.`);
  }
  const num = Number(str);
  if (!Number.isFinite(num) || num < 0) {
    throw fail(`${label} must be a valid non-negative number.`);
  }
  return Math.round(num * 100);
}

function presentEntry(row: any) {
  return {
    id: row.id,
    entryDate: row.entry_date,
    entryType: row.entry_type,
    entryTypeCustom: row.entry_type_custom || '',
    note: row.note || '',
    partyKind: row.party_kind,
    partyName: row.party_name,
    leadId: row.lead_id || null,
    tripId: row.trip_id || '',
    hotelId: row.hotel_id || null,
    bankCash: row.bank_cash,
    credit: Number((Number(row.credit_paise || 0) / 100).toFixed(2)),
    debit: Number((Number(row.debit_paise || 0) / 100).toFixed(2)),
    creditPaise: Number(row.credit_paise || 0),
    debitPaise: Number(row.debit_paise || 0),
    createdBy: row.created_by || '',
    createdByName: row.created_by_name || '',
    createdAt: row.created_at || '',
    updatedBy: row.updated_by || '',
    updatedByName: row.updated_by_name || '',
    updatedAt: row.updated_at || '',
  };
}

async function validateAndNormalizePayload(body: any) {
  const entryDate = String(body?.entryDate || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) {
    throw fail('Date must be in YYYY-MM-DD format.');
  }
  const parsedDate = new Date(`${entryDate}T00:00:00Z`);
  if (Number.isNaN(parsedDate.getTime())) {
    throw fail('Invalid entry date.');
  }

  const entryType = String(body?.entryType || '').trim();
  if (!VALID_ENTRY_TYPES.includes(entryType as any)) {
    throw fail('Select a valid Entry Type.');
  }

  const entryTypeCustom = entryType === 'Manual Entry' ? String(body?.entryTypeCustom || '').trim() : '';
  if (entryType === 'Manual Entry' && !entryTypeCustom) {
    throw fail('Enter a custom Entry Type when Manual Entry is selected.');
  }
  if (entryTypeCustom.length > 100) {
    throw fail('Custom Entry Type must be 100 characters or fewer.');
  }

  const note = String(body?.note || '').trim();
  if (note.length > 500) {
    throw fail('Note must be 500 characters or fewer.');
  }

  const partyKind = String(body?.partyKind || '').trim();
  if (!VALID_PARTY_KINDS.includes(partyKind as any)) {
    throw fail('Select a valid Party Name option (Customer, Hotel, or Manual Entry).');
  }

  let partyName = String(body?.partyName || '').trim();
  let leadId: string | null = body?.leadId ? String(body.leadId).trim() : null;
  let tripId = String(body?.tripId || '').trim();
  let hotelId: string | null = body?.hotelId ? String(body.hotelId).trim() : null;

  if (partyKind === 'Customer') {
    if (!leadId && !tripId) {
      throw fail('Select an existing Customer - Trip ID from the suggestions.');
    }
    const lead = leadId
      ? await queryOne('SELECT id, trip_id, name FROM leads WHERE id = ?', [leadId])
      : await queryOne('SELECT id, trip_id, name FROM leads WHERE trip_id = ?', [tripId]);
    if (!lead) {
      throw fail('Selected customer trip record was not found.');
    }
    leadId = lead.id;
    tripId = lead.trip_id;
    partyName = lead.name;
    hotelId = null;
  } else if (partyKind === 'Hotel') {
    if (entryType === 'Other Expenses' && (leadId || tripId)) {
      const lead = leadId
        ? await queryOne('SELECT id, trip_id FROM leads WHERE id = ?', [leadId])
        : await queryOne('SELECT id, trip_id FROM leads WHERE trip_id = ?', [tripId]);
      if (!lead) throw fail('Selected linked trip record was not found.');
      leadId = lead.id;
      tripId = lead.trip_id;
    } else {
      leadId = null;
      tripId = '';
    }
    if (hotelId) {
      const hotel = await queryOne("SELECT id, name FROM hotel_rates WHERE id = ? AND deleted_at = ''", [hotelId]);
      if (hotel) {
        hotelId = hotel.id;
        partyName = hotel.name;
      } else {
        hotelId = null;
      }
    }
    if (!partyName) {
      throw fail('Enter or select a Hotel name.');
    }
  } else {
    if (entryType === 'Other Expenses' && (leadId || tripId)) {
      const lead = leadId
        ? await queryOne('SELECT id, trip_id FROM leads WHERE id = ?', [leadId])
        : await queryOne('SELECT id, trip_id FROM leads WHERE trip_id = ?', [tripId]);
      if (!lead) throw fail('Selected linked trip record was not found.');
      leadId = lead.id;
      tripId = lead.trip_id;
    } else {
      leadId = null;
      tripId = '';
    }
    hotelId = null;
    if (!partyName) {
      throw fail('Enter a Party Name.');
    }
  }

  if (partyName.length > 200) {
    throw fail('Party Name must be 200 characters or fewer.');
  }

  const bankCash = String(body?.bankCash || '').trim();
  if (!bankCash) {
    throw fail('Bank / Cash is required (for example "Cash" or "HDFC Bank").');
  }
  if (bankCash.length > 100) {
    throw fail('Bank / Cash must be 100 characters or fewer.');
  }

  const creditPaise = parsePositiveAmountPaise(body?.credit, 'Credit amount');
  const debitPaise = parsePositiveAmountPaise(body?.debit, 'Debit amount');

  if ((creditPaise > 0 && debitPaise > 0) || (creditPaise === 0 && debitPaise === 0)) {
    throw fail('Enter either a Credit amount or a Debit amount greater than zero, not both.');
  }

  return {
    entryDate,
    entryType,
    entryTypeCustom,
    note,
    partyKind,
    partyName,
    leadId,
    tripId,
    hotelId,
    bankCash,
    creditPaise,
    debitPaise,
  };
}

export async function listBankCashEntries(filters: {
  dateFrom?: string;
  dateTo?: string;
  entryType?: string;
  bankCash?: string;
  search?: string;
}) {
  const where: string[] = ["deleted_at = ''"];
  const params: any[] = [];

  if (filters.dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateFrom)) {
    where.push('entry_date >= ?');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo && /^\d{4}-\d{2}-\d{2}$/.test(filters.dateTo)) {
    where.push('entry_date <= ?');
    params.push(filters.dateTo);
  }
  if (filters.entryType && filters.entryType !== 'all') {
    where.push('(entry_type = ? OR LOWER(entry_type_custom) LIKE ?)');
    params.push(filters.entryType, `%${filters.entryType.toLowerCase()}%`);
  }
  if (filters.bankCash && filters.bankCash.trim()) {
    where.push('LOWER(bank_cash) LIKE ?');
    params.push(`%${filters.bankCash.trim().toLowerCase()}%`);
  }
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    where.push('(LOWER(party_name) LIKE ? OR LOWER(trip_id) LIKE ? OR LOWER(note) LIKE ? OR LOWER(entry_type_custom) LIKE ?)');
    params.push(q, q, q, q);
  }

  const rows = await queryAll(
    `SELECT * FROM bank_cash_entries WHERE ${where.join(' AND ')} ORDER BY entry_date DESC, created_at DESC`,
    params,
  );

  const entries = rows.map(presentEntry);
  let totalCreditPaise = 0;
  let totalDebitPaise = 0;
  for (const e of entries) {
    totalCreditPaise += e.creditPaise;
    totalDebitPaise += e.debitPaise;
  }

  return {
    entries,
    summary: {
      count: entries.length,
      totalCredit: Number((totalCreditPaise / 100).toFixed(2)),
      totalDebit: Number((totalDebitPaise / 100).toFixed(2)),
      netBalance: Number(((totalCreditPaise - totalDebitPaise) / 100).toFixed(2)),
    },
  };
}

export async function createBankCashEntry(body: any, actor: { id: string; name: string }) {
  const data = await validateAndNormalizePayload(body);
  const id = `bce-${randomUUID().slice(0, 12)}`;
  const now = new Date().toISOString();

  await runQuery(
    `INSERT INTO bank_cash_entries (
      id, entry_date, entry_type, entry_type_custom, note,
      party_kind, party_name, lead_id, trip_id, hotel_id,
      bank_cash, credit_paise, debit_paise,
      created_by, created_by_name, created_at,
      updated_by, updated_by_name, updated_at,
      deleted_at, deleted_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '', '')`,
    [
      id,
      data.entryDate,
      data.entryType,
      data.entryTypeCustom,
      data.note,
      data.partyKind,
      data.partyName,
      data.leadId,
      data.tripId,
      data.hotelId,
      data.bankCash,
      data.creditPaise,
      data.debitPaise,
      actor.id,
      actor.name,
      now,
      actor.id,
      actor.name,
      now,
    ],
  );

  const created = await queryOne('SELECT * FROM bank_cash_entries WHERE id = ?', [id]);
  return presentEntry(created);
}

export async function updateBankCashEntry(id: string, body: any, actor: { id: string; name: string }) {
  const existing = await queryOne("SELECT * FROM bank_cash_entries WHERE id = ? AND deleted_at = ''", [id]);
  if (!existing) {
    throw fail('Bank & Cash entry not found.', 404);
  }

  const data = await validateAndNormalizePayload(body);
  const now = new Date().toISOString();

  await runQuery(
    `UPDATE bank_cash_entries SET
      entry_date = ?,
      entry_type = ?,
      entry_type_custom = ?,
      note = ?,
      party_kind = ?,
      party_name = ?,
      lead_id = ?,
      trip_id = ?,
      hotel_id = ?,
      bank_cash = ?,
      credit_paise = ?,
      debit_paise = ?,
      updated_by = ?,
      updated_by_name = ?,
      updated_at = ?
     WHERE id = ? AND deleted_at = ''`,
    [
      data.entryDate,
      data.entryType,
      data.entryTypeCustom,
      data.note,
      data.partyKind,
      data.partyName,
      data.leadId,
      data.tripId,
      data.hotelId,
      data.bankCash,
      data.creditPaise,
      data.debitPaise,
      actor.id,
      actor.name,
      now,
      id,
    ],
  );

  const updated = await queryOne('SELECT * FROM bank_cash_entries WHERE id = ?', [id]);
  return presentEntry(updated);
}

export async function softDeleteBankCashEntry(id: string, actor: { id: string; name: string }) {
  const existing = await queryOne("SELECT * FROM bank_cash_entries WHERE id = ? AND deleted_at = ''", [id]);
  if (!existing) {
    throw fail('Bank & Cash entry not found.', 404);
  }

  const now = new Date().toISOString();
  await runQuery(
    `UPDATE bank_cash_entries SET deleted_at = ?, deleted_by = ?, updated_by = ?, updated_by_name = ?, updated_at = ? WHERE id = ?`,
    [now, actor.id, actor.id, actor.name, now, id],
  );
  return { success: true, id };
}

export async function searchLeadsForAccounts(q: string) {
  const term = (q || '').trim().toLowerCase();
  const rows = term
    ? await queryAll(
        `SELECT id, trip_id, name, destination, phone, status
         FROM leads
         WHERE LOWER(name) LIKE ? OR LOWER(trip_id) LIKE ?
         ORDER BY created_at DESC
         LIMIT 25`,
        [`%${term}%`, `%${term}%`],
      )
    : await queryAll(
        `SELECT id, trip_id, name, destination, phone, status
         FROM leads
         ORDER BY created_at DESC
         LIMIT 25`,
      );

  return rows.map((r: any) => ({
    leadId: r.id,
    tripId: r.trip_id,
    name: r.name,
    destination: r.destination || '',
    phone: r.phone || '',
    status: r.status || '',
  }));
}

export async function searchHotelsForAccounts(q: string) {
  const term = (q || '').trim().toLowerCase();
  const rateRows = term
    ? await queryAll(
        `SELECT id, name, city, category FROM hotel_rates
         WHERE deleted_at = '' AND (LOWER(name) LIKE ? OR LOWER(city) LIKE ?)
         ORDER BY name COLLATE NOCASE LIMIT 25`,
        [`%${term}%`, `%${term}%`],
      )
    : await queryAll(
        `SELECT id, name, city, category FROM hotel_rates
         WHERE deleted_at = '' ORDER BY name COLLATE NOCASE LIMIT 25`,
      );

  const results: Array<{ hotelId: string | null; name: string; city: string; source: 'hotel_rates' | 'ops_vouchers' }> = rateRows.map((r: any) => ({
    hotelId: r.id,
    name: r.name,
    city: r.city || '',
    source: 'hotel_rates',
  }));

  const seenNames = new Set(results.map(r => r.name.toLowerCase()));
  const voucherRows = term
    ? await queryAll(
        `SELECT DISTINCT hotel_name, city FROM ops_vouchers
         WHERE hotel_name != '' AND (LOWER(hotel_name) LIKE ? OR LOWER(city) LIKE ?)
         ORDER BY hotel_name COLLATE NOCASE LIMIT 20`,
        [`%${term}%`, `%${term}%`],
      )
    : await queryAll(
        `SELECT DISTINCT hotel_name, city FROM ops_vouchers
         WHERE hotel_name != '' ORDER BY hotel_name COLLATE NOCASE LIMIT 20`,
      );

  for (const v of voucherRows) {
    const key = String(v.hotel_name || '').trim().toLowerCase();
    if (key && !seenNames.has(key)) {
      seenNames.add(key);
      results.push({
        hotelId: null,
        name: v.hotel_name,
        city: v.city || '',
        source: 'ops_vouchers',
      });
    }
  }

  return results.slice(0, 25);
}
