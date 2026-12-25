import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  X,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
  AlertTriangle,
  Calendar,
  Building2,
  User,
  FileText,
} from 'lucide-react';
import {
  BankCashEntry,
  BankCashEntryType,
  BankCashPartyKind,
  BankCashSummary,
  HotelLookupItem,
  LeadLookupItem,
  createBankCashEntry,
  deleteBankCashEntry,
  fetchBankCashEntries,
  searchAccountHotels,
  searchAccountLeads,
  updateBankCashEntry,
} from '../../services/accountsService';
import { exportAccountsData, ExportFormat } from '../../utils/accountsExport';
import { AccountsExportMenu } from './AccountsExportMenu';

const ENTRY_TYPES: BankCashEntryType[] = [
  'Customer',
  'Advance Payment',
  'Hotel',
  'Reimbursement',
  'Office Expense',
  'Salary',
  'Other Expenses',
  'Miscellaneous',
  'Manual Entry',
];

const PARTY_KINDS: BankCashPartyKind[] = ['Customer', 'Manual Entry'];

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatAuditTime(iso: string): string {
  if (!iso) return '';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface BankCashEntryViewProps {
  isViewOnly?: boolean;
  lockedEntryType?: BankCashEntryType;
  title?: string;
  subtitle?: string;
}

export const BankCashEntryView: React.FC<BankCashEntryViewProps> = ({
  isViewOnly = false,
  lockedEntryType,
  title = 'Bank & Cash Entry',
  subtitle = 'Record and track all cash and bank inflows (Credit) and outflows (Debit) with linked Customer Trips and Hotels.',
}) => {
  const [entries, setEntries] = useState<BankCashEntry[]>([]);
  const [summary, setSummary] = useState<BankCashSummary>({
    count: 0,
    totalCredit: 0,
    totalDebit: 0,
    netBalance: 0,
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Filters
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [filterEntryType, setFilterEntryType] = useState('all');
  const [filterBankCash, setFilterBankCash] = useState('');
  const [filterSearch, setFilterSearch] = useState('');

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<BankCashEntry | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields (in exact spec order)
  const [entryDate, setEntryDate] = useState(todayIso());
  const [entryType, setEntryType] = useState<BankCashEntryType>('Customer');
  const [entryTypeCustom, setEntryTypeCustom] = useState('');
  const [note, setNote] = useState('');
  const [partyKind, setPartyKind] = useState<BankCashPartyKind>('Customer');
  const [partyName, setPartyName] = useState('');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [selectedTripId, setSelectedTripId] = useState('');
  const [selectedHotelId, setSelectedHotelId] = useState<string | null>(null);
  const [tripLinkQuery, setTripLinkQuery] = useState('');
  const [showTripSuggestions, setShowTripSuggestions] = useState(false);
  const [tripSuggestions, setTripSuggestions] = useState<LeadLookupItem[]>([]);
  const tripLinkBoxRef = useRef<HTMLDivElement>(null);
  const [bankCash, setBankCash] = useState('');
  const [creditInput, setCreditInput] = useState('');
  const [debitInput, setDebitInput] = useState('');

  // Lookup suggestions
  const [leadSuggestions, setLeadSuggestions] = useState<LeadLookupItem[]>([]);
  const [hotelSuggestions, setHotelSuggestions] = useState<HotelLookupItem[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const lookupBoxRef = useRef<HTMLDivElement>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<BankCashEntry | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await fetchBankCashEntries({
        dateFrom,
        dateTo,
        entryType: lockedEntryType || filterEntryType,
        bankCash: filterBankCash,
        search: filterSearch,
      });
      setEntries(data.entries);
      setSummary(data.summary);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to load Bank & Cash entries.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, lockedEntryType, filterEntryType, filterBankCash, filterSearch]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadEntries();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadEntries]);

  // Close lookup dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (lookupBoxRef.current && !lookupBoxRef.current.contains(e.target as Node)) {
        setShowSuggestions(false);
      }
      if (tripLinkBoxRef.current && !tripLinkBoxRef.current.contains(e.target as Node)) {
        setShowTripSuggestions(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Fetch Customer or Hotel suggestions as user types
  useEffect(() => {
    if (!isModalOpen) return;
    if (partyKind === 'Customer') {
      const t = setTimeout(() => {
        searchAccountLeads(partyName).then(setLeadSuggestions).catch(() => setLeadSuggestions([]));
      }, 150);
      return () => clearTimeout(t);
    }
    if (partyKind === 'Hotel') {
      const t = setTimeout(() => {
        searchAccountHotels(partyName).then(setHotelSuggestions).catch(() => setHotelSuggestions([]));
      }, 150);
      return () => clearTimeout(t);
    }
  }, [isModalOpen, partyKind, partyName]);

  useEffect(() => {
    if (!isModalOpen || entryType !== 'Other Expenses' || partyKind === 'Customer') return;
    const t = setTimeout(() => {
      searchAccountLeads(tripLinkQuery).then(setTripSuggestions).catch(() => setTripSuggestions([]));
    }, 150);
    return () => clearTimeout(t);
  }, [isModalOpen, entryType, partyKind, tripLinkQuery]);

  const openAddModal = () => {
    const initialType: BankCashEntryType = lockedEntryType || 'Customer';
    const initialPartyKind: BankCashPartyKind =
      initialType === 'Hotel' ? 'Hotel' : initialType === 'Customer' || initialType === 'Advance Payment' ? 'Customer' : 'Manual Entry';
    setEditingEntry(null);
    setEntryDate(todayIso());
    setEntryType(initialType);
    setEntryTypeCustom('');
    setNote('');
    setPartyKind(initialPartyKind);
    setPartyName('');
    setSelectedLeadId(null);
    setSelectedTripId('');
    setSelectedHotelId(null);
    setTripLinkQuery('');
    setBankCash('');
    setCreditInput('');
    setDebitInput('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (entry: BankCashEntry) => {
    setEditingEntry(entry);
    setEntryDate(entry.entryDate);
    setEntryType(entry.entryType);
    setEntryTypeCustom(entry.entryTypeCustom || '');
    setNote(entry.note || '');
    setPartyKind(entry.partyKind);
    setPartyName(
      entry.partyKind === 'Customer' && entry.tripId
        ? `${entry.partyName} - ${entry.tripId}`
        : entry.partyName,
    );
    setSelectedLeadId(entry.leadId);
    setSelectedTripId(entry.tripId || '');
    setSelectedHotelId(entry.hotelId);
    setTripLinkQuery(entry.tripId ? entry.tripId : '');
    setBankCash(entry.bankCash);
    setCreditInput(entry.credit > 0 ? String(entry.credit) : '');
    setDebitInput(entry.debit > 0 ? String(entry.debit) : '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleEntryTypeChange = (nextType: BankCashEntryType) => {
    setEntryType(nextType);
    if (nextType !== 'Manual Entry') {
      setEntryTypeCustom('');
    }
    // Preselect Party Name option if Entry Type is Customer or Advance Payment
    if (nextType === 'Customer' || nextType === 'Advance Payment') {
      if (partyKind !== 'Customer') {
        setPartyKind('Customer');
        setPartyName('');
        setSelectedLeadId(null);
        setSelectedTripId('');
        setSelectedHotelId(null);
      }
    } else if (nextType === 'Hotel' && partyKind !== 'Manual Entry') {
      setPartyKind('Manual Entry');
      setPartyName('');
      setSelectedLeadId(null);
      setSelectedTripId('');
      setSelectedHotelId(null);
    }
  };

  const handlePartyKindChange = (nextKind: BankCashPartyKind) => {
    setPartyKind(nextKind);
    setPartyName('');
    setSelectedLeadId(null);
    setSelectedTripId('');
    setSelectedHotelId(null);
  };

  const handleCreditChange = (val: string) => {
    setCreditInput(val);
    if (val.trim() && Number(val) > 0) {
      setDebitInput('');
    }
  };

  const handleDebitChange = (val: string) => {
    setDebitInput(val);
    if (val.trim() && Number(val) > 0) {
      setCreditInput('');
    }
  };

  const validateClientForm = (): string | null => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(entryDate)) return 'Please select a valid Date.';
    if (entryType === 'Manual Entry' && !entryTypeCustom.trim()) {
      return 'Please enter a custom Entry Type.';
    }
    if (partyKind === 'Customer' && !selectedLeadId && !selectedTripId) {
      return 'Please select a Customer - Trip ID from the dropdown suggestions.';
    }
    if (!partyName.trim()) {
      return 'Please enter or select a Party Name.';
    }
    if (!bankCash.trim()) {
      return 'Please enter Bank / Cash (e.g. "Cash" or "HDFC Bank").';
    }
    const cStr = creditInput.trim();
    const dStr = debitInput.trim();
    const decimalRegex = /^\d+(\.\d{1,2})?$/;
    if (cStr && !decimalRegex.test(cStr)) {
      return 'Credit must be a valid positive number with up to 2 decimal places.';
    }
    if (dStr && !decimalRegex.test(dStr)) {
      return 'Debit must be a valid positive number with up to 2 decimal places.';
    }
    const cVal = cStr ? Number(cStr) : 0;
    const dVal = dStr ? Number(dStr) : 0;
    if ((cVal > 0 && dVal > 0) || (cVal <= 0 && dVal <= 0)) {
      return 'Enter either a Credit amount or a Debit amount greater than zero, not both.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validateClientForm();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setSubmitting(true);
    setFormError(null);
    try {
      const payload = {
        entryDate,
        entryType,
        entryTypeCustom: entryType === 'Manual Entry' ? entryTypeCustom.trim() : '',
        note: note.trim(),
        partyKind,
        partyName: partyName.trim(),
        leadId: partyKind === 'Customer' || entryType === 'Other Expenses' ? selectedLeadId : null,
        tripId: partyKind === 'Customer' || entryType === 'Other Expenses' ? selectedTripId : '',
        hotelId: partyKind === 'Hotel' ? selectedHotelId : null,
        bankCash: bankCash.trim(),
        credit: creditInput.trim() || 0,
        debit: debitInput.trim() || 0,
      };
      if (editingEntry) {
        await updateBankCashEntry(editingEntry.id, payload);
      } else {
        await createBankCashEntry(payload);
      }
      setIsModalOpen(false);
      await loadEntries();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save entry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteBankCashEntry(deleteTarget.id);
      setDeleteTarget(null);
      await loadEntries();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to delete entry.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const clearFilters = () => {
    setDateFrom('');
    setDateTo('');
    setFilterEntryType('all');
    setFilterBankCash('');
    setFilterSearch('');
  };

  const hasActiveFilters = Boolean(dateFrom || dateTo || (!lockedEntryType && filterEntryType !== 'all') || filterBankCash || filterSearch);

  const handleExport = (format: ExportFormat) => {
    exportAccountsData(
      {
        filenameBase: title.toLowerCase().replace(/\s+/g, '_'),
        title: `Kingsland Holidays — ${title}`,
        subtitle: `Filtered entries: ${entries.length} | Exported on ${new Date().toLocaleString('en-IN')}`,
        headers: ['Date', 'Entry Type', 'Note', 'Party Kind', 'Party Name', 'Trip ID', 'Bank / Cash', 'Credit (INR)', 'Debit (INR)', 'Created By', 'Updated By'],
        rows: entries.map((item) => [
          item.entryDate,
          item.entryType === 'Manual Entry' && item.entryTypeCustom ? item.entryTypeCustom : item.entryType,
          item.note || '',
          item.partyKind,
          item.partyName,
          item.tripId || '',
          item.bankCash,
          item.credit > 0 ? item.credit.toFixed(2) : '',
          item.debit > 0 ? item.debit.toFixed(2) : '',
          item.createdByName || '',
          item.updatedByName || '',
        ]),
        summaryRows: [
          ['', '', '', '', '', 'TOTALS', `${summary.count} entries`, summary.totalCredit.toFixed(2), summary.totalDebit.toFixed(2), 'Net Balance', summary.netBalance.toFixed(2)],
        ],
      },
      format,
    );
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="p-6 rounded-xl bg-surface border border-line text-content shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-brand-ink font-semibold text-xs uppercase tracking-wider">
            <Wallet className="w-4 h-4" />
            <span>Accounts Desk</span>
          </div>
          <h2 className="text-2xl font-semibold text-content mt-1">{title}</h2>
          <p className="text-sm text-secondary mt-0.5">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <AccountsExportMenu disabled={entries.length === 0} onExport={handleExport} />

          <button
            type="button"
            onClick={loadEntries}
            className="p-2.5 rounded-xl bg-subtle hover:bg-hover border border-line text-secondary hover:text-content transition-colors cursor-pointer"
            title="Refresh entries"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>

          {isViewOnly ? (
            <span className="px-3 py-1.5 rounded-full bg-warning-soft text-warning-ink border border-warning-line text-xs font-semibold uppercase">
              View Only
            </span>
          ) : (
            <button
              type="button"
              onClick={openAddModal}
              className="px-4 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-on-brand font-semibold text-sm flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Entry</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="p-5 rounded-xl bg-surface border border-line shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Total Credit</span>
            <span className="p-1.5 rounded-lg bg-success-soft text-success-ink border border-success-line">
              <ArrowDownLeft className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-semibold text-success-ink font-mono tabular-nums">
            {formatInr(summary.totalCredit)}
          </div>
          <p className="text-xs text-muted">Amount received across {summary.count} filtered {summary.count === 1 ? 'entry' : 'entries'}</p>
        </div>

        <div className="p-5 rounded-xl bg-surface border border-line shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Total Debit</span>
            <span className="p-1.5 rounded-lg bg-danger-soft text-danger-ink border border-danger-line">
              <ArrowUpRight className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-semibold text-danger-ink font-mono tabular-nums">
            {formatInr(summary.totalDebit)}
          </div>
          <p className="text-xs text-muted">Amount paid across filtered entries</p>
        </div>

        <div className="p-5 rounded-xl bg-surface border border-line shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-secondary">Net Balance</span>
            <span className="p-1.5 rounded-lg bg-brand-soft text-brand-ink border border-brand-line">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className={`text-2xl font-semibold font-mono tabular-nums ${summary.netBalance >= 0 ? 'text-content' : 'text-danger-ink'}`}>
            {summary.netBalance < 0 ? `-${formatInr(Math.abs(summary.netBalance))}` : formatInr(summary.netBalance)}
          </div>
          <p className="text-xs text-muted">Total Credit minus Total Debit</p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="p-4 rounded-xl bg-surface border border-line shadow-2xs space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-semibold text-secondary mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full bg-canvas border border-line rounded-lg px-3 py-1.5 text-sm text-content outline-none focus:border-brand-line"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-secondary mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full bg-canvas border border-line rounded-lg px-3 py-1.5 text-sm text-content outline-none focus:border-brand-line"
            />
          </div>

          {!lockedEntryType && (
            <div>
              <label className="block text-xs font-semibold text-secondary mb-1">Entry Type</label>
              <select
                value={filterEntryType}
                onChange={(e) => setFilterEntryType(e.target.value)}
                className="w-full bg-canvas border border-line rounded-lg px-3 py-1.5 text-sm text-content outline-none focus:border-brand-line"
              >
                <option value="all">All Entry Types</option>
                {ENTRY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-secondary mb-1">Bank / Cash</label>
            <input
              type="text"
              value={filterBankCash}
              onChange={(e) => setFilterBankCash(e.target.value)}
              placeholder="e.g. Cash, HDFC..."
              className="w-full bg-canvas border border-line rounded-lg px-3 py-1.5 text-sm text-content placeholder:text-muted outline-none focus:border-brand-line"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-secondary mb-1">Customer / Trip ID / Note</label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={filterSearch}
                onChange={(e) => setFilterSearch(e.target.value)}
                placeholder="Name or Trip ID..."
                className="w-full bg-canvas border border-line rounded-lg pl-8 pr-3 py-1.5 text-sm text-content placeholder:text-muted outline-none focus:border-brand-line"
              />
            </div>
          </div>
        </div>

        {hasActiveFilters && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-semibold text-brand-ink hover:underline cursor-pointer"
            >
              Clear all filters
            </button>
          </div>
        )}
      </div>

      {errorMsg && (
        <div role="alert" className="p-4 rounded-xl bg-danger-soft border border-danger-line text-danger-ink text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Entries Table (Desktop) & Cards (Mobile) */}
      <div className="bg-surface border border-line rounded-xl shadow-sm overflow-hidden">
        {loading && entries.length === 0 ? (
          <div className="p-12 text-center text-secondary text-sm flex items-center justify-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin text-brand-ink" />
            <span>Loading Bank & Cash entries...</span>
          </div>
        ) : entries.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Wallet className="w-10 h-10 text-muted mx-auto" />
            <p className="text-sm font-semibold text-content">No Bank & Cash entries found</p>
            <p className="text-xs text-secondary">
              {hasActiveFilters ? 'Try clearing or adjusting your filters.' : 'Click "Add Entry" to record your first transaction.'}
            </p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-sm border-collapse">
                <thead>
                  <tr className="bg-subtle border-b border-line text-xs uppercase tracking-wider text-secondary">
                    <th className="py-3.5 px-4 whitespace-nowrap">Entry Type & Note</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Party Name</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Bank / Cash</th>
                    <th className="py-3.5 px-4 whitespace-nowrap text-right">Credit (INR)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap text-right">Debit (INR)</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Date & Audit</th>
                    {!isViewOnly && <th className="py-3.5 px-4 whitespace-nowrap text-center">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {entries.map((item) => {
                    const displayType = item.entryType === 'Manual Entry' && item.entryTypeCustom
                      ? item.entryTypeCustom
                      : item.entryType;
                    return (
                      <tr key={item.id} className="hover:bg-subtle/60 transition-colors align-top">
                        {/* 1st column: Entry Type + smaller Note below */}
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-brand-soft text-brand-ink border border-brand-line">
                            {displayType}
                          </span>
                          {item.note && (
                            <p className="text-xs text-muted mt-1 max-w-xs leading-snug">{item.note}</p>
                          )}
                        </td>

                        {/* 2nd column: Party Name */}
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-content">{item.partyName}</div>
                          <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                            <span className="text-[11px] font-medium text-muted">{item.partyKind}</span>
                            {item.tripId && (
                              <span className="text-[11px] font-mono font-semibold px-1.5 py-0.2 rounded bg-subtle border border-line text-secondary">
                                {item.tripId}
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 3rd column: Bank / Cash */}
                        <td className="py-3.5 px-4 font-medium text-content whitespace-nowrap">
                          {item.bankCash}
                        </td>

                        {/* 4th column: Credit */}
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {item.credit > 0 ? (
                            <span className="font-semibold text-success-ink">{formatInr(item.credit)}</span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>

                        {/* 5th column: Debit */}
                        <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                          {item.debit > 0 ? (
                            <span className="font-semibold text-danger-ink">{formatInr(item.debit)}</span>
                          ) : (
                            <span className="text-muted">—</span>
                          )}
                        </td>

                        {/* Date & Audit */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="text-xs font-semibold text-content">{item.entryDate}</div>
                          <div className="text-[11px] text-muted mt-0.5">
                            {item.updatedAt && item.updatedAt !== item.createdAt
                              ? `Updated by ${item.updatedByName || 'User'} · ${formatAuditTime(item.updatedAt)}`
                              : `By ${item.createdByName || 'User'} · ${formatAuditTime(item.createdAt)}`}
                          </div>
                        </td>

                        {!isViewOnly && (
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditModal(item)}
                                className="p-1.5 rounded-lg text-secondary hover:text-brand-ink hover:bg-hover transition-colors cursor-pointer"
                                title="Edit entry"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(item)}
                                className="p-1.5 rounded-lg text-secondary hover:text-danger-ink hover:bg-danger-soft transition-colors cursor-pointer"
                                title="Delete entry"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <div className="md:hidden divide-y divide-line">
              {entries.map((item) => {
                const displayType = item.entryType === 'Manual Entry' && item.entryTypeCustom
                  ? item.entryTypeCustom
                  : item.entryType;
                return (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-brand-soft text-brand-ink border border-brand-line">
                          {displayType}
                        </span>
                        {item.note && <p className="text-xs text-muted mt-1">{item.note}</p>}
                      </div>
                      <span className="text-xs font-medium text-secondary shrink-0">{item.entryDate}</span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-semibold text-content">{item.partyName}</div>
                        <div className="text-xs text-muted flex items-center gap-1.5">
                          <span>{item.partyKind}</span>
                          {item.tripId && (
                            <span className="font-mono px-1.5 rounded bg-subtle border border-line text-secondary">
                              {item.tripId}
                            </span>
                          )}
                          <span>· {item.bankCash}</span>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        {item.credit > 0 ? (
                          <div className="text-sm font-semibold text-success-ink">+{formatInr(item.credit)}</div>
                        ) : (
                          <div className="text-sm font-semibold text-danger-ink">-{formatInr(item.debit)}</div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-1 border-t border-line/60 text-[11px] text-muted">
                      <span>
                        {item.updatedAt && item.updatedAt !== item.createdAt
                          ? `Updated by ${item.updatedByName || 'User'}`
                          : `By ${item.createdByName || 'User'}`}
                      </span>
                      {!isViewOnly && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="text-brand-ink font-semibold cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            className="text-danger-ink font-semibold cursor-pointer"
                          >
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Add / Edit Entry Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-inverse/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-surface border border-line rounded-xl shadow-sm w-full max-w-lg overflow-hidden my-8">
            <div className="px-6 py-4 bg-subtle border-b border-line flex items-center justify-between">
              <h3 className="text-base font-semibold text-content">
                {editingEntry ? 'Edit Bank & Cash Entry' : 'Add Bank & Cash Entry'}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-muted hover:text-content hover:bg-hover cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto custom-scrollbar">
              {formError && (
                <div role="alert" className="p-3 rounded-lg bg-danger-soft border border-danger-line text-danger-ink text-xs font-medium flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              {/* 0. Date */}
              <div>
                <label className="block text-xs font-semibold text-secondary mb-1 flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Date *</span>
                </label>
                <input
                  type="date"
                  required
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm text-content outline-none focus:border-brand-line"
                />
              </div>

              {/* 1. Entry Type + optional Note */}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1">Entry Type *</label>
                  <select
                    value={entryType}
                    disabled={Boolean(lockedEntryType && !editingEntry)}
                    onChange={(e) => handleEntryTypeChange(e.target.value as BankCashEntryType)}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm text-content outline-none focus:border-brand-line disabled:opacity-75"
                  >
                    {ENTRY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {entryType === 'Manual Entry' && (
                  <div>
                    <label className="block text-xs font-semibold text-secondary mb-1">Custom Entry Type *</label>
                    <input
                      type="text"
                      required
                      value={entryTypeCustom}
                      onChange={(e) => setEntryTypeCustom(e.target.value)}
                      placeholder="Type custom entry type..."
                      className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm text-content outline-none focus:border-brand-line"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-secondary mb-1 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Note (Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional note shown below Entry Type in table..."
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm text-content outline-none focus:border-brand-line"
                  />
                </div>
              </div>

              {/* 2. Party Name */}
              <div className="space-y-2" ref={lookupBoxRef}>
                <label className="block text-xs font-semibold text-secondary">Party Name *</label>
                <div className="grid grid-cols-2 gap-2">
                  {PARTY_KINDS.map((kind) => (
                    <button
                      key={kind}
                      type="button"
                      onClick={() => handlePartyKindChange(kind)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        partyKind === kind
                          ? 'bg-brand-soft border-brand-line text-brand-ink'
                          : 'bg-canvas border-line text-secondary hover:bg-subtle'
                      }`}
                    >
                      {kind}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <div className="relative">
                    {partyKind === 'Customer' ? (
                      <User className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    ) : partyKind === 'Hotel' ? (
                      <Building2 className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    ) : null}
                    <input
                      type="text"
                      required
                      value={partyName}
                      onFocus={() => {
                        if (partyKind === 'Customer' || partyKind === 'Hotel') setShowSuggestions(true);
                      }}
                      onChange={(e) => {
                        setPartyName(e.target.value);
                        if (partyKind === 'Customer') {
                          setSelectedLeadId(null);
                          setSelectedTripId('');
                        } else if (partyKind === 'Hotel') {
                          setSelectedHotelId(null);
                        }
                        if (partyKind === 'Customer' || partyKind === 'Hotel') {
                          setShowSuggestions(true);
                        }
                      }}
                      placeholder={
                        partyKind === 'Customer'
                          ? 'Search Customer Name or Trip ID...'
                          : partyKind === 'Hotel'
                          ? 'Search existing hotel or type hotel name...'
                          : 'Enter party name...'
                      }
                      className={`w-full bg-canvas border border-line rounded-lg ${
                        partyKind === 'Manual Entry' ? 'px-3' : 'pl-8 pr-3'
                      } py-2 text-sm text-content outline-none focus:border-brand-line`}
                    />
                  </div>

                  {partyKind === 'Customer' && selectedTripId && (
                    <p className="text-[11px] text-success-ink font-medium mt-1">
                      Linked Trip: <span className="font-mono font-semibold">{selectedTripId}</span>
                    </p>
                  )}

                  {showSuggestions && partyKind === 'Customer' && leadSuggestions.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-surface border border-line rounded-lg shadow-md divide-y divide-line">
                      {leadSuggestions.map((lead) => (
                        <button
                          key={lead.leadId}
                          type="button"
                          onClick={() => {
                            setSelectedLeadId(lead.leadId);
                            setSelectedTripId(lead.tripId);
                            setPartyName(`${lead.name} - ${lead.tripId}`);
                            setShowSuggestions(false);
                          }}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-subtle flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="font-medium text-content truncate">
                            {lead.name} - <span className="font-mono text-brand-ink">{lead.tripId}</span>
                          </span>
                          {lead.destination && (
                            <span className="text-xs text-muted shrink-0">{lead.destination}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}

                  {showSuggestions && partyKind === 'Hotel' && hotelSuggestions.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-surface border border-line rounded-lg shadow-md divide-y divide-line">
                      {hotelSuggestions.map((hotel, idx) => (
                        <button
                          key={`${hotel.hotelId || hotel.name}-${idx}`}
                          type="button"
                          onClick={() => {
                            setSelectedHotelId(hotel.hotelId);
                            setPartyName(hotel.name);
                            setShowSuggestions(false);
                          }}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-subtle flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <span className="font-medium text-content truncate">{hotel.name}</span>
                          {hotel.city && <span className="text-xs text-muted shrink-0">{hotel.city}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Optional Trip Link when Entry Type is Other Expenses and Party is not Customer */}
              {entryType === 'Other Expenses' && partyKind !== 'Customer' && (
                <div className="space-y-1.5" ref={tripLinkBoxRef}>
                  <label className="block text-xs font-semibold text-secondary">
                    Link to Trip (Optional — shows in Trip Detailed Audit)
                  </label>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={tripLinkQuery}
                      onFocus={() => setShowTripSuggestions(true)}
                      onChange={(e) => {
                        setTripLinkQuery(e.target.value);
                        setSelectedLeadId(null);
                        setSelectedTripId('');
                        setShowTripSuggestions(true);
                      }}
                      placeholder="Search Customer Name or Trip ID..."
                      className="w-full bg-canvas border border-line rounded-lg pl-8 pr-8 py-2 text-sm text-content outline-none focus:border-brand-line"
                    />
                    {selectedTripId && (
                      <button
                        type="button"
                        onClick={() => {
                          setTripLinkQuery('');
                          setSelectedLeadId(null);
                          setSelectedTripId('');
                        }}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-content cursor-pointer"
                        title="Clear linked trip"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {showTripSuggestions && tripSuggestions.length > 0 && (
                      <div className="absolute z-30 left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-surface border border-line rounded-lg shadow-md divide-y divide-line">
                        {tripSuggestions.map((lead) => (
                          <button
                            key={lead.leadId}
                            type="button"
                            onClick={() => {
                              setSelectedLeadId(lead.leadId);
                              setSelectedTripId(lead.tripId);
                              setTripLinkQuery(`${lead.name} - ${lead.tripId}`);
                              setShowTripSuggestions(false);
                            }}
                            className="w-full text-left px-3 py-2 text-sm hover:bg-subtle flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <span className="font-medium text-content truncate">
                              {lead.name} - <span className="font-mono text-brand-ink">{lead.tripId}</span>
                            </span>
                            {lead.destination && (
                              <span className="text-xs text-muted shrink-0">{lead.destination}</span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {selectedTripId && (
                    <p className="text-[11px] text-success-ink font-medium">
                      Linked Trip: <span className="font-mono font-semibold">{selectedTripId}</span>
                    </p>
                  )}
                </div>
              )}

              {/* 3. Bank / Cash */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-secondary">Bank / Cash *</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['Bank', 'Cash'] as const).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBankCash(preset)}
                      className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        bankCash.trim().toLowerCase() === preset.toLowerCase()
                          ? 'bg-brand-soft border-brand-line text-brand-ink'
                          : 'bg-canvas border-line text-secondary hover:bg-subtle'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <input
                  type="text"
                  required
                  list="bank-cash-autofill-options"
                  value={bankCash}
                  onChange={(e) => setBankCash(e.target.value)}
                  placeholder='Select Bank / Cash above or type manually (e.g. "HDFC Bank")'
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm text-content outline-none focus:border-brand-line"
                />
                <datalist id="bank-cash-autofill-options">
                  <option value="Bank" />
                  <option value="Cash" />
                  {Array.from(
                    new Set(
                      entries
                        .map((e) => (e.bankCash || '').trim())
                        .filter((v) => v && v.toLowerCase() !== 'bank' && v.toLowerCase() !== 'cash'),
                    ),
                  ).map((val) => (
                    <option key={val} value={val} />
                  ))}
                </datalist>
              </div>

              {/* 4. Credit & 5. Debit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-success-ink mb-1">Credit (Received INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={creditInput}
                    onChange={(e) => handleCreditChange(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm font-mono text-content outline-none focus:border-brand-line"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-danger-ink mb-1">Debit (Paid INR)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={debitInput}
                    onChange={(e) => handleDebitChange(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-sm font-mono text-content outline-none focus:border-brand-line"
                  />
                </div>
              </div>
              <p className="text-[11px] text-muted">
                Enter either a Credit amount or a Debit amount greater than zero (up to 2 decimal places).
              </p>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-line">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-lg bg-subtle hover:bg-hover text-content text-sm font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-on-brand text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingEntry ? 'Update Entry' : 'Save Entry'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-inverse/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-surface border border-line rounded-xl shadow-sm w-full max-w-md p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-lg bg-danger-soft text-danger-ink border border-danger-line shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-content">Delete Bank & Cash Entry?</h3>
                <p className="text-sm text-secondary mt-1">
                  Are you sure you want to delete this entry for <strong>{deleteTarget.partyName}</strong> (
                  {deleteTarget.credit > 0 ? `Credit ${formatInr(deleteTarget.credit)}` : `Debit ${formatInr(deleteTarget.debit)}`}
                  )?
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-lg bg-subtle hover:bg-hover text-content text-sm font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-lg bg-danger-strong hover:opacity-95 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
