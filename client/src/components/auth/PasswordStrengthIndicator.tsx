import { CheckCircle2, AlertCircle, ShieldCheck } from 'lucide-react';
import {
  evaluatePasswordStrength,
  PASSWORD_POLICY_RULES,
} from '../../../../shared/src/passwordPolicy';

interface PasswordStrengthIndicatorProps {
  password: string;
  showRules?: boolean;
}

export default function PasswordStrengthIndicator({
  password,
  showRules = true,
}: PasswordStrengthIndicatorProps) {
  const result = evaluatePasswordStrength(password);
  const hasInput = password.length > 0;

  const badgeStyles =
    result.label === 'Strong'
      ? 'text-[#34D399] border-[#34D399]/30 bg-[#34D399]/10'
      : result.label === 'Fair'
      ? 'text-[#FBBF24] border-[#FBBF24]/30 bg-[#FBBF24]/10'
      : 'text-[#FF7A80] border-[#FF7A80]/30 bg-[#FF7A80]/10';

  const barColors =
    result.label === 'Strong'
      ? 'bg-[#34D399]'
      : result.label === 'Fair'
      ? 'bg-[#FBBF24]'
      : 'bg-[#FF7A80]';

  return (
    <div className="space-y-2 mt-2 text-xs">
      {hasInput && (
        <div
          aria-live="polite"
          className="bg-[#101113] border border-[#2A2C30] rounded-lg p-2.5 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[#A3A6AB]">Password strength</span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-semibold ${badgeStyles}`}
            >
              {result.label === 'Strong' ? (
                <ShieldCheck size={12} />
              ) : result.label === 'Fair' ? (
                <CheckCircle2 size={12} />
              ) : (
                <AlertCircle size={12} />
              )}
              Strength: {result.label}
            </span>
          </div>

          <div
            role="progressbar"
            aria-label="Password strength"
            aria-valuemin={0}
            aria-valuemax={3}
            aria-valuenow={result.score}
            className="grid grid-cols-3 gap-1.5 h-1.5"
          >
            {[1, 2, 3].map((step) => (
              <div
                key={step}
                className={`rounded-full transition-colors ${
                  result.score >= step ? barColors : 'bg-[#2A2C30]'
                }`}
              />
            ))}
          </div>

          {result.suggestions.length > 0 && (
            <ul className="text-[11px] text-[#A3A6AB] space-y-0.5 list-disc list-inside">
              {result.suggestions.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {showRules && (
        <div className="bg-[#101113]/60 border border-[#2A2C30] rounded-lg p-2.5 text-[11px] text-[#A3A6AB]">
          <p className="font-semibold text-white/90 mb-1">Password requirements:</p>
          <ul className="space-y-0.5 list-disc list-inside">
            {PASSWORD_POLICY_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
