import React, { useState, useRef, useEffect } from 'react';
import { Download, FileSpreadsheet, FileText, FileJson, Printer, ChevronDown } from 'lucide-react';
import { ExportFormat } from '../../utils/accountsExport';

interface AccountsExportMenuProps {
  disabled?: boolean;
  label?: string;
  onExport: (format: ExportFormat) => void;
}

export const AccountsExportMenu: React.FC<AccountsExportMenuProps> = ({
  disabled = false,
  label = 'Export',
  onExport,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const choose = (format: ExportFormat) => {
    setOpen(false);
    onExport(format);
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className="px-3.5 py-2.5 rounded-xl bg-subtle hover:bg-hover border border-line text-content font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
      >
        <Download className="w-4 h-4 text-brand-ink" />
        <span>{label}</span>
        <ChevronDown className={`w-3.5 h-3.5 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute right-0 mt-1.5 w-48 bg-surface border border-line rounded-xl shadow-md py-1 z-40">
          <button
            type="button"
            onClick={() => choose('excel')}
            className="w-full px-3.5 py-2 text-left text-sm text-content hover:bg-subtle flex items-center gap-2.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-success-ink" />
            <span>Excel (.xls)</span>
          </button>
          <button
            type="button"
            onClick={() => choose('csv')}
            className="w-full px-3.5 py-2 text-left text-sm text-content hover:bg-subtle flex items-center gap-2.5 cursor-pointer"
          >
            <FileText className="w-4 h-4 text-brand-ink" />
            <span>CSV (.csv)</span>
          </button>
          <button
            type="button"
            onClick={() => choose('json')}
            className="w-full px-3.5 py-2 text-left text-sm text-content hover:bg-subtle flex items-center gap-2.5 cursor-pointer"
          >
            <FileJson className="w-4 h-4 text-warning-ink" />
            <span>JSON (.json)</span>
          </button>
          <button
            type="button"
            onClick={() => choose('pdf')}
            className="w-full px-3.5 py-2 text-left text-sm text-content hover:bg-subtle flex items-center gap-2.5 cursor-pointer"
          >
            <Printer className="w-4 h-4 text-secondary" />
            <span>Print / PDF</span>
          </button>
        </div>
      )}
    </div>
  );
};
