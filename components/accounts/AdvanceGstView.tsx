import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  RefreshCw,
  Percent,
  Calendar,
  AlertTriangle,
  Receipt,
} from 'lucide-react';
import {
  BankCashEntry,
  fetchBankCashEntries,
} from '../../services/accountsService';
import { exportAccountsData, ExportFormat } from '../../utils/accountsExport';
import { AccountsExportMenu } from './AccountsExportMenu';

const FIXED_GST_PERCENT = 18;
const COMMISSION_PRESETS = [5, 10, 12, 15, 20];
export const ADVANCE_COMMISSION_STORAGE_KEY = 'kingsland_advance_gst_commission_pct';
export const ADVANCE_ROW_OVERRIDES_STORAGE_KEY = 'kingsland_advance_gst_row_overrides';

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const AdvanceGstView: React.FC = () => {
  const [entries, setEntries] = useState<BankCashEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [commissionPercent, setCommissionPercent] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(ADVANCE_COMMISSION_STORAGE_KEY);
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) return parsed;
      }
    } catch {}
    return 10;
  });
  const [rowCommissionOverrides, setRowCommissionOverrides] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(ADVANCE_ROW_OVERRIDES_STORAGE_KEY);
      if (saved) return JSON.parse(saved) || {};
    } catch {}
    return {};
  });

  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(ADVANCE_COMMISSION_STORAGE_KEY, String(commissionPercent));
    } catch {}
  }, [commissionPercent]);

  useEffect(() => {
    try {
      localStorage.setItem(ADVANCE_ROW_OVERRIDES_STORAGE_KEY, JSON.stringify(rowCommissionOverrides));
    } catch {}
  }, [rowCommissionOverrides]);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchBankCashEntries({
        entryType: 'Advance Payment',
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        search: search || undefined,
      });
      setEntries((res.entries || []).filter((e) => e.credit > 0));
    } catch (err: any) {
      setError(err?.message || 'Unable to load advance payments.');
    } finally {
      setLoading(false);
    }
  }, [dateFrom, dateTo, search]);

  useEffect(() => {
    loadEntries();
  }, [loadEntries]);

  const rowsWithGst = useMemo(() => {
    return entries.map((entry) => {
      const commRate = rowCommissionOverrides[entry.id] ?? commissionPercent;
      const advanceAmount = Number(entry.credit || 0);
      const commissionAmount = Number(((advanceAmount * commRate) / 100).toFixed(2));
      const gstAmount = Number(((commissionAmount * FIXED_GST_PERCENT) / 100).toFixed(2));
      return {
        ...entry,
        commRate,
        advanceAmount,
        commissionAmount,
        gstAmount,
      };
    });
  }, [entries, commissionPercent, rowCommissionOverrides]);

  const totals = useMemo(() => {
    return rowsWithGst.reduce(
      (acc, r) => {
        acc.advance += r.advanceAmount;
        acc.commission += r.commissionAmount;
        acc.gst += r.gstAmount;
        return acc;
      },
      { advance: 0, commission: 0, gst: 0 },
    );
  }, [rowsWithGst]);

  const handleGlobalCommissionChange = (val: number) => {
    const clamped = Number.isFinite(val) ? Math.max(0, Math.min(100, val)) : 0;
    setCommissionPercent(clamped);
    setRowCommissionOverrides({});
  };

  const handleExport = (format: ExportFormat) => {
    exportAccountsData(
      {
        filenameBase: 'advance_gst',
        title: 'Kingsland Holidays — Advance GST',
        subtitle: `Commission: ${commissionPercent}% | Fixed GST: ${FIXED_GST_PERCENT}% on Commission | Entries: ${rowsWithGst.length}`,
        headers: ['Date', 'Party Name', 'Trip ID', 'Entry Type', 'Bank / Cash', 'Advance Payment (INR)', 'Commission %', 'Commission (INR)', 'GST 18% on Comm. (INR)'],
        rows: rowsWithGst.map((r) => [
          r.entryDate,
          r.partyName,
          r.tripId || '',
          r.entryType,
          r.bankCash,
          r.advanceAmount.toFixed(2),
          `${r.commRate}%`,
          r.commissionAmount.toFixed(2),
          r.gstAmount.toFixed(2),
        ]),
        summaryRows: [
          ['', '', '', '', 'TOTALS', totals.advance.toFixed(2), `${commissionPercent}%`, totals.commission.toFixed(2), totals.gst.toFixed(2)],
        ],
      },
      format,
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-xl bg-surface border border-line shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-brand-ink font-bold text-xs uppercase tracking-wider">
            <Receipt className="w-4 h-4" />
            <span>Kingsland Financial Management</span>
          </div>
          <h2 className="text-2xl font-semibold text-content mt-1">Advance GST</h2>
          <p className="text-sm text-secondary mt-0.5">
            Client advance payments with selectable Commission % and fixed 18% GST on commission.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={loadEntries}
            className="p-2 rounded-xl bg-subtle hover:bg-hover border border-line text-secondary hover:text-content transition-colors cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <AccountsExportMenu onExport={handleExport} />
        </div>
      </div>

      {/* Commission % Selector + Filters */}
      <div className="p-4 rounded-xl bg-surface border border-line shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-secondary flex items-center gap-1">
              <Percent className="w-3.5 h-3.5 text-brand-ink" />
              <span>Commission %:</span>
            </span>
            {COMMISSION_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => handleGlobalCommissionChange(preset)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  commissionPercent === preset && Object.keys(rowCommissionOverrides).length === 0
                    ? 'bg-brand-soft border-brand-line text-brand-ink'
                    : 'bg-canvas border-line text-secondary hover:bg-subtle'
                }`}
              >
                {preset}%
              </button>
            ))}
            <div className="flex items-center gap-1 bg-canvas border border-line rounded-lg px-2 py-1">
              <input
                type="number"
                min={0}
                max={100}
                step="0.1"
                value={commissionPercent}
                onChange={(e) => handleGlobalCommissionChange(parseFloat(e.target.value) || 0)}
                className="w-14 bg-transparent text-xs font-mono font-semibold text-content outline-none"
                aria-label="Custom Commission percentage"
              />
              <span className="text-xs text-muted">%</span>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-warning-soft border border-warning-line text-warning-ink text-xs font-semibold">
              GST Fixed: {FIXED_GST_PERCENT}% on Commission
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-line">
          <div className="relative">
            <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search client, Trip ID, bank/cash..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-canvas border border-line text-sm text-content outline-none focus:border-brand-line"
            />
          </div>
          <div className="flex items-center gap-2 bg-canvas border border-line rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
            <span className="text-xs text-muted">From</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="bg-transparent text-xs text-content outline-none w-full"
            />
          </div>
          <div className="flex items-center gap-2 bg-canvas border border-line rounded-lg px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-muted shrink-0" />
            <span className="text-xs text-muted">To</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="bg-transparent text-xs text-content outline-none w-full"
            />
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-surface border border-line">
          <span className="text-xs font-semibold text-secondary uppercase">Advance Payments</span>
          <div className="text-xl font-bold font-mono text-content mt-1">{formatInr(totals.advance)}</div>
          <span className="text-xs text-muted">{rowsWithGst.length} payment(s)</span>
        </div>
        <div className="p-4 rounded-xl bg-brand-soft/60 border border-brand-line">
          <span className="text-xs font-semibold text-brand-ink uppercase">Commission ({commissionPercent}%)</span>
          <div className="text-xl font-bold font-mono text-brand-ink mt-1">{formatInr(totals.commission)}</div>
          <span className="text-xs text-secondary">Commission on advance payments</span>
        </div>
        <div className="p-4 rounded-xl bg-warning-soft/70 border border-warning-line">
          <span className="text-xs font-semibold text-warning-ink uppercase">GST ({FIXED_GST_PERCENT}% on Comm.)</span>
          <div className="text-xl font-bold font-mono text-warning-ink mt-1">{formatInr(totals.gst)}</div>
          <span className="text-xs text-secondary">Fixed 18% GST on commission</span>
        </div>
        <div className="p-4 rounded-xl bg-success-soft/70 border border-success-line">
          <span className="text-xs font-semibold text-success-ink uppercase">Commission + GST</span>
          <div className="text-xl font-bold font-mono text-success-ink mt-1">
            {formatInr(totals.commission + totals.gst)}
          </div>
          <span className="text-xs text-secondary">Total commission incl. 18% GST</span>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-danger-soft border border-danger-line text-danger-ink text-sm flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Table */}
      <div className="border border-line rounded-xl bg-surface shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-subtle text-secondary font-semibold border-b border-line uppercase tracking-wider">
                <th className="py-3.5 px-4 whitespace-nowrap">Date</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Client / Party Name</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Entry Type &amp; Note</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Bank / Cash</th>
                <th className="py-3.5 px-4 whitespace-nowrap text-right">Advance (₹)</th>
                <th className="py-3.5 px-4 whitespace-nowrap text-center">Commission %</th>
                <th className="py-3.5 px-4 whitespace-nowrap text-right">Commission (₹)</th>
                <th className="py-3.5 px-4 whitespace-nowrap text-right">GST 18% (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rowsWithGst.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-secondary">
                    {loading ? 'Loading advance payments...' : 'No client advance payments found in Bank & Cash Entry.'}
                  </td>
                </tr>
              ) : (
                rowsWithGst.map((row) => (
                  <tr key={row.id} className="hover:bg-canvas/60">
                    <td className="py-3 px-4 font-mono text-secondary whitespace-nowrap">{row.entryDate}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-content">{row.partyName}</div>
                      {row.tripId && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-brand-soft text-brand-ink font-mono text-[11px]">
                          {row.tripId}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-content">{row.entryType}</span>
                      {row.note && <div className="text-muted text-[11px] mt-0.5">{row.note}</div>}
                    </td>
                    <td className="py-3 px-4 text-content font-medium">{row.bankCash}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-content">
                      {formatInr(row.advanceAmount)}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center gap-1 bg-canvas border border-line rounded-md px-1.5 py-0.5">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.1"
                          value={row.commRate}
                          onChange={(e) => {
                            const nextVal = parseFloat(e.target.value);
                            setRowCommissionOverrides((prev) => ({
                              ...prev,
                              [row.id]: Number.isFinite(nextVal) ? Math.max(0, Math.min(100, nextVal)) : 0,
                            }));
                          }}
                          className="w-12 bg-transparent text-center font-mono text-xs text-content outline-none"
                          aria-label={`Commission percentage for ${row.partyName}`}
                        />
                        <span className="text-muted">%</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-brand-ink">
                      {formatInr(row.commissionAmount)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-warning-ink">
                      {formatInr(row.gstAmount)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
