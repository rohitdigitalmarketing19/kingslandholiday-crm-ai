import React, { useState, useEffect, useMemo } from 'react';
import { exportAccountsData, ExportFormat } from '../utils/accountsExport';
import { AccountsExportMenu } from './accounts/AccountsExportMenu';
import {
  DollarSign,
  Search,
  Filter,
  Calendar,
  User,
  Phone,
  Mail,
  Building2,
  Car,
  CheckCircle2,
  TrendingUp,
  CreditCard,
  FileSpreadsheet,
  Briefcase,
  ShieldCheck,
  RefreshCw,
  Eye,
  X,
  Clock,
  Printer,
  ChevronRight,
  AlertCircle,
  ArrowUpRight,
  Receipt,
  FileText,
  Percent
} from 'lucide-react';
import { Lead } from '../types';
import { BankCashEntry, fetchBankCashEntries } from '../services/accountsService';
import {
  ADVANCE_COMMISSION_STORAGE_KEY,
  ADVANCE_ROW_OVERRIDES_STORAGE_KEY,
} from './accounts/AdvanceGstView';

interface AccountsViewProps {
  leads: Lead[];
  onUpdateLead?: (updatedLead: Lead) => void;
  isReadOnly?: boolean;
  onViewProposal?: (lead: Lead) => void;
}

export interface PaymentPartRecord {
  id: string;
  amount: number;
  paidAt: string;
  paymentMode?: string;
  paymentRef?: string;
  remarks?: string;
}

interface HotelDisbursement {
  id: string;
  hotelName: string;
  city: string;
  roomType: string;
  nights: number;
  totalCost: number;
  paidAmount: number;
  paymentStatus: 'Paid to Hotel' | 'Partially Paid' | 'Pending';
  paidAt: string;
  paymentMode: string;
  paymentRef: string;
  paymentRemarks: string;
  paymentLogs?: PaymentPartRecord[];
}

interface CompletedTripItem {
  id: string;
  bookingId: string;
  name: string;
  phone: string;
  email: string;
  destination: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  paxAdults: number;
  paxChildren: number;
  assignedOpsManager: string;

  // Financials - Customer Inflow
  totalAmount: number;
  receivedAmount: number;
  customerPaymentStatus: string;
  installments: Array<{
    id: string;
    title: string;
    amount: number;
    dueDate: string;
    status: string;
    paidAt?: string;
    paymentMode?: string;
    transactionRef?: string;
  }>;

  // Financials - Hotels
  hotelTotalCost: number;
  hotelPaidAmount: number;
  hotelPaymentStatus: 'Paid to Hotel' | 'Partially Paid' | 'Pending';
  hotelPaymentDate: string;
  hotelPaymentMode: string;
  hotelPaymentRef: string;
  hotelPaymentRemarks: string;
  hotelsList: HotelDisbursement[];

  // Financials - Cab & Driver
  cabTotalCost: number;
  cabPaidAmount: number;
  cabPaymentStatus: 'Paid to Driver' | 'Partially Paid' | 'Pending';
  cabPaymentDate: string;
  cabPaymentMode: string;
  cabPaymentRef: string;
  cabPaymentRemarks: string;
  cabPaymentLogs?: PaymentPartRecord[];
  driverName: string;
  driverPhone: string;
  cabModel: string;
  cabNumber: string;

  opsRemarks: string;
  status: string;

  // Bank & Cash Ledger Entries linked to this trip
  bankCashCustomerEntries: BankCashEntry[];
  bankCashHotelEntries: BankCashEntry[];
  bankCashCabEntries: BankCashEntry[];
  bankCashOtherExpensesEntries: BankCashEntry[];
  otherExpensesPaidAmount: number;
}

