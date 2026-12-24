import React from 'react';
import { Wallet, Clock } from 'lucide-react';

interface AccountsPlaceholderViewProps {
  title: string;
  description?: string;
}

export const AccountsPlaceholderView: React.FC<AccountsPlaceholderViewProps> = ({
  title,
  description = 'This Accounts section is scheduled for the next phase.',
}) => {
  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="bg-surface border border-line rounded-xl p-10 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-xl bg-brand-soft text-brand-ink border border-brand-line mx-auto flex items-center justify-center">
          <Wallet className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-semibold text-content">{title}</h2>
        <p className="text-sm text-secondary max-w-md mx-auto">{description}</p>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-subtle border border-line text-xs font-semibold text-muted">
          <Clock className="w-3.5 h-3.5" />
          <span>Coming Soon</span>
        </div>
      </div>
    </div>
  );
};
