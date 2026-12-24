import { PROPOSAL_TERM_SECTIONS, serializeProposalTerms, splitProposalTerms } from '../utils/proposalTerms';
import {MysqlMigrationPanel} from './MysqlMigrationPanel';
import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  Building, 
  Award, 
  FileText, 
  Save, 
  CheckCircle2, 
  RefreshCw, 
  Upload,
  Globe,
  Phone,
  Mail,
  Percent,
  MapPin,
  Sparkles,
  Hash,
  Lock,
  Eye,
  EyeOff,
  Send,
  AlertTriangle
} from 'lucide-react';
import * as api from '../services/apiService';
import { PdfThemesView } from './PdfThemesView';

export const SettingsView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'general' | 'pdfThemes'>('general');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showSmtpPass, setShowSmtpPass] = useState(false);
  const [hasSmtpPassword, setHasSmtpPassword] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('rohit.digitalmarketing19@gmail.com');
  const [isTestingSmtp, setIsTestingSmtp] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [smtpTestMsg, setSmtpTestMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [formData, setFormData] = useState({
    company_name: 'Kingsland Holidays',
    tagline: 'Desire to travel',
    phone: '+91 6376983416',
    email: 'support@kingslandholiday.com',
    website: 'kingslandholiday.com',
    gst_number: '',
    default_gst_percent: 5.0,
    place_of_supply: 'Rajasthan (08)',
    address: 'Plot No. 42, Kingsland Tower, MI Road, Jaipur, Rajasthan 302001',
    intro_about: 'Founded in 2010, we are a trusted travel agency committed to creating memorable journeys for our clients. We specialise in personalised holiday packages, guided tours, and unique travel experiences across India. Your satisfaction is our priority — let us turn your travel dreams into reality!',
    established_year: '2010',
    rating: 4.8,
    happy_customers: '5000+',
    logo_url: '',
    favicon_url: '',
    trip_id_prefix: 'KL-',
    trip_id_next_number: 1001,
    trip_id_digits: 4,
    smtp_host: 'smtp.gmail.com',
    smtp_port: 587,
    smtp_user: 'rohit.digitalmarketing19@gmail.com',
    smtp_pass: '',
    smtp_from_name: 'Kingsland Holidays CRM',
    default_payment_terms: '50% advance to confirm the booking, balance 15 days before travel.',
    default_terms_conditions: `1. Booking and Payment: All bookings are subject to availability and confirmation. Payment as per the payment schedule.
2. Cancellation and Refunds: Cancellation charges apply as per the cancellation policy. Refunds, if applicable, are processed per our refund policy.
3. Travel Documents: Guests must carry valid photo ID and any required permits. We are not liable for loss from inadequate or expired documents.
4. Health and Safety: Participants are responsible for their health and safety and must comply with local laws and customs.
5. Limitation of Liability: We act only as a booking agent for airlines, hotels, and operators, and are not liable for their acts or omissions. Our liability is limited to the amount paid for the booking.

Cancellation Policy (Land Package):
- >30 days before starting date: 25% of total land package cost will be cancellation fees
- 16-30 days before starting date: 40% of total land package cost will be cancellation fees
- 7-15 days before starting date: 55% of total land package cost will be cancellation fees
- 3-6 days before starting date: 70% of total land package cost will be cancellation fees
- 0-2 days before starting date / No Show: 100% of total land package cost will be cancellation fees
- Non-refundable during peak periods (Diwali, Christmas, New Year, Long Weekends).`
  });

  const updateBrowserFavicon = (iconUrl: string) => {
    if (!iconUrl || typeof document === 'undefined') return;
    let link = document.querySelector("link[rel~='icon']") as HTMLLinkElement;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'icon';
      document.getElementsByTagName('head')[0].appendChild(link);
    }
    link.href = iconUrl;
  };

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await api.fetchAgencySettings();
      if (data) {
        setHasSmtpPassword(Boolean(data.has_smtp_password));
        setFormData(prev => ({
          ...prev,
          ...data,
          smtp_pass: ''
        }));
        if (data.favicon_url) {
          updateBrowserFavicon(data.favicon_url);
        }
      }
    } catch (err) {
      console.error('Error loading agency settings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setFormData(prev => ({ ...prev, logo_url: reader.result as string }));
      };
      reader.readAsDataURL(file);
    }
  };

  const handleFaviconUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        const iconData = reader.result as string;
        setFormData(prev => ({ ...prev, favicon_url: iconData }));
        updateBrowserFavicon(iconData);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleTestSmtp = async () => {
    if (!testEmailTarget.trim()) {
      setSmtpTestMsg({ type: 'error', text: 'Please enter a valid recipient email address to test.' });
      return;
    }
    if (!formData.smtp_pass.trim() && !hasSmtpPassword) {
      setSmtpTestMsg({ type: 'error', text: 'Please enter your 16-digit Gmail App Password in the field above first.' });
      return;
    }

    try {
      setIsTestingSmtp(true);
      setSmtpTestMsg(null);

      const res = await fetch('/api/settings/test-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          smtp_host: formData.smtp_host,
          smtp_port: formData.smtp_port,
          smtp_user: formData.smtp_user,
          ...(formData.smtp_pass.trim() ? { smtp_pass: formData.smtp_pass.trim() } : {}),
          smtp_from_name: formData.smtp_from_name,
          to_email: testEmailTarget.trim()
        })
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to send test email');
      }

      setSmtpTestMsg({ type: 'success', text: data.message || `✓ Test email sent successfully to ${testEmailTarget.trim()}! Check your inbox.` });
    } catch (err: any) {
      setSmtpTestMsg({ type: 'error', text: `❌ ${err.message}` });
    } finally {
      setIsTestingSmtp(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateAgencySettings(formData);
      setHasSmtpPassword(Boolean(updated?.has_smtp_password || formData.smtp_pass.trim()));
      setFormData(prev => ({ ...prev, smtp_pass: '' }));
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err) {
      console.error('Error saving agency settings:', err);
      alert('Failed to save settings. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-12 text-center text-secondary text-sm flex items-center justify-center gap-2">
        <RefreshCw className="w-4 h-4 animate-spin text-brand-ink" /> Loading settings...
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 max-w-5xl mx-auto space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-2">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-brand/10 text-brand-ink border border-brand-line/20 flex items-center justify-center font-semibold">
              <SettingsIcon className="w-4 h-4" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-content">Settings</h1>
          </div>
          <p className="text-sm text-muted">
            Company profile, terms, and payment details shown on proposals and invoices.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={saving}
          className="px-6 py-2.5 bg-brand hover:bg-brand text-on-brand font-bold text-sm rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
        >
          {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : saveSuccess ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
          {saveSuccess ? 'Settings Saved!' : 'Save Settings'}
        </button>
      </div>

      {/* Tab Switcher */}
      <div className="flex items-center gap-2 border-b border-line pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('general')}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'general'
              ? 'bg-brand text-on-brand shadow-xs'
              : 'bg-surface text-secondary hover:text-content hover:bg-subtle border border-line'
          }`}
        >
          <Building className="w-4 h-4" />
          <span>Company &amp; General Settings</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('pdfThemes')}
          className={`px-4 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'pdfThemes'
              ? 'bg-brand text-on-brand shadow-sm'
              : 'bg-surface text-secondary hover:text-content hover:bg-subtle border border-line'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>PDF Themes &amp; Festival Skins</span>
          <span className="text-xs font-semibold uppercase px-1.5 py-0.2 rounded bg-warning-strong/20 text-warning-ink ml-1">
            New
          </span>
        </button>
      </div>

      {activeTab === 'pdfThemes' ? (
        <PdfThemesView />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
        {/* Box 1: Company Profile */}
        <div className="bg-surface border border-line rounded-xl p-5 md:p-6 space-y-4">
          <span className="text-sm font-bold text-content uppercase tracking-wider block">
            Company profile
          </span>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Company name<span className="text-brand-ink ml-0.5">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.company_name}
                onChange={e => handleChange('company_name', e.target.value)}
                placeholder="e.g. Kingsland Holidays"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Tagline
              </label>
              <input
                type="text"
                value={formData.tagline}
                onChange={e => handleChange('tagline', e.target.value)}
                placeholder="e.g. Desire to travel"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-content mb-1.5">
                  Phone
                </label>
                <input
                  type="text"
                  value={formData.phone}
                  onChange={e => handleChange('phone', e.target.value)}
                  placeholder="e.g. +91 7615907468"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-content mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={e => handleChange('email', e.target.value)}
                  placeholder="e.g. support@kingslandholiday.com"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-content mb-1.5">
                  Website
                </label>
                <input
                  type="text"
                  value={formData.website}
                  onChange={e => handleChange('website', e.target.value)}
                  placeholder="e.g. kingslandholiday.com"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-content mb-1.5">
                  GST number
                </label>
                <input
                  type="text"
                  value={formData.gst_number}
                  onChange={e => handleChange('gst_number', e.target.value)}
                  placeholder="e.g. 08AAACK1234F1Z5"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-bold text-content mb-1.5">
                  Default GST % (new proposals)<span className="text-brand-ink ml-0.5">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.default_gst_percent}
                  onChange={e => handleChange('default_gst_percent', parseFloat(e.target.value) || 0)}
                  placeholder="5.00"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-content mb-0.5">
                  Place of supply (invoices)
                </label>
                <span className="text-xs text-secondary block mb-1.5">
                  Usually the agency's state, e.g. Rajasthan (08).
                </span>
                <input
                  type="text"
                  value={formData.place_of_supply}
                  onChange={e => handleChange('place_of_supply', e.target.value)}
                  placeholder="Rajasthan (08)"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Address
              </label>
              <textarea
                rows={2}
                value={formData.address}
                onChange={e => handleChange('address', e.target.value)}
                placeholder="Agency office address"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30 resize-y"
              />
            </div>
          </div>
        </div>

        {/* Box 2: Trip ID & Auto-Numbering Format */}
        <div className="bg-surface border border-line rounded-xl p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-content uppercase tracking-wider flex items-center gap-2">
              <Hash className="w-3.5 h-3.5 text-brand-ink" />
              Trip ID & Auto-Numbering Format
            </span>
            <div className="flex items-center gap-1.5 px-3 py-1 bg-brand/10 border border-brand-line/30 rounded-lg text-brand-ink text-sm font-mono font-bold">
              <span>Next Trip ID Preview:</span>
              <span className="bg-brand text-on-brand px-1.5 py-0.5 rounded font-semibold text-xs">
                {(formData.trip_id_prefix || 'KL-') + String(formData.trip_id_next_number || 1001).padStart(formData.trip_id_digits || 4, '0')}
              </span>
            </div>
          </div>

          <p className="text-sm text-muted leading-relaxed">
            Configure the prefix and starting sequence for generating unique Trip IDs. Every new lead, quote, and booking will automatically continue with this numbering format.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Trip ID Prefix / Format<span className="text-brand-ink ml-0.5">*</span>
              </label>
              <input
                type="text"
                value={formData.trip_id_prefix || ''}
                onChange={e => handleChange('trip_id_prefix', e.target.value)}
                placeholder="e.g. KL-, KLH-, KLH-2026-, TRIP-"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content font-mono font-bold placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {['KL-', 'KLH-', 'KLH-2026-', 'TRIP-'].map(pre => (
                  <button
                    key={pre}
                    type="button"
                    onClick={() => handleChange('trip_id_prefix', pre)}
                    className={`px-2 py-0.5 rounded text-xs font-mono border transition-all cursor-pointer ${
                      formData.trip_id_prefix === pre
                        ? 'bg-brand text-on-brand border-brand-line font-bold'
                        : 'bg-surface text-muted border-line hover:text-content'
                    }`}
                  >
                    {pre}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Next Sequential Number<span className="text-brand-ink ml-0.5">*</span>
              </label>
              <input
                type="number"
                min="1"
                value={formData.trip_id_next_number || 1001}
                onChange={e => handleChange('trip_id_next_number', parseInt(e.target.value, 10) || 1)}
                placeholder="1001"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content font-mono font-bold placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
              <span className="text-xs text-secondary block mt-1.5">
                New leads will start from this number and count up.
              </span>
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Minimum Digits (Padding)
              </label>
              <select
                value={formData.trip_id_digits || 4}
                onChange={e => handleChange('trip_id_digits', parseInt(e.target.value, 10) || 4)}
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content font-mono font-bold outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              >
                <option value={3}>3 Digits (e.g. 001)</option>
                <option value={4}>4 Digits (e.g. 1001)</option>
                <option value={5}>5 Digits (e.g. 01001)</option>
                <option value={6}>6 Digits (e.g. 001001)</option>
              </select>
              <span className="text-xs text-secondary block mt-1.5">
                Sequence: {(formData.trip_id_prefix || 'KL-') + String((formData.trip_id_next_number || 1001) + 1).padStart(formData.trip_id_digits || 4, '0')}, {(formData.trip_id_prefix || 'KL-') + String((formData.trip_id_next_number || 1001) + 2).padStart(formData.trip_id_digits || 4, '0')}...
              </span>
            </div>
          </div>
        </div>

        {/* Box 3: Branding & Proof */}
        <div className="bg-surface border border-line rounded-xl p-5 md:p-6 space-y-4">
          <span className="text-sm font-bold text-content uppercase tracking-wider block">
            Branding & Proof
          </span>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Established year
              </label>
              <input
                type="text"
                value={formData.established_year}
                onChange={e => handleChange('established_year', e.target.value)}
                placeholder="2010"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Rating (0–5)
              </label>
              <input
                type="number"
                step="0.1"
                max="5"
                min="0"
                value={formData.rating}
                onChange={e => handleChange('rating', parseFloat(e.target.value) || 0)}
                placeholder="4.8"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Happy customers
              </label>
              <input
                type="text"
                value={formData.happy_customers}
                onChange={e => handleChange('happy_customers', e.target.value)}
                placeholder="5000+"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Agency Logo
              </label>
              <div className="flex items-center gap-3">
                <label className="px-3.5 py-2 bg-surface hover:bg-surface text-content font-semibold text-sm rounded-xl border border-line cursor-pointer flex items-center gap-1.5 transition-colors shrink-0">
                  <Upload className="w-3.5 h-3.5 text-brand-ink" />
                  Choose Logo
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
                {formData.logo_url ? (
                  <img src={formData.logo_url} alt="Logo" className="h-7 max-w-[80px] object-contain rounded border border-line p-0.5 bg-surface shrink-0" />
                ) : (
                  <span className="text-xs text-secondary truncate">No file</span>
                )}
              </div>
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Favicon (Browser Icon)
              </label>
              <div className="flex items-center gap-3">
                <label className="px-3.5 py-2 bg-surface hover:bg-surface text-content font-semibold text-sm rounded-xl border border-line cursor-pointer flex items-center gap-1.5 transition-colors shrink-0">
                  <Upload className="w-3.5 h-3.5 text-brand-ink" />
                  Choose Icon
                  <input type="file" accept="image/x-icon,image/png,image/svg+xml,image/jpeg" onChange={handleFaviconUpload} className="hidden" />
                </label>
                {formData.favicon_url ? (
                  <div className="flex items-center gap-1.5 min-w-0">
                    <img src={formData.favicon_url} alt="Favicon" className="w-6 h-6 object-contain rounded border border-line p-0.5 bg-surface shrink-0" />
                    <span className="text-xs text-brand-ink font-bold truncate">Active ✓</span>
                  </div>
                ) : (
                  <span className="text-xs text-secondary truncate">Default</span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Box 4: Email & SMTP Settings */}
        <div className="bg-surface border border-line rounded-xl p-5 md:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-line/80 pb-3">
            <div className="flex items-center gap-2">
              <Mail className="w-4 h-4 text-brand-ink" />
              <span className="text-sm font-bold text-content uppercase tracking-wider">
                Gmail & SMTP Email Delivery Settings
              </span>
            </div>
            <span className="text-xs text-muted bg-surface px-2.5 py-1 rounded-lg border border-line font-medium">
              Used for 1-Click Login Links, OTP Security Codes & New User Credentials
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Sender Email Address (Gmail Account) *
              </label>
              <input
                type="email"
                required
                name="smtp_sender_email"
                autoComplete="off"
                value={formData.smtp_user}
                onChange={e => handleChange('smtp_user', e.target.value)}
                placeholder="rohit.digitalmarketing19@gmail.com"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
              <span className="text-xs text-secondary mt-1 block">Account from which CRM emails are dispatched</span>
            </div>

            <div>
              <label className="flex items-center justify-between gap-2 text-sm font-bold text-content mb-1.5">
                <span>Gmail App Password (16-Digit) *</span>
                {hasSmtpPassword && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-success-soft text-success-ink border border-success-line">
                    Saved
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showSmtpPass ? 'text' : 'password'}
                  name="smtp_app_password"
                  autoComplete="new-password"
                  value={formData.smtp_pass}
                  onChange={e => handleChange('smtp_pass', e.target.value)}
                  placeholder={hasSmtpPassword ? '•••••••••••••••• (Saved — type new password to change)' : 'e.g. abcd efgh ijkl mnop'}
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl pl-4 pr-10 py-2.5 text-sm font-mono text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
                <button
                  type="button"
                  onClick={() => setShowSmtpPass(!showSmtpPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-secondary hover:text-content cursor-pointer"
                >
                  {showSmtpPass ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              <span className="text-xs text-secondary mt-1 block">
                Generate 16-digit password at: <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer" className="text-brand-ink hover:underline">Google App Passwords</a>
              </span>
            </div>

            <div>
              <label className="block text-sm font-bold text-content mb-1.5">SMTP Host</label>
              <input
                type="text"
                value={formData.smtp_host}
                onChange={e => handleChange('smtp_host', e.target.value)}
                placeholder="smtp.gmail.com"
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm font-mono text-content outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-bold text-content mb-1.5">SMTP Port</label>
                <input
                  type="number"
                  value={formData.smtp_port}
                  onChange={e => handleChange('smtp_port', parseInt(e.target.value) || 587)}
                  placeholder="587"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm font-mono text-content outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-content mb-1.5">Sender Display Name</label>
                <input
                  type="text"
                  value={formData.smtp_from_name}
                  onChange={e => handleChange('smtp_from_name', e.target.value)}
                  placeholder="Kingsland Holidays"
                  className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content outline-none transition-all focus:ring-1 focus:ring-brand-line/30"
                />
              </div>
            </div>
          </div>

          {/* Test Email Verification Box */}
          <div className="bg-canvas border border-line rounded-xl p-4 space-y-3 mt-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-content flex items-center gap-1.5">
                  <Send size={13} className="text-brand-ink" />
                  <span>Test Real-Time Email Delivery</span>
                </h4>
                <p className="text-xs text-muted mt-0.5">
                  Send a live test verification email to confirm that your SMTP and Gmail password are working.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="email"
                  value={testEmailTarget}
                  onChange={e => setTestEmailTarget(e.target.value)}
                  placeholder="Recipient Email"
                  className="bg-surface border border-line rounded-lg px-3 py-1.5 text-sm text-content outline-none focus:border-brand-line w-56"
                />
                <button
                  type="button"
                  onClick={handleTestSmtp}
                  disabled={isTestingSmtp}
                  className="px-4 py-1.5 bg-surface hover:bg-surface text-brand-ink font-bold text-sm rounded-lg border border-line transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {isTestingSmtp ? <RefreshCw size={12} className="animate-spin" /> : <Send size={12} />}
                  <span>{isTestingSmtp ? 'Sending...' : 'Send Test'}</span>
                </button>
              </div>
            </div>

            {smtpTestMsg && (
              <div className={`p-3 rounded-lg text-sm font-medium border flex items-start gap-2 ${
                smtpTestMsg.type === 'success'
                  ? 'bg-success-soft/40 text-success-ink border-success-line/60'
                  : 'bg-danger-soft/40 text-danger-ink border-danger-line/60'
              }`}>
                {smtpTestMsg.type === 'success' ? (
                  <CheckCircle2 size={14} className="text-success-ink shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle size={14} className="text-danger-ink shrink-0 mt-0.5" />
                )}
                <span>{smtpTestMsg.text}</span>
              </div>
            )}
          </div>
        </div>

        {/* Box 5: Database Safety & Automated Backup Center */}
        <div className="bg-surface border border-line rounded-xl p-5 md:p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-line/80 pb-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-brand-ink" />
              <span className="text-sm font-bold text-content uppercase tracking-wider">
                Database Safety & Backup Center
              </span>
            </div>
            <span className="text-xs text-success-ink bg-success-soft/50 px-2.5 py-1 rounded-lg border border-success-line/50 font-bold flex items-center gap-1">
              <CheckCircle2 size={11} />
              Auto-Recovery Active
            </span>
          </div>

          <p className="text-sm text-muted leading-relaxed">
            Your CRM automatically creates timestamped backups on startup and whenever changes occur. You can download an offline database backup file to your computer at any time, or upload a backup file to restore all your leads, quotes, invoices, and settings.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {/* Download Backup */}
            <div className="bg-canvas border border-line rounded-xl p-4 flex flex-col justify-between space-y-3">
              <div>
                <h4 className="text-sm font-bold text-content flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-brand-ink rotate-180" />
                  <span>Download Full Database Backup</span>
                </h4>
                <p className="text-xs text-muted mt-1">
                  Save a full offline copy of your CRM database (<code className="text-brand-ink text-xs">kingsland.db</code>) directly to your computer.
                </p>
              </div>
              <a
                href="/api/settings/backup/download"
                download
                className="w-full py-2.5 bg-surface hover:bg-surface text-brand-ink font-bold text-sm rounded-lg border border-line transition-colors flex items-center justify-center gap-2 text-center"
              >
                <Upload className="w-3.5 h-3.5 rotate-180" />
                <span>Download Backup (.db)</span>
              </a>
            </div>

            {/* Restore / Upload Backup */}
            <div className="bg-canvas border border-line rounded-xl p-4 flex flex-col justify-between space-y-3">
              <div>
                <h4 className="text-sm font-bold text-content flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5 text-warning-ink" />
                  <span>Restore from Backup File</span>
                </h4>
                <p className="text-xs text-muted mt-1">
                  Upload a CRM <code className="text-warning-ink text-xs">.db</code> backup (up to 100 MB). This replaces local records, users and settings with the backup. A snapshot of the current database is saved first.
                </p>
              </div>
              <label className={`w-full py-2.5 bg-surface hover:bg-surface text-warning-ink font-bold text-sm rounded-lg border border-line transition-colors flex items-center justify-center gap-2 cursor-pointer text-center ${isRestoring ? 'opacity-50 pointer-events-none' : ''}`}>
                <Upload className={`w-3.5 h-3.5 ${isRestoring ? 'animate-bounce' : ''}`} />
                <span>{isRestoring ? 'Restoring Database...' : 'Upload & Restore Backup'}</span>
                <input
                  type="file"
                  accept=".db,.sqlite"
                  className="hidden"
                  disabled={isRestoring}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    
                    // Reset input immediately so selecting the same file again always triggers onChange
                    const currentTarget = e.target;
                    
                    if (!confirm(`Are you sure you want to restore database from "${file.name}"? This replaces ALL current records, users and settings with this backup. A snapshot will be saved first. You may need to sign in using an account from the backup.`)) {
                      currentTarget.value = '';
                      return;
                    }

                    if(file.size>100*1024*1024){currentTarget.value='';alert('Backup exceeds the 100 MB upload limit.');return;}
                    setIsRestoring(true);
                    try {
                      const res=await fetch('/api/settings/backup/restore-upload',{
                        method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/octet-stream'},body:file
                      });
                      const data=await res.json().catch(()=>({error:res.status===413?'Backup exceeds the server upload limit.':'Server returned an invalid response. Check that the local backend is running.'}));
                      if(!res.ok)throw new Error(data.error || 'Restore failed.');
                      localStorage.removeItem('kingsland_cached_leads');localStorage.removeItem('kingsland_cached_agents');
                      alert('Database restored successfully. Sign in with an account from the imported backup if prompted.');
                      window.location.reload();
                    } catch(error:any){alert('Restore failed: '+error.message);}
                    finally{setIsRestoring(false);currentTarget.value='';}

                  }}
                />
              </label>
            </div>
          </div>
        </div>

        <MysqlMigrationPanel/>
        {/* Box 5: Defaults for Documents */}
        <div className="bg-surface border border-line rounded-xl p-5 md:p-6 space-y-4">
          <span className="text-sm font-bold text-content uppercase tracking-wider block">
            Defaults for documents
          </span>

          <div className="space-y-4">
            <div>
              <label className="block text-sm font-bold text-content mb-1.5">
                Default payment terms
              </label>
              <textarea
                rows={2}
                value={formData.default_payment_terms}
                onChange={e => handleChange('default_payment_terms', e.target.value)}
                placeholder="e.g. 50% advance to confirm the booking, balance 15 days before travel."
                className="w-full bg-canvas border border-line/80 focus:border-brand-line rounded-xl px-4 py-2.5 text-sm text-content placeholder:text-secondary outline-none transition-all focus:ring-1 focus:ring-brand-line/30 resize-y"
              />
            </div>

            <fieldset className="space-y-4">
              <legend className="text-sm font-bold text-content">Default proposal terms</legend>
              <p className="text-xs text-secondary">Used in the proposal preview and PDF when no manual terms are entered.</p>
              {PROPOSAL_TERM_SECTIONS.map(({ key, title }) => {
                const sections = splitProposalTerms(formData.default_terms_conditions || '');
                return <label key={key} className="block text-sm font-semibold text-content">
                  {title}
                  <textarea rows={4} value={sections[key]}
                    onChange={event => handleChange('default_terms_conditions', serializeProposalTerms({ ...sections, [key]: event.target.value }))}
                    className="mt-1 w-full rounded-xl border border-line bg-canvas px-4 py-2 text-sm text-content resize-y" />
                </label>;
              })}
            </fieldset>
          </div>
        </div>

        {/* Bottom Save Button */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="px-8 py-3 bg-brand hover:bg-brand text-on-brand font-bold text-sm rounded-xl transition-all shadow-sm flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : saveSuccess ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
            {saveSuccess ? 'Settings Saved Successfully!' : 'Save Settings'}
          </button>
        </div>
      </form>
      )}
    </div>
  );
};

export default SettingsView;