export const AccountsView: React.FC<AccountsViewProps> = ({ leads, isReadOnly = false, onViewProposal }) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [destinationFilter, setDestinationFilter] = useState('all');
  const [monthFilter, setMonthFilter] = useState('all');
  const [opsCompletedList, setOpsCompletedList] = useState<CompletedTripItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [bankOpeningBalance, setBankOpeningBalance] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('kingsland_bank_opening_balance');
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (Number.isFinite(parsed)) return parsed;
      }
    } catch { }
    return 0;
  });
  const [cashOpeningBalance, setCashOpeningBalance] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('kingsland_cash_opening_balance');
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (Number.isFinite(parsed)) return parsed;
      }
    } catch { }
    return 0;
  });
  const [editingBalanceTarget, setEditingBalanceTarget] = useState<'bank' | 'cash' | null>(null);
  const [openingBalanceInput, setOpeningBalanceInput] = useState('');
  const [bankCashTotals, setBankCashTotals] = useState<{
    totalCredit: number;
    totalDebit: number;
    count: number;
    bankCredit: number;
    bankDebit: number;
    bankCount: number;
    cashCredit: number;
    cashDebit: number;
    cashCount: number;
  }>({
    totalCredit: 0,
    totalDebit: 0,
    count: 0,
    bankCredit: 0,
    bankDebit: 0,
    bankCount: 0,
    cashCredit: 0,
    cashDebit: 0,
    cashCount: 0,
  });
  const [commissionPercent, setCommissionPercent] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(ADVANCE_COMMISSION_STORAGE_KEY);
      if (saved !== null) {
        const parsed = parseFloat(saved);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) return parsed;
      }
    } catch { }
    return 10;
  });
  const [rowCommissionOverrides] = useState<Record<string, number>>(() => {
    try {
      const saved = localStorage.getItem(ADVANCE_ROW_OVERRIDES_STORAGE_KEY);
      if (saved) return JSON.parse(saved) || {};
    } catch { }
    return {};
  });

  const computeTripAdvanceGst = (trip: CompletedTripItem) => {
    const advanceEntries = trip.bankCashCustomerEntries.filter(
      (e) => Number(e.credit || 0) > 0,
    );
    const perPaymentGsts = advanceEntries.map((e) => {
      const rate = rowCommissionOverrides[e.id] ?? commissionPercent;
      const comm = Number(((Number(e.credit || 0) * rate) / 100).toFixed(2));
      return Number(((comm * 18) / 100).toFixed(2));
    });
    const advanceTotal = advanceEntries.reduce((sum, e) => sum + Number(e.credit || 0), 0);
    const gstAmount = Number(perPaymentGsts.reduce((sum, g) => sum + g, 0).toFixed(2));
    return {
      advanceTotal,
      gstAmount,
      perPaymentGsts,
    };
  };

  // Selected Lead for Audit Details Modal / Slide-over
  const [selectedAuditTrip, setSelectedAuditTrip] = useState<CompletedTripItem | null>(null);

  const handleViewProposalForTrip = (trip: CompletedTripItem) => {
    if (!onViewProposal) return;
    const matchingLead = leads.find(l => l.tripId === trip.bookingId || l.id === trip.id);
    if (matchingLead) {
      onViewProposal(matchingLead);
    } else {
      const constructedLead: Lead = {
        id: trip.id || `lead-${trip.bookingId}`,
        tripId: trip.bookingId,
        name: trip.name,
        email: trip.email || 'customer@kingslandholidays.com',
        phone: trip.phone || '+91 6376983416',
        rawInquiry: `Confirmed ${trip.destination} package tour`,
        summary: `${trip.durationDays}-day trip to ${trip.destination}`,
        score: 100,
        intent: 'High Intent' as any,
        destination: trip.destination,
        budgetTier: 'Mid',
        assignedTo: '1',
        source: 'Website Form',
        status: 'Closed Won',
        travelDate: trip.startDate,
        durationDays: trip.durationDays,
        travelers: { adults: trip.paxAdults, children: trip.paxChildren, childAges: [] },
        createdAt: new Date().toISOString(),
        lastFollowUp: new Date().toISOString(),
        quotes: [
          {
            id: `quote-${trip.bookingId}`,
            packageTitle: `${trip.destination} Tour Package`,
            finalSellingPrice: trip.totalAmount,
            visaCost: 0,
            flightCost: Math.round(trip.totalAmount * 0.25),
            landPackageCost: Math.round(trip.totalAmount * 0.75),
            marketingFees: 0,
            discountPercentage: 5,
            nights: Math.max(1, trip.durationDays - 1),
            hotelsNotIncluded: false,
            flightsNotIncluded: false,
            cabsNotIncluded: false,
            flightDetails: "Flight / Train Tickets Included as Per Itinerary",
            cabDetails: `${trip.cabModel || 'Private AC Cab'} (${trip.driverName || 'English Speaking Driver'})`,
            hotels: trip.hotelsList && trip.hotelsList.length > 0
              ? trip.hotelsList.map(h => ({
                nights: h.nights || 2,
                hotelName: h.hotelName,
                city: h.city,
                category: '4 Star',
                roomType: h.roomType || 'Standard Room',
                comments: 'Confirmed Property Booking'
              }))
              : [
                { nights: Math.max(1, trip.durationDays - 1), hotelName: `${trip.destination} Selected Property`, city: trip.destination, category: '4/3 Star', roomType: 'Standard Room, 2 Adults', comments: '' }
              ],
            inclusions: {
              accommodation: { single: { included: false, comments: '' }, double: { included: true, comments: '' }, triple: { included: false, comments: '' } },
              mealPlan: { breakfast: { included: true, comments: '' }, lunch: { included: false, comments: '' }, dinner: { included: false, comments: '' } },
              transfer: { arrival: { included: true, comments: '' }, departure: { included: true, comments: '' } },
              sightseeing: { included: true, comments: '' },
              taxes: { included: true, comments: '' },
              tollParking: { included: true, comments: '' },
              tripSupplements: { included: true, comments: '' }
            },
            otherInclusions: "Airport / Station Transfers, Daily Breakfast, All Sightseeing as per Itinerary, Toll & Parking",
            otherExclusions: "Personal Expenses, Tips, Any unmentioned entry tickets",
            itinerary: Array.from({ length: trip.durationDays }, (_, i) => ({
              day: i + 1,
              title: i === 0 ? `Arrival in ${trip.destination} & Hotel Check-in` : i === trip.durationDays - 1 ? `Departure from ${trip.destination}` : `Day ${i + 1} Sightseeing & Exploration`,
              description: i === 0 ? `Welcome to ${trip.destination}! Transfer to hotel and check-in.` : i === trip.durationDays - 1 ? `Check-out and transfer to airport/station.` : `Full day sightseeing tour of ${trip.destination}.`
            })),
            termsAndConditions: "Standard Kingsland Holidays Cancellation & Booking Terms Apply.",
            useDefaultTC: true,
            otherInformation: "Thank you for choosing Kingsland Holidays!",
            workingAgentId: "1",
            createdAt: new Date().toISOString()
          }
        ]
      };
      onViewProposal(constructedLead);
    }
  };

  // Fetch strictly completed trips from Operations Backend + Bank & Cash Entries
  const loadCompletedTrips = async () => {
    setIsLoading(true);
    try {
      const [custRes, vouchRes, bankCashRes] = await Promise.all([
        fetch('/api/ops/customers'),
        fetch('/api/ops/vouchers'),
        fetchBankCashEntries({}).catch(() => ({ entries: [] as BankCashEntry[], summary: { count: 0, totalCredit: 0, totalDebit: 0, netBalance: 0 } })),
      ]);

      const allCustomers: any[] = custRes.ok ? await custRes.json() : [];
      const allVouchers: any[] = vouchRes.ok ? await vouchRes.json() : [];
      const allBankCashEntries: BankCashEntry[] = Array.isArray(bankCashRes?.entries) ? bankCashRes.entries : [];
      const totalCredit = allBankCashEntries.reduce((sum, e) => sum + Number(e.credit || 0), 0);
      const totalDebit = allBankCashEntries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
      const cashEntries = allBankCashEntries.filter((e) => (e.bankCash || '').trim().toLowerCase() === 'cash');
      const bankEntries = allBankCashEntries.filter((e) => (e.bankCash || '').trim().toLowerCase() !== 'cash');
      const cashCredit = cashEntries.reduce((sum, e) => sum + Number(e.credit || 0), 0);
      const cashDebit = cashEntries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
      const bankCredit = bankEntries.reduce((sum, e) => sum + Number(e.credit || 0), 0);
      const bankDebit = bankEntries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
      setBankCashTotals({
        totalCredit: Number(totalCredit.toFixed(2)),
        totalDebit: Number(totalDebit.toFixed(2)),
        count: allBankCashEntries.length,
        bankCredit: Number(bankCredit.toFixed(2)),
        bankDebit: Number(bankDebit.toFixed(2)),
        bankCount: bankEntries.length,
        cashCredit: Number(cashCredit.toFixed(2)),
        cashDebit: Number(cashDebit.toFixed(2)),
        cashCount: cashEntries.length,
      });

      // STRICT FILTER: ONLY Leads whose status is Converted ('Closed Won')
      const convertedLeads = leads.filter((l) => l.status === 'Closed Won');

      // Build standardized records from converted leads merged with Operations data + Bank & Cash entries
      const records: CompletedTripItem[] = convertedLeads.map((lead) => {
        const opsCust = allCustomers.find(
          (c) => c.id === lead.id || (lead.tripId && c.bookingId === lead.tripId),
        );
        const acceptedQuote = lead.quotes?.[0];
        const c: any = opsCust || {
          id: lead.id,
          bookingId: lead.tripId || lead.id,
          name: lead.name,
          phone: lead.phone || '',
          email: lead.email || '',
          destination: lead.destination || 'Confirmed Tour',
          startDate: lead.travelDate || 'Confirmed Date',
          endDate: '',
          durationDays: lead.durationDays || 6,
          paxAdults: lead.travelers?.adults || 2,
          paxChildren: lead.travelers?.children || 0,
          totalAmount: Number(acceptedQuote?.finalSellingPrice || 0),
          status: 'Converted',
        };

        const custVouchers: any[] = allVouchers.filter((v) => v.customerId === c.id || v.bookingId === c.bookingId);
        const bookingCodeLower = String(c.bookingId || '').trim().toLowerCase();

        const isEntryForTrip = (entry: BankCashEntry) => {
          if (entry.tripId && c.bookingId && entry.tripId.trim().toLowerCase() === bookingCodeLower) return true;
          if (entry.leadId && (entry.leadId === c.id || entry.leadId === lead.id)) return true;
          if (bookingCodeLower && (entry.note || '').toLowerCase().includes(bookingCodeLower)) return true;
          return false;
        };

        const tripBankCashEntries = allBankCashEntries.filter(isEntryForTrip);
        const bankCashCustomerEntries = tripBankCashEntries.filter((e) => Number(e.credit || 0) > 0);

        const tripHotelNames = new Set<string>(
          [
            ...custVouchers.map((v: any) => String(v.hotelName || '').trim().toLowerCase()),
            ...(Array.isArray(c.hotelPayments) ? c.hotelPayments.map((hp: any) => String(hp.hotelName || '').trim().toLowerCase()) : []),
          ].filter(Boolean),
        );

        const bankCashHotelEntries = allBankCashEntries.filter((e) => {
          if (e.entryType !== 'Hotel' || Number(e.debit || 0) <= 0) return false;
          if (isEntryForTrip(e)) return true;
          const pName = String(e.partyName || '').trim().toLowerCase();
          return !e.tripId && pName.length > 0 && tripHotelNames.has(pName);
        });

        const bankCashOtherExpensesEntries = tripBankCashEntries.filter(
          (e) => e.entryType === 'Other Expenses' && Number(e.debit || 0) > 0,
        );
        const otherExpensesPaidAmount = bankCashOtherExpensesEntries.reduce((sum, e) => sum + Number(e.debit || 0), 0);

        const bankCashCabEntries = tripBankCashEntries.filter(
          (e) => e.entryType !== 'Hotel' && e.entryType !== 'Other Expenses' && Number(e.debit || 0) > 0,
        );

        const totalPkg = Number(c.totalAmount || 0);
        let custHotelTotal = Number(c.hotelTotalCost || 0);
        let custHotelPaid = Number(c.hotelPaymentAmount || 0);

        // Build individual hotel disbursement breakdown accurately
        let hotelDisbursements: HotelDisbursement[] = [];

        if (custVouchers.length > 0) {
          // If we have actual vouchers for this booking
          const defaultPerHotelBudget = custHotelTotal > 0 ? Math.round(custHotelTotal / custVouchers.length) : 0;

          hotelDisbursements = custVouchers.map((v: any) => {
            const itemTotal = Number(v.totalCost || 0) > 0 ? Number(v.totalCost) : defaultPerHotelBudget;
            const itemPaid = Number(v.paidAmount || 0);

            let pStatus: 'Paid to Hotel' | 'Partially Paid' | 'Pending' = 'Pending';
            if (v.paymentStatus === 'Paid to Hotel' || (itemPaid >= itemTotal && itemTotal > 0)) {
              pStatus = 'Paid to Hotel';
            } else if (v.paymentStatus === 'Partially Paid' || itemPaid > 0) {
              pStatus = 'Partially Paid';
            } else if (c.hotelPaymentStatus === 'Paid to Hotel' && custHotelPaid > 0) {
              // If parent was marked fully paid
              pStatus = 'Paid to Hotel';
            } else {
              pStatus = 'Pending';
            }

            const isPaidOrPartial = pStatus === 'Paid to Hotel' || pStatus === 'Partially Paid';
            const paidTimestamp = isPaidOrPartial ? (v.paidAt || c.hotelPaymentDate || 'Settled') : '—';
            const paidMode = isPaidOrPartial ? (v.paymentMode || c.hotelPaymentMode || 'Bank Transfer (NEFT)') : '—';
            const paidRef = isPaidOrPartial ? (v.paymentRef || c.hotelPaymentRef || 'UTR-Confirmed') : '—';
            const effectivePaid = itemPaid;

            let logs: PaymentPartRecord[] = [];
            if (Array.isArray(v.paymentLogs) && v.paymentLogs.length > 0) {
              logs = v.paymentLogs;
            } else if (effectivePaid > 0) {
              logs = [
                {
                  id: `v-log-${v.id}`,
                  amount: effectivePaid,
                  paidAt: paidTimestamp,
                  paymentMode: paidMode,
                  paymentRef: paidRef,
                  remarks: 'Payment cleared.'
                }
              ];
            }

            return {
              id: v.id,
              hotelName: v.hotelName || 'Partner Hotel',
              city: v.city || c.destination,
              roomType: v.roomType || 'Deluxe Room',
              nights: v.nights || 1,
              totalCost: itemTotal,
              paidAmount: effectivePaid,
              paymentStatus: pStatus,
              paidAt: paidTimestamp,
              paymentMode: paidMode,
              paymentRef: paidRef,
              paymentRemarks: v.paymentRemarks || (isPaidOrPartial ? 'Advance settled.' : 'Payment pending.'),
              paymentLogs: logs,
            };
          });

          // Compute accurate totals from individual hotel records
          if (custHotelTotal === 0) {
            custHotelTotal = hotelDisbursements.reduce((acc, h) => acc + h.totalCost, 0);
          }
          const sumPaid = hotelDisbursements.reduce((acc, h) => acc + h.paidAmount, 0);
          if (sumPaid > 0) {
            custHotelPaid = sumPaid;
          }
        } else if (Array.isArray(c.hotelPayments) && c.hotelPayments.length > 0) {
          hotelDisbursements = c.hotelPayments.map((hp: any, idx: number) => {
            const hPaid = Number(hp.paidAmount || 0);
            const hTime = hp.paidAt || hp.paidDate || c.hotelPaymentDate || 'Settled';
            const hMode = hp.paymentMode || 'Bank Transfer';
            const hRef = hp.paymentRef || '—';
            const hStatus = hp.status === 'Paid' || hp.status === 'Paid to Hotel' ? 'Paid to Hotel' : (hPaid > 0 ? 'Partially Paid' : 'Pending');

            return {
              id: `hp-${idx}`,
              hotelName: hp.hotelName || 'Confirmed Hotel',
              city: hp.city || c.destination,
              roomType: 'Deluxe Room',
              nights: 1,
              totalCost: Number(hp.totalCost || hp.paidAmount || 10000),
              paidAmount: hPaid,
              paymentStatus: hStatus,
              paidAt: hTime,
              paymentMode: hMode,
              paymentRef: hRef,
              paymentRemarks: hp.remarks || 'Settled.',
              paymentLogs: hPaid > 0 ? [
                {
                  id: `hp-log-${idx}`,
                  amount: hPaid,
                  paidAt: hTime,
                  paymentMode: hMode,
                  paymentRef: hRef,
                  remarks: hp.remarks || 'Settled.',
                }
              ] : [],
            };
          });
          custHotelPaid = hotelDisbursements.reduce((acc, h) => acc + h.paidAmount, 0);
        } else {
          // Single default aggregate hotel record if no multi-hotel items exist
          custHotelTotal = custHotelTotal > 0 ? custHotelTotal : 0;
          const isPaid = c.hotelPaymentStatus === 'Paid to Hotel';
          const isPartial = c.hotelPaymentStatus === 'Partially Paid';
          const pStatus: 'Paid to Hotel' | 'Partially Paid' | 'Pending' = isPaid ? 'Paid to Hotel' : isPartial ? 'Partially Paid' : 'Pending';
          const paidAmt = custHotelPaid;
          const pDate = isPaid || isPartial ? (c.hotelPaymentDate || 'Settled') : '—';
          const pMode = isPaid || isPartial ? (c.hotelPaymentMode || 'Bank Transfer / NEFT') : '—';
          const pRef = isPaid || isPartial ? (c.hotelPaymentRef || 'UTR-Confirmed') : '—';

          hotelDisbursements = [
            {
              id: `hotel-single-${c.id}`,
              hotelName: `${c.destination} Luxury Hotel & Resort`,
              city: c.destination,
              roomType: 'Deluxe Room',
              nights: Math.max(1, (c.durationDays || 6) - 1),
              totalCost: custHotelTotal,
              paidAmount: paidAmt,
              paymentStatus: pStatus,
              paidAt: pDate,
              paymentMode: pMode,
              paymentRef: pRef,
              paymentRemarks: c.hotelPaymentRemarks || (isPaid ? '100% Hotel payment cleared.' : 'Hotel payment pending.'),
              paymentLogs: paidAmt > 0 ? [
                {
                  id: `hotel-log-${c.id}`,
                  amount: paidAmt,
                  paidAt: pDate,
                  paymentMode: pMode,
                  paymentRef: pRef,
                  remarks: 'Hotel payment cleared.'
                }
              ] : [],
            }
          ];
        }

        const bankCashHotelPaid = bankCashHotelEntries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
        custHotelPaid = bankCashHotelPaid;

        // Determine aggregate hotel payment status
        let aggHotelStatus: 'Paid to Hotel' | 'Partially Paid' | 'Pending' = 'Pending';
        if (custHotelPaid >= custHotelTotal && custHotelTotal > 0) {
          aggHotelStatus = 'Paid to Hotel';
        } else if (custHotelPaid > 0) {
          aggHotelStatus = 'Partially Paid';
        } else {
          aggHotelStatus = (c.hotelPaymentStatus as any) || 'Pending';
        }

        // Cab Logistics (from Bank & Cash Entry)
        const cabTotal = Number(c.cabTotalCost || 0);
        const cabPaid = bankCashCabEntries.reduce((sum, e) => sum + Number(e.debit || 0), 0);
        let aggCabStatus: 'Paid to Driver' | 'Partially Paid' | 'Pending' = 'Pending';
        if (cabPaid >= cabTotal && cabTotal > 0) {
          aggCabStatus = 'Paid to Driver';
        } else if (cabPaid > 0) {
          aggCabStatus = 'Partially Paid';
        } else {
          aggCabStatus = (c.cabPaymentStatus as any) || 'Pending';
        }

        const cabLogs: PaymentPartRecord[] = bankCashCabEntries.map((e) => ({
          id: e.id,
          amount: Number(e.debit || 0),
          paidAt: e.entryDate,
          paymentMode: e.bankCash || 'Bank / Cash',
          paymentRef: e.tripId || '',
          remarks: e.note || e.partyName || '',
        }));

        // Duration in days
        let duration = 6;
        if (c.startDate && c.endDate) {
          try {
            const start = new Date(c.startDate).getTime();
            const end = new Date(c.endDate).getTime();
            const diff = Math.round((end - start) / (1000 * 3600 * 24));
            if (diff > 0) duration = diff;
          } catch (_e) { }
        }

        // Customer receipts from Bank & Cash Entry
        const receivedAmount = bankCashCustomerEntries.reduce((sum, e) => sum + Number(e.credit || 0), 0);
        const installments = bankCashCustomerEntries.map((e) => ({
          id: e.id,
          title: e.entryType === 'Manual Entry' && e.entryTypeCustom ? e.entryTypeCustom : e.entryType,
          amount: Number(e.credit || 0),
          dueDate: e.entryDate,
          status: 'Paid',
          paidAt: e.entryDate,
          paymentMode: e.bankCash || 'Bank / Cash',
          transactionRef: e.note || e.partyName || '—',
        }));

        return {
          id: c.id,
          bookingId: c.bookingId,
          name: c.name,
          phone: c.phone || '',
          email: c.email || '',
          destination: c.destination || 'Confirmed Tour',
          startDate: c.startDate || 'Confirmed Date',
          endDate: c.endDate || '',
          durationDays: duration,
          paxAdults: c.paxAdults || 2,
          paxChildren: c.paxChildren || 0,
          assignedOpsManager: c.assignedOpsManager || 'Ops Team',

          totalAmount: totalPkg,
          receivedAmount,
          customerPaymentStatus: receivedAmount <= 0 ? 'Unpaid' : receivedAmount >= totalPkg ? '100% Cleared' : 'Partially collected',
          installments,

          hotelTotalCost: custHotelTotal,
          hotelPaidAmount: custHotelPaid,
          hotelPaymentStatus: aggHotelStatus,
          hotelPaymentDate: c.hotelPaymentDate || 'Settled',
          hotelPaymentMode: c.hotelPaymentMode || 'Bank Transfer / NEFT',
          hotelPaymentRef: c.hotelPaymentRef || 'UTR-987654',
          hotelPaymentRemarks: c.hotelPaymentRemarks || '',
          hotelsList: hotelDisbursements,

          cabTotalCost: cabTotal,
          cabPaidAmount: cabPaid,
          cabPaymentStatus: aggCabStatus,
          cabPaymentDate: c.cabPaymentDate || 'Settled',
          cabPaymentMode: c.cabPaymentMode || 'UPI',
          cabPaymentRef: c.cabPaymentRef || 'UPI-DRIVER-982',
          cabPaymentRemarks: c.cabPaymentRemarks || '',
          cabPaymentLogs: cabLogs,
          driverName: c.driverName || '',
          driverPhone: c.driverPhone || '+91 98290 12345',
          cabModel: c.cabModel || '',
          cabNumber: c.cabNumber || 'RJ 14 CZ 9876',

          opsRemarks: c.opsRemarks || c.notes || '',
          status: opsCust?.status || 'Converted',

          bankCashCustomerEntries,
          bankCashHotelEntries,
          bankCashCabEntries,
          bankCashOtherExpensesEntries,
          otherExpensesPaidAmount,
        };
      });

      // Accounts uses real completed operations bookings, never fabricated lead estimates.
      setOpsCompletedList(records);
    } catch (e) {
      console.error('Error fetching completed accounts:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCompletedTrips();
  }, [leads]);

  // Helper to extract Month Year label from date string (e.g. "2026-08-15" or "15 Aug 2026" -> "August 2026")
  const getMonthYear = (dateStr?: string) => {
    if (!dateStr || dateStr === 'Confirmed Date' || dateStr === 'Settled' || dateStr === '—' || !dateStr.trim()) {
      return null;
    }
    try {
      const d = new Date(dateStr);
      if (!isNaN(d.getTime())) {
        const monthName = d.toLocaleString('en-US', { month: 'long' });
        const year = d.getFullYear();
        return `${monthName} ${year}`;
      }
    } catch (_e) { }

    // Regex check for month names like Aug 2026 or August 2026
    const mMatch = dateStr.match(/(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+(\d{4})/i);
    if (mMatch) {
      return `${mMatch[1]} ${mMatch[2]}`;
    }
    return null;
  };

  // Unique destinations filter list
  const uniqueDestinations = useMemo(() => {
    const set = new Set<string>();
    opsCompletedList.forEach((l) => {
      if (l.destination) set.add(l.destination);
    });
    return Array.from(set);
  }, [opsCompletedList]);

  // Available months filter list (dynamically generated & formatted)
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    opsCompletedList.forEach((item) => {
      const startM = getMonthYear(item.startDate);
      if (startM) set.add(startM);
      if (item.endDate) {
        const endM = getMonthYear(item.endDate);
        if (endM) set.add(endM);
      }
    });

    // Default current/recent months if set is empty
    if (set.size === 0) {
      set.add('August 2026');
      set.add('September 2026');
      set.add('October 2026');
    }

    return Array.from(set);
  }, [opsCompletedList]);

  // Filtered dataset for UI
  const filteredTrips = useMemo(() => {
    return opsCompletedList.filter((item) => {
      const matchesSearch =
        item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.bookingId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.destination.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.phone.includes(searchTerm);

      const matchesDest = destinationFilter === 'all' || item.destination === destinationFilter;

      const matchesMonth = monthFilter === 'all' || (() => {
        const startM = getMonthYear(item.startDate);
        const endM = item.endDate ? getMonthYear(item.endDate) : null;
        return startM === monthFilter || endM === monthFilter;
      })();

      return matchesSearch && matchesDest && matchesMonth;
    });
  }, [opsCompletedList, searchTerm, destinationFilter, monthFilter]);

  // Financial KPI Metrics Aggregation (Strictly Completed Trips)
  const metrics = useMemo(() => {
    let totalCustomerPaid = 0;
    let totalHotelPaid = 0;
    let totalCabPaid = 0;

    filteredTrips.forEach((t) => {
      totalCustomerPaid += t.receivedAmount;
      totalHotelPaid += t.hotelPaidAmount;
      totalCabPaid += t.cabPaidAmount;
    });

    const totalOutflow = totalHotelPaid + totalCabPaid;
    const netProfit = totalCustomerPaid - totalOutflow;
    const profitMargin = totalCustomerPaid > 0 ? Math.round((netProfit / totalCustomerPaid) * 100) : 0;

    return {
      totalCompletedTrips: filteredTrips.length,
      totalCustomerPaid,
      totalHotelPaid,
      totalCabPaid,
      totalOutflow,
      netProfit,
      profitMargin,
    };
  }, [filteredTrips]);

  const handleExport = (format: ExportFormat) => {
    const headers = [
      'Booking ID',
      'Customer Name',
      'Phone',
      'Email',
      'Destination',
      'Travel Date',
      'Duration (Days)',
      'Total Package Price (INR)',
      'Customer Payment Status',
      'Hotels Paid Amount (INR)',
      'Hotels Total Budget (INR)',
      'Hotel Payment Status',
      'Driver Paid Amount (INR)',
      'Driver Payment Status',
      'Total Realized Outflow (INR)',
      'Collected less supplier payments (INR)',
      'Gross Margin (%)',
    ];

    const rows = filteredTrips.map((t) => {
      const totalOutflow = t.hotelPaidAmount + t.cabPaidAmount;
      const netProfit = t.receivedAmount - totalOutflow;
      const margin = t.receivedAmount > 0 ? Math.round((netProfit / t.receivedAmount) * 100) : 0;

      return [
        t.bookingId,
        t.name,
        t.phone,
        t.email,
        t.destination,
        t.startDate,
        t.durationDays,
        t.receivedAmount,
        t.customerPaymentStatus,
        t.hotelPaidAmount,
        t.hotelTotalCost,
        t.hotelPaymentStatus,
        t.cabPaidAmount,
        t.cabPaymentStatus,
        totalOutflow,
        netProfit,
        `${margin}%`,
      ];
    });

    exportAccountsData(
      {
        filenameBase: 'Kingsland_Accounts_Ledger',
        title: 'Kingsland Holidays — Accounts & Settlement Ledger',
        subtitle: `Completed trips: ${filteredTrips.length} | Exported on ${new Date().toLocaleString('en-IN')}`,
        headers,
        rows,
      },
      format,
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">

      {isReadOnly && (
        <div className="bg-warning-soft border border-warning-line text-warning-ink p-4 rounded-xl flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-2">
            <span className="text-xl">👁️</span>
            <div>
              <h4 className="text-sm font-semibold uppercase tracking-wider">Read-Only Mode Enabled</h4>
              <p className="text-sm text-warning-ink font-medium">You are logged in as an Accounts View-Only User. Editing & settlement modification tools are restricted.</p>
            </div>
          </div>
          <span className="text-xs font-semibold uppercase bg-warning-soft text-warning-ink px-2.5 py-1 rounded-full border border-warning-line">View Only</span>
        </div>
      )}

      {/* Top Action Bar: Reload & Export */}
      <div className="flex items-center justify-end gap-2.5">
        <button
          onClick={loadCompletedTrips}
          className="p-2 rounded-xl bg-surface hover:bg-hover border border-line text-secondary hover:text-content transition-all cursor-pointer"
          title="Refresh Ledger"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
        </button>

        <AccountsExportMenu
          disabled={filteredTrips.length === 0}
          label="Export Ledger"
          onExport={handleExport}
        />
      </div>

      {/* Account Balance Bar: Bank, Cash & Current Account Balance */}
      {(() => {
        const bankBalance = Number((bankOpeningBalance + bankCashTotals.bankCredit - bankCashTotals.bankDebit).toFixed(2));
        const cashBalance = Number((cashOpeningBalance + bankCashTotals.cashCredit - bankCashTotals.cashDebit).toFixed(2));
        const currentBalance = Number((bankBalance + cashBalance).toFixed(2));

        const saveOpeningBalance = (target: 'bank' | 'cash') => {
          const parsed = parseFloat(openingBalanceInput);
          const next = Number.isFinite(parsed) ? Number(parsed.toFixed(2)) : 0;
          if (target === 'bank') {
            setBankOpeningBalance(next);
            try { localStorage.setItem('kingsland_bank_opening_balance', String(next)); } catch { }
          } else {
            setCashOpeningBalance(next);
            try { localStorage.setItem('kingsland_cash_opening_balance', String(next)); } catch { }
          }
          setEditingBalanceTarget(null);
        };

        return (
          <div className="p-5 rounded-xl bg-surface border border-line shadow-2xs grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
            <div className="p-3.5 rounded-xl bg-success-soft/70 border border-success-line space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-success-ink">Bank</span>
                    {!isReadOnly && editingBalanceTarget !== 'bank' && (
                      <button
                        type="button"
                        onClick={() => {
                          setOpeningBalanceInput(String(bankOpeningBalance));
                          setEditingBalanceTarget('bank');
                        }}
                        className="text-xs font-semibold text-brand-ink hover:underline cursor-pointer"
                      >
                        {bankOpeningBalance === 0 ? 'Set Opening' : 'Edit Opening'}
                      </button>
                    )}
                  </div>
                  <div className="text-xs text-secondary">
                    In: +₹{bankCashTotals.bankCredit.toLocaleString('en-IN')} · Out: -₹{bankCashTotals.bankDebit.toLocaleString('en-IN')} ({bankCashTotals.bankCount})
                  </div>
                  {editingBalanceTarget === 'bank' ? (
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        step="0.01"
                        value={openingBalanceInput}
                        onChange={(e) => setOpeningBalanceInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') saveOpeningBalance('bank');
                          if (e.key === 'Escape') setEditingBalanceTarget(null);
                        }}
                        autoFocus
                        className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-brand-line text-sm font-mono font-semibold text-content outline-none"
                        placeholder="Bank opening balance"
                        aria-label="Bank opening balance"
                      />
                      <button
                        type="button"
                        onClick={() => saveOpeningBalance('bank')}
                        className="px-2.5 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBalanceTarget(null)}
                        className="p-1.5 rounded-lg bg-subtle text-secondary hover:text-content cursor-pointer"
                        aria-label="Cancel bank opening balance"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className={`text-2xl font-bold font-mono ${bankBalance < 0 ? 'text-danger-ink' : 'text-success-ink'}`}>
                        ₹{bankBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div className="text-xs text-secondary">
                        Open: ₹{bankOpeningBalance.toLocaleString('en-IN')} · In: +₹{bankCashTotals.bankCredit.toLocaleString('en-IN')} · Out: -₹{bankCashTotals.bankDebit.toLocaleString('en-IN')}
                      </div>
                    </>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-warning-soft/70 border border-warning-line space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-warning-ink">Cash</span>
                        {!isReadOnly && editingBalanceTarget !== 'cash' && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpeningBalanceInput(String(cashOpeningBalance));
                              setEditingBalanceTarget('cash');
                            }}
                            className="text-xs font-semibold text-brand-ink hover:underline cursor-pointer"
                          >
                            {cashOpeningBalance === 0 ? 'Set Opening' : 'Edit Opening'}
                          </button>
                        )}
                      </div>
                      <div className="text-xs text-secondary">
                        In: +₹{bankCashTotals.cashCredit.toLocaleString('en-IN')} · Out: -₹{bankCashTotals.cashDebit.toLocaleString('en-IN')} ({bankCashTotals.cashCount})
                      </div>
                      {editingBalanceTarget === 'cash' ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={openingBalanceInput}
                            onChange={(e) => setOpeningBalanceInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') saveOpeningBalance('cash');
                              if (e.key === 'Escape') setEditingBalanceTarget(null);
                            }}
                            autoFocus
                            className="w-full px-2.5 py-1.5 rounded-lg bg-canvas border border-brand-line text-sm font-mono font-semibold text-content outline-none"
                            placeholder="Cash opening balance"
                            aria-label="Cash opening balance"
                          />
                          <button
                            type="button"
                            onClick={() => saveOpeningBalance('cash')}
                            className="px-2.5 py-1.5 rounded-lg bg-brand text-white text-xs font-semibold cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingBalanceTarget(null)}
                            className="p-1.5 rounded-lg bg-subtle text-secondary hover:text-content cursor-pointer"
                            aria-label="Cancel cash opening balance"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className={`text-2xl font-bold font-mono ${cashBalance < 0 ? 'text-danger-ink' : 'text-warning-ink'}`}>
                            ₹{cashBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </div>
                          <div className="text-xs text-secondary">
                            Open: ₹{cashOpeningBalance.toLocaleString('en-IN')} · In: +₹{bankCashTotals.cashCredit.toLocaleString('en-IN')} · Out: -₹{bankCashTotals.cashDebit.toLocaleString('en-IN')}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl bg-brand-soft/70 border border-brand-line space-y-1.5">
                      <span className="text-xs font-bold uppercase tracking-wider text-brand-ink block">Current Account Balance</span>
                      <div className={`text-2xl font-bold font-mono ${currentBalance < 0 ? 'text-danger-ink' : 'text-brand-ink'}`}>
                        ₹{currentBalance.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </div>
                      <div className="text-xs text-secondary">
                        Bank + Cash ({bankCashTotals.count} entries)
                      </div>
                    </div>
                  </div>
                );
      })()}

                    {/* 4 Financial KPI Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

                      {/* Card 1: Total Customer Collections */}
                      <div className="p-5 rounded-xl bg-surface border border-line shadow-2xs space-y-2">
                        <div className="flex items-center justify-between text-secondary">
                          <span className="text-xs font-bold uppercase tracking-wider">Completed Inflows</span>
                          <div className="p-2 rounded-xl bg-success-soft text-success-ink">
                            <DollarSign className="w-5 h-5" />
                          </div>
                        </div>
                        <div className="text-2xl font-semibold text-content font-mono">
                          ₹{metrics.totalCustomerPaid.toLocaleString('en-IN')}
                        </div>
                        <div className="text-xs text-success-ink font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{metrics.totalCompletedTrips} Completed Trips</span>
                        </div>
                      </div>

                      {/* Card 2: Hotel Vendor Payouts */}
                      <div className="p-5 rounded-xl bg-surface border border-line shadow-2xs space-y-2">
                        <div className="flex items-center justify-between text-secondary">
                          <span className="text-xs font-bold uppercase tracking-wider">Hotel Paid Amount</span>
                          <div className="p-2 rounded-xl bg-warning-soft text-warning-ink">
                            <Building2 className="w-5 h-5" />
                          </div>
                        </div>
                        <div className="text-2xl font-semibold text-content font-mono">
                          ₹{metrics.totalHotelPaid.toLocaleString('en-IN')}
                        </div>
                        <div className="text-xs text-warning-ink font-semibold">
                          Actual disbursed hotel payments
                        </div>
                      </div>

                      {/* Card 3: Cab & Driver Outflow */}
                      <div className="p-5 rounded-xl bg-surface border border-line shadow-2xs space-y-2">
                        <div className="flex items-center justify-between text-secondary">
                          <span className="text-xs font-bold uppercase tracking-wider">Cab & Driver Outflow</span>
                          <div className="p-2 rounded-xl bg-success-soft text-success-ink">
                            <Car className="w-5 h-5" />
                          </div>
                        </div>
                        <div className="text-2xl font-semibold text-content font-mono">
                          ₹{metrics.totalCabPaid.toLocaleString('en-IN')}
                        </div>
                        <div className="text-xs text-success-ink font-semibold">
                          Driver payments & fuel settlements
                        </div>
                      </div>

                      {/* Card 4: Collected less supplier payments */}
                      <div className="p-5 rounded-xl bg-surface border border-line text-content shadow-sm space-y-2">
                        <div className="flex items-center justify-between text-brand-ink">
                          <span className="text-xs font-bold uppercase tracking-wider">Collected less supplier payments</span>
                          <div className="p-2 rounded-xl bg-warning-soft text-warning-ink border border-warning-line">
                            <TrendingUp className="w-5 h-5" />
                          </div>
                        </div>
                        <div className="text-2xl font-semibold text-content font-mono">
                          ₹{metrics.netProfit.toLocaleString('en-IN')}
                        </div>
                        <div className="text-xs text-warning-ink font-bold flex items-center justify-between">
                          <span>Realized Margin:</span>
                          <span className="px-2 py-0.5 rounded-md bg-warning-soft border border-warning-line">
                            {metrics.profitMargin}% Gross Margin
                          </span>
                        </div>
                      </div>

                    </div>

                    {/* Search & Filter Toolbar */}
                    <div className="p-4 rounded-xl bg-surface border border-line flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
                      <div className="flex items-center gap-3 w-full sm:w-auto">
                        <div className="relative flex-1 sm:w-80">
                          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            placeholder="Search by Guest, Booking ID, Destination, Phone..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 rounded-xl text-sm bg-canvas border border-line focus:outline-none focus:ring-2 focus:ring-brand-line font-medium text-content"
                          />
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 bg-canvas border border-line rounded-xl px-2.5 py-1.5">
                            <Calendar className="w-3.5 h-3.5 text-brand-ink" />
                            <select
                              value={monthFilter}
                              onChange={(e) => setMonthFilter(e.target.value)}
                              className="bg-canvas text-content text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-line rounded-md px-2 py-2 cursor-pointer [color-scheme:light] dark:[color-scheme:dark] [&>option]:bg-surface [&>option]:text-content"
                            >
                              <option value="all">All Months ({availableMonths.length})</option>
                              {availableMonths.map((m) => (
                                <option key={m} value={m}>
                                  {m}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5 bg-canvas border border-line rounded-xl px-2.5 py-1.5">
                            <Filter className="w-3.5 h-3.5 text-secondary" />
                            <select
                              value={destinationFilter}
                              onChange={(e) => setDestinationFilter(e.target.value)}
                              className="bg-canvas text-content text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-line rounded-md px-2 py-2 cursor-pointer [color-scheme:light] dark:[color-scheme:dark] [&>option]:bg-surface [&>option]:text-content"
                            >
                              <option value="all">All Destinations ({uniqueDestinations.length})</option>
                              {uniqueDestinations.map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="flex items-center gap-1.5 bg-canvas border border-line rounded-xl px-2.5 py-1.5">
                            <Percent className="w-3.5 h-3.5 text-brand-ink" />
                            <span className="text-xs font-semibold text-secondary">Comm:</span>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              value={commissionPercent}
                              onChange={(e) => {
                                const val = Math.max(0, Math.min(100, parseFloat(e.target.value) || 0));
                                setCommissionPercent(val);
                                try { localStorage.setItem(ADVANCE_COMMISSION_STORAGE_KEY, String(val)); } catch { }
                              }}
                              className="w-12 bg-transparent text-content text-sm font-mono font-semibold focus:outline-none"
                              aria-label="Advance GST Commission percentage"
                            />
                            <span className="text-xs text-muted">% (18% GST)</span>
                          </div>
                        </div>
                      </div>

                      <div className="text-sm text-secondary font-medium self-end sm:self-center">
                        Showing <strong>{filteredTrips.length}</strong> converted accounts · Click row to view audit details
                      </div>
                    </div>

                    {/* Main Executive Single-Row Financial Ledger Table */}
                    <div className="border border-line rounded-xl bg-surface shadow-sm overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">

                          {/* Table Header */}
                          <thead>
                            <tr className="bg-subtle text-secondary font-semibold border-b border-line uppercase tracking-wider text-xs">
                              <th className="py-4 px-4 whitespace-nowrap">Booking Code & Guest</th>
                              <th className="py-4 px-4 whitespace-nowrap">Travel Dates</th>
                              <th className="py-4 px-4 whitespace-nowrap">Customer Inflow</th>
                              <th className="py-4 px-4 whitespace-nowrap">GST Payment</th>
                              <th className="py-4 px-4 whitespace-nowrap">Hotel Disbursements</th>
                              <th className="py-4 px-4 whitespace-nowrap">Cab & Driver Outflow</th>
                              <th className="py-4 px-4 whitespace-nowrap">Net Margin</th>
                              <th className="py-4 px-4 whitespace-nowrap text-center">Action</th>
                            </tr>
                          </thead>

                          {/* Table Body */}
                          <tbody className="divide-y divide-line">
                            {filteredTrips.length === 0 ? (
                              <tr>
                                <td colSpan={8} className="py-14 text-center text-secondary space-y-2">
                                  <Briefcase className="w-9 h-9 mx-auto text-muted" />
                                  <p className="font-bold text-base text-content">No Converted Leads in Summary</p>
                                  <p className="text-sm text-muted max-w-md mx-auto">
                                    Only leads marked as <strong>Converted</strong> appear in this financial summary ledger.
                                  </p>
                                </td>
                              </tr>
                            ) : (
                              filteredTrips.map((trip, index) => {
                                const totalOutflow = trip.hotelPaidAmount + trip.cabPaidAmount;
                                const netProfit = trip.receivedAmount - totalOutflow;
                                const marginPct = trip.receivedAmount > 0 ? Math.round((netProfit / trip.receivedAmount) * 100) : 0;

                                // Hotel summary stats
                                const paidHotelsCount = trip.hotelsList.filter(h => h.paymentStatus === 'Paid to Hotel').length;
                                const totalHotelsCount = trip.hotelsList.length;

                                return (
                                  <tr
                                    key={trip.id}
                                    onClick={() => setSelectedAuditTrip(trip)}
                                    className={`hover:bg-brand-soft/50 transition-colors cursor-pointer group ${index % 2 === 0 ? 'bg-surface' : 'bg-canvas/40'
                                      }`}
                                  >
                                    {/* 1. Booking Code & Guest */}
                                    <td className="py-3.5 px-4 align-middle">
                                      <div className="flex items-center gap-2">
                                        <span className="px-2 py-0.5 rounded-md bg-warning-soft text-warning-ink font-mono font-semibold text-xs border border-warning-line shrink-0">
                                          {trip.bookingId}
                                        </span>
                                        <div>
                                          <div className="font-semibold text-content text-sm group-hover:text-brand-ink transition-colors">
                                            {trip.name}
                                          </div>
                                          <div className="text-xs text-secondary font-medium flex items-center gap-1.5 mt-0.5">
                                            <span>📍 {trip.destination}</span>
                                            <span className="text-muted">•</span>
                                            <span className="font-mono text-secondary">{trip.phone}</span>
                                          </div>
                                        </div>
                                      </div>
                                    </td>

                                    {/* 2. Travel Dates */}
                                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                      <div className="font-semibold text-content text-sm flex items-center gap-1">
                                        <Calendar className="w-3.5 h-3.5 text-brand-ink" />
                                        <span>{trip.startDate}</span>
                                      </div>
                                      <div className="text-xs text-secondary font-medium mt-0.5">
                                        {trip.durationDays} Days ({trip.paxAdults} Adults)
                                      </div>
                                    </td>

                                    {/* 3. Customer Inflow */}
                                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                      <div className="font-mono font-semibold text-content text-sm">
                                        ₹{trip.receivedAmount.toLocaleString('en-IN')}
                                      </div>
                                      <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-success-soft text-success-ink border border-success-line inline-block mt-0.5">
                                        {trip.customerPaymentStatus}
                                      </span>
                                    </td>

                                    {/* 3b. GST Payment (Sum of each payment's 18% GST on Commission) */}
                                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                      {(() => {
                                        const { gstAmount, perPaymentGsts } = computeTripAdvanceGst(trip);
                                        return (
                                          <>
                                            <div className="font-mono font-semibold text-brand-ink text-sm">
                                              ₹{gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                            </div>
                                            <div className="text-xs text-muted font-medium mt-0.5">
                                              {perPaymentGsts.length > 1
                                                ? `${perPaymentGsts.map((g) => `₹${g.toLocaleString('en-IN')}`).join(' + ')}`
                                                : perPaymentGsts.length === 1
                                                  ? `1 payment GST`
                                                  : 'No advance payment'}
                                            </div>
                                          </>
                                        );
                                      })()}
                                    </td>

                                    {/* 4. Hotel Disbursements */}
                                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                      <div className="flex items-baseline gap-1.5">
                                        <span className="font-mono font-semibold text-warning-ink text-sm">
                                          ₹{trip.hotelPaidAmount.toLocaleString('en-IN')}
                                        </span>
                                        {trip.hotelTotalCost > trip.hotelPaidAmount && (
                                          <span className="text-xs text-muted font-mono line-through">
                                            ₹{trip.hotelTotalCost.toLocaleString('en-IN')}
                                          </span>
                                        )}
                                      </div>
                                      <div className="mt-0.5 flex items-center gap-1">
                                        <span className={`px-1.5 py-0.5 rounded text-xs font-bold ${trip.hotelPaymentStatus === 'Paid to Hotel'
                                          ? 'bg-success-soft text-success-ink border border-success-line'
                                          : trip.hotelPaymentStatus === 'Partially Paid'
                                            ? 'bg-warning-soft text-warning-ink border border-warning-line'
                                            : 'bg-danger-soft text-danger-ink border border-danger-line'
                                          }`}>
                                          {trip.hotelPaymentStatus}
                                        </span>
                                        {totalHotelsCount > 1 && (
                                          <span className="text-xs text-secondary font-medium">
                                            ({paidHotelsCount}/{totalHotelsCount} Hotels Paid)
                                          </span>
                                        )}
                                      </div>
                                    </td>

                                    {/* 5. Cab & Driver Outflow */}
                                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                      <div className="font-mono font-semibold text-success-ink text-sm">
                                        ₹{trip.cabPaidAmount.toLocaleString('en-IN')}
                                      </div>
                                      <div className="text-xs text-secondary font-medium mt-0.5 flex items-center gap-1">
                                        <span className={`px-1.5 py-0.5 rounded font-bold ${trip.cabPaymentStatus === 'Paid to Driver'
                                          ? 'bg-success-soft text-success-ink'
                                          : 'bg-warning-soft text-warning-ink'
                                          }`}>
                                          {trip.cabPaymentStatus}
                                        </span>
                                        <span className="truncate max-w-[100px] text-secondary">
                                          • {trip.driverName}
                                        </span>
                                      </div>
                                    </td>

                                    {/* 6. Net Margin & Profit */}
                                    <td className="py-3.5 px-4 align-middle whitespace-nowrap">
                                      <div className="font-mono font-semibold text-success-ink text-sm">
                                        +₹{netProfit.toLocaleString('en-IN')}
                                      </div>
                                      <span className="px-1.5 py-0.5 rounded text-xs font-semibold bg-success-soft text-success-ink inline-block mt-0.5">
                                        {marginPct}% Margin
                                      </span>
                                    </td>

                                    {/* 7. Action Buttons */}
                                    <td className="py-3.5 px-4 align-middle text-center whitespace-nowrap">
                                      <div className="flex items-center gap-1.5 justify-center">
                                        {onViewProposal && (
                                          <button
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleViewProposalForTrip(trip);
                                            }}
                                            className="px-2.5 py-1.5 rounded-xl bg-brand-soft hover:bg-brand hover:text-white text-brand-ink font-semibold text-sm flex items-center gap-1 border border-brand-line transition-all cursor-pointer shadow-2xs"
                                            title="View & Download Quotation Itinerary PDF"
                                          >
                                            <FileText className="w-3.5 h-3.5" />
                                            <span>Itinerary PDF</span>
                                          </button>
                                        )}
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            setSelectedAuditTrip(trip);
                                          }}
                                          className="px-2.5 py-1.5 rounded-xl bg-subtle group-hover:bg-inverse group-hover:text-white text-content font-bold text-sm flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
                                        >
                                          <Eye className="w-3.5 h-3.5" />
                                          <span>Details</span>
                                          <ChevronRight className="w-3 h-3" />
                                        </button>
                                      </div>
                                    </td>

                                  </tr>
                                );
                              })
                            )}
                          </tbody>

                        </table>
                      </div>
                    </div>

                    {/* DETAILED AUDIT SLIDE-OVER MODAL */}
                    {selectedAuditTrip && (
                      <div className="fixed inset-0 z-50 bg-inverse/60 backdrop-blur-xs flex items-start justify-center p-4 sm:p-6 lg:p-10 overflow-y-auto animate-in fade-in duration-200">
                        <div className="bg-surface rounded-xl max-w-4xl w-full p-6 sm:p-8 space-y-6 shadow-sm border border-line my-auto">

                          {/* Modal Header */}
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-4">
                            <div className="flex items-center gap-3">
                              <div className="p-3 rounded-xl bg-brand text-white shadow-sm">
                                <Receipt className="w-6 h-6" />
                              </div>
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="px-2.5 py-0.5 rounded-md bg-warning-soft text-warning-ink font-mono font-semibold text-sm border border-warning-line">
                                    {selectedAuditTrip.bookingId}
                                  </span>
                                  <span className="px-2.5 py-0.5 rounded-md bg-success-soft text-success-ink font-bold text-sm flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-success-ink" /> {selectedAuditTrip.status || 'Converted'}
                                  </span>
                                </div>
                                <h3 className="text-xl sm:text-2xl font-semibold text-content mt-1">
                                  {selectedAuditTrip.name}
                                </h3>
                                <p className="text-sm text-secondary font-medium">
                                  📍 {selectedAuditTrip.destination} · 🗓️ {selectedAuditTrip.startDate} {selectedAuditTrip.endDate ? `to ${selectedAuditTrip.endDate}` : ''} ({selectedAuditTrip.durationDays} Days) · 👥 {selectedAuditTrip.paxAdults} Adults {selectedAuditTrip.paxChildren > 0 ? `& ${selectedAuditTrip.paxChildren} Children` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-center">
                              {onViewProposal && (
                                <button
                                  onClick={() => {
                                    handleViewProposalForTrip(selectedAuditTrip);
                                  }}
                                  className="px-3.5 py-2 rounded-xl bg-brand hover:bg-brand text-white font-semibold text-sm flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                                >
                                  <FileText className="w-4 h-4" />
                                  <span>View Itinerary PDF</span>
                                </button>
                              )}
                              <button
                                onClick={() => window.print()}
                                className="px-3.5 py-2 rounded-xl bg-subtle hover:bg-hover text-content font-bold text-sm flex items-center gap-1.5 transition-all cursor-pointer"
                              >
                                <Printer className="w-4 h-4" />
                                <span>Print Audit</span>
                              </button>
                              <button
                                onClick={() => setSelectedAuditTrip(null)}
                                className="p-2 rounded-xl text-muted hover:text-content hover:bg-subtle transition-all cursor-pointer"
                              >
                                <X className="w-5 h-5" />
                              </button>
                            </div>
                          </div>

                          {/* P&L Executive Summary Cards */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                            <div className="p-4 rounded-xl bg-success-soft/80 border border-success-line space-y-1">
                              <span className="text-xs uppercase font-bold text-success-ink block">
                                Gross Revenue (Customer Inflow)
                              </span>
                              <div className="text-2xl font-semibold text-success-ink font-mono">
                                ₹{selectedAuditTrip.receivedAmount.toLocaleString('en-IN')}
                              </div>
                              <div className="text-xs text-success-ink font-bold flex items-center gap-1">
                                <CheckCircle2 className="w-3.5 h-3.5" /> {selectedAuditTrip.customerPaymentStatus}
                              </div>
                            </div>

                            <div className="p-4 rounded-xl bg-brand-soft/80 border border-brand-line space-y-1">
                              <span className="text-xs uppercase font-bold text-brand-ink block">
                                GST Payment (Advance)
                              </span>
                              {(() => {
                                const { gstAmount, perPaymentGsts } = computeTripAdvanceGst(selectedAuditTrip);
                                return (
                                  <>
                                    <div className="text-2xl font-semibold text-brand-ink font-mono">
                                      ₹{gstAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </div>
                                    <div className="text-xs text-secondary font-medium">
                                      {perPaymentGsts.length > 1
                                        ? `${perPaymentGsts.map((g) => `₹${g.toLocaleString('en-IN')}`).join(' + ')} (${perPaymentGsts.length} payments)`
                                        : perPaymentGsts.length === 1
                                          ? `18% GST on ${commissionPercent}% comm.`
                                          : 'No advance payment entries'}
                                    </div>
                                  </>
                                );
                              })()}
                            </div>

                            <div className="p-4 rounded-xl bg-warning-soft/80 border border-warning-line space-y-1">
                              <span className="text-xs uppercase font-bold text-warning-ink block">
                                Total Disbursed Outflow
                              </span>
                              <div className="text-2xl font-semibold text-warning-ink font-mono">
                                ₹{(selectedAuditTrip.hotelPaidAmount + selectedAuditTrip.cabPaidAmount + selectedAuditTrip.otherExpensesPaidAmount).toLocaleString('en-IN')}
                              </div>
                              <div className="text-xs text-secondary font-medium">
                                Hotels: ₹{selectedAuditTrip.hotelPaidAmount.toLocaleString('en-IN')} · Cab: ₹{selectedAuditTrip.cabPaidAmount.toLocaleString('en-IN')}
                                {selectedAuditTrip.otherExpensesPaidAmount > 0 ? ` · Other: ₹${selectedAuditTrip.otherExpensesPaidAmount.toLocaleString('en-IN')}` : ''}
                              </div>
                            </div>

                            <div className="p-4 rounded-xl bg-brand text-white shadow-sm space-y-1">
                              <span className="text-xs uppercase font-bold text-brand-ink block">
                                Realized Gross Margin
                              </span>
                              <div className="text-2xl font-semibold text-white font-mono">
                                ₹{(selectedAuditTrip.receivedAmount - (selectedAuditTrip.hotelPaidAmount + selectedAuditTrip.cabPaidAmount + selectedAuditTrip.otherExpensesPaidAmount)).toLocaleString('en-IN')}
                              </div>
                              <div className="text-xs text-warning-ink font-bold">
                                {selectedAuditTrip.receivedAmount > 0
                                  ? Math.round(((selectedAuditTrip.receivedAmount - (selectedAuditTrip.hotelPaidAmount + selectedAuditTrip.cabPaidAmount + selectedAuditTrip.otherExpensesPaidAmount)) / selectedAuditTrip.receivedAmount) * 100)
                                  : 0}% Gross Margin
                              </div>
                            </div>
                          </div>

                          {/* Section 1: Customer Inflow Installments */}
                          <div className="border border-line rounded-xl p-5 space-y-3 bg-surface">
                            <div className="flex items-center justify-between border-b border-line pb-2">
                              <h4 className="font-semibold text-sm text-content flex items-center gap-2">
                                <DollarSign className="w-4 h-4 text-success-ink" />
                                <span>Customer Payments & Installments Inflow</span>
                              </h4>
                              <span className="text-xs font-mono font-bold text-success-ink bg-success-soft px-2 py-0.5 rounded">
                                Total: ₹{selectedAuditTrip.receivedAmount.toLocaleString('en-IN')}
                              </span>
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-subtle text-content font-bold uppercase text-xs">
                                    <th className="py-2 px-3">Installment Title</th>
                                    <th className="py-2 px-3">Amount (₹)</th>
                                    <th className="py-2 px-3">Payment Date</th>
                                    <th className="py-2 px-3">Mode</th>
                                    <th className="py-2 px-3">Transaction UTR #</th>
                                    <th className="py-2 px-3 text-center">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                  {selectedAuditTrip.bankCashCustomerEntries.length === 0 ? (
                                    <tr>
                                      <td colSpan={6} className="py-6 px-3 text-center text-secondary">
                                        No customer payment entries found in Bank &amp; Cash Entry for {selectedAuditTrip.bookingId}.
                                      </td>
                                    </tr>
                                  ) : (
                                    selectedAuditTrip.bankCashCustomerEntries.map((entry) => (
                                      <tr key={entry.id} className="hover:bg-canvas">
                                        <td className="py-2.5 px-3 font-bold text-content">
                                          {entry.entryType === 'Manual Entry' && entry.entryTypeCustom ? entry.entryTypeCustom : entry.entryType}
                                        </td>
                                        <td className="py-2.5 px-3 font-mono font-bold text-success-ink">
                                          ₹{Number(entry.credit || 0).toLocaleString('en-IN')}
                                        </td>
                                        <td className="py-2.5 px-3 font-mono text-secondary">{entry.entryDate}</td>
                                        <td className="py-2.5 px-3 text-content font-semibold">{entry.bankCash || '—'}</td>
                                        <td className="py-2.5 px-3 font-mono text-secondary">{entry.note || entry.partyName || '—'}</td>
                                        <td className="py-2.5 px-3 text-center">
                                          <span className="px-2 py-0.5 rounded text-xs font-semibold bg-success-soft text-success-ink">
                                            Received
                                          </span>
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Section 2: Hotel Payments from Bank & Cash Entry */}
                          <div className="border border-line rounded-xl p-5 space-y-3 bg-surface">
                            <div className="flex items-center justify-between border-b border-line pb-2">
                              <div>
                                <h4 className="font-semibold text-sm text-content flex items-center gap-2">
                                  <Building2 className="w-4 h-4 text-warning-ink" />
                                  <span>Hotel Payments (Bank &amp; Cash Entry)</span>
                                </h4>
                                <p className="text-xs text-secondary font-medium">
                                  Hotel payment entries fetched from Bank &amp; Cash Entry for this trip.
                                </p>
                              </div>
                              <div className="text-right">
                                <span className="text-xs text-secondary block">Total Hotel Paid:</span>
                                <span className="font-mono font-semibold text-warning-ink text-sm">
                                  ₹{selectedAuditTrip.hotelPaidAmount.toLocaleString('en-IN')} / ₹{selectedAuditTrip.hotelTotalCost.toLocaleString('en-IN')}
                                </span>
                              </div>
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-warning-soft text-warning-ink font-bold uppercase text-xs">
                                    <th className="py-2.5 px-3">Date</th>
                                    <th className="py-2.5 px-3">Party / Hotel Name</th>
                                    <th className="py-2.5 px-3">Note</th>
                                    <th className="py-2.5 px-3">Bank / Cash</th>
                                    <th className="py-2.5 px-3 text-right">Amount Paid (₹)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-warning-line">
                                  {selectedAuditTrip.bankCashHotelEntries.length === 0 ? (
                                    <tr>
                                      <td colSpan={5} className="py-6 px-3 text-center text-secondary">
                                        No hotel payment entries found in Bank &amp; Cash Entry for {selectedAuditTrip.bookingId}.
                                      </td>
                                    </tr>
                                  ) : (
                                    selectedAuditTrip.bankCashHotelEntries.map((entry) => (
                                      <tr key={entry.id} className="hover:bg-warning-soft/40">
                                        <td className="py-2.5 px-3 font-mono text-secondary whitespace-nowrap">{entry.entryDate}</td>
                                        <td className="py-2.5 px-3 font-semibold text-content">{entry.partyName}</td>
                                        <td className="py-2.5 px-3 text-secondary">{entry.note || '—'}</td>
                                        <td className="py-2.5 px-3 font-medium text-content">{entry.bankCash || '—'}</td>
                                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-warning-ink">
                                          ₹{Number(entry.debit || 0).toLocaleString('en-IN')}
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Section 3: Cab Logistics & Driver Settlement */}
                          <div className="border border-line rounded-xl p-5 space-y-3 bg-surface">
                            <div className="flex items-center justify-between border-b border-line pb-2">
                              <h4 className="font-semibold text-sm text-content flex items-center gap-2">
                                <Car className="w-4 h-4 text-success-ink" />
                                <span>Cab Logistics & Driver Settlement</span>
                              </h4>
                              <span className="font-mono font-semibold text-success-ink text-sm">
                                Paid: ₹{selectedAuditTrip.cabPaidAmount.toLocaleString('en-IN')} / ₹{selectedAuditTrip.cabTotalCost.toLocaleString('en-IN')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                              <div className="p-4 rounded-xl bg-success-soft/70 border border-success-line space-y-2">
                                <span className="text-xs uppercase font-bold text-success-ink block">
                                  Driver & Vehicle Details
                                </span>
                                <div className="font-semibold text-content text-sm">
                                  {selectedAuditTrip.driverName}
                                </div>
                                <div className="text-secondary font-medium">
                                  Vehicle: <strong>{selectedAuditTrip.cabModel}</strong> ({selectedAuditTrip.cabNumber})
                                </div>
                                <div className="font-mono text-success-ink font-bold">
                                  📞 {selectedAuditTrip.driverPhone}
                                </div>
                              </div>

                              <div className="p-4 rounded-xl bg-success-soft/70 border border-success-line space-y-2">
                                <span className="text-xs uppercase font-bold text-success-ink block">
                                  Settlement Status & Transaction
                                </span>
                                <div className="flex items-center justify-between">
                                  <span className="text-secondary">Disbursement Status:</span>
                                  <span className="px-2 py-0.5 rounded font-semibold text-xs bg-success-soft text-success-ink">
                                    ✓ {selectedAuditTrip.cabPaymentStatus}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between font-mono">
                                  <span className="text-secondary">Settled On:</span>
                                  <strong className="text-content">{selectedAuditTrip.cabPaymentDate}</strong>
                                </div>
                                <div className="flex items-center justify-between font-mono">
                                  <span className="text-secondary">Mode & UTR:</span>
                                  <strong className="text-success-ink">{selectedAuditTrip.cabPaymentMode} ({selectedAuditTrip.cabPaymentRef})</strong>
                                </div>
                              </div>
                            </div>

                            {/* Cab Payment Entries from Bank & Cash Entry */}
                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-success-soft text-success-ink font-bold uppercase text-xs">
                                    <th className="py-2.5 px-3">Date</th>
                                    <th className="py-2.5 px-3">Entry Type</th>
                                    <th className="py-2.5 px-3">Party / Note</th>
                                    <th className="py-2.5 px-3">Bank / Cash</th>
                                    <th className="py-2.5 px-3 text-right">Amount Paid (₹)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-success-line">
                                  {selectedAuditTrip.bankCashCabEntries.length === 0 ? (
                                    <tr>
                                      <td colSpan={5} className="py-6 px-3 text-center text-secondary">
                                        No cab payment entries found in Bank &amp; Cash Entry for {selectedAuditTrip.bookingId}.
                                      </td>
                                    </tr>
                                  ) : (
                                    selectedAuditTrip.bankCashCabEntries.map((entry) => (
                                      <tr key={entry.id} className="hover:bg-success-soft/30">
                                        <td className="py-2.5 px-3 font-mono text-secondary whitespace-nowrap">{entry.entryDate}</td>
                                        <td className="py-2.5 px-3 font-semibold text-content">
                                          {entry.entryType === 'Manual Entry' && entry.entryTypeCustom ? entry.entryTypeCustom : entry.entryType}
                                        </td>
                                        <td className="py-2.5 px-3 text-secondary">{entry.note || entry.partyName || '—'}</td>
                                        <td className="py-2.5 px-3 font-medium text-content">{entry.bankCash || '—'}</td>
                                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-success-ink">
                                          ₹{Number(entry.debit || 0).toLocaleString('en-IN')}
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Section 4: Other Trip Expenses (Bank & Cash Entry) */}
                          <div className="border border-line rounded-xl p-5 space-y-3 bg-surface">
                            <div className="flex items-center justify-between border-b border-line pb-2">
                              <div>
                                <h4 className="font-semibold text-sm text-content flex items-center gap-2">
                                  <FileText className="w-4 h-4 text-brand-ink" />
                                  <span>Other Trip Expenses (Bank &amp; Cash Entry)</span>
                                </h4>
                                <p className="text-xs text-secondary font-medium">
                                  Additional trip-linked expenses recorded under Other Expenses.
                                </p>
                              </div>
                              <span className="font-mono font-semibold text-danger-ink text-sm">
                                Total: ₹{selectedAuditTrip.otherExpensesPaidAmount.toLocaleString('en-IN')}
                              </span>
                            </div>

                            <div className="overflow-x-auto">
                              <table className="w-full text-left text-xs border-collapse">
                                <thead>
                                  <tr className="bg-subtle text-content font-bold uppercase text-xs">
                                    <th className="py-2.5 px-3">Date</th>
                                    <th className="py-2.5 px-3">Party Name</th>
                                    <th className="py-2.5 px-3">Note</th>
                                    <th className="py-2.5 px-3">Bank / Cash</th>
                                    <th className="py-2.5 px-3 text-right">Amount Paid (₹)</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                  {selectedAuditTrip.bankCashOtherExpensesEntries.length === 0 ? (
                                    <tr>
                                      <td colSpan={5} className="py-6 px-3 text-center text-secondary">
                                        No Other Expenses entries linked to {selectedAuditTrip.bookingId}.
                                      </td>
                                    </tr>
                                  ) : (
                                    selectedAuditTrip.bankCashOtherExpensesEntries.map((entry) => (
                                      <tr key={entry.id} className="hover:bg-canvas">
                                        <td className="py-2.5 px-3 font-mono text-secondary whitespace-nowrap">{entry.entryDate}</td>
                                        <td className="py-2.5 px-3 font-semibold text-content">{entry.partyName}</td>
                                        <td className="py-2.5 px-3 text-secondary">{entry.note || '—'}</td>
                                        <td className="py-2.5 px-3 font-medium text-content">{entry.bankCash || '—'}</td>
                                        <td className="py-2.5 px-3 text-right font-mono font-semibold text-danger-ink">
                                          ₹{Number(entry.debit || 0).toLocaleString('en-IN')}
                                        </td>
                                      </tr>
                                    ))
                                  )}
                                </tbody>
                              </table>
                            </div>
                          </div>

                          {/* Modal Footer */}
                          <div className="flex justify-end pt-2 border-t border-line">
                            <button
                              onClick={() => setSelectedAuditTrip(null)}
                              className="px-6 py-2.5 rounded-xl bg-inverse hover:bg-inverse text-white font-bold text-sm transition-all cursor-pointer shadow-sm"
                            >
                              Close Audit Details
                            </button>
                          </div>

                        </div>
                      </div>
                    )}

                  </div>
                  );
};
