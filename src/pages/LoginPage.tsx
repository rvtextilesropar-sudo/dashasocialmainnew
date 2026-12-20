import React, { useState } from 'react';
import { Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export const LoginPage: React.FC = () => {
  const { needsInitialAdmin, login, bootstrapAdmin } = useAuth();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (needsInitialAdmin) {
        await bootstrapAdmin(email, fullName, password);
      } else {
        await login(email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen relative flex items-center justify-center p-6 bg-[#F4EFE4] overflow-hidden">
      <img
        src="/src/assets/images/vedic_celestial_backdrop_1797568323160.jpg"
        alt=""
        className="absolute inset-0 w-full h-full object-cover opacity-15 pointer-events-none"
        referrerPolicy="no-referrer"
      />
      <div className="relative z-10 w-full max-w-md bg-white/95 border border-[#C6A45B]/45 rounded-xl p-8">
        <div className="flex flex-col items-center text-center mb-7">
          <img
            src="/src/assets/images/dashamarg_emblem_1797568319198.jpg"
            alt="Dashamarg Emblem"
            className="h-16 w-16 rounded-xl object-cover border border-[#C6A45B]/45 mb-4"
            referrerPolicy="no-referrer"
          />
          <h1 className="font-display text-2xl font-semibold tracking-wide text-[#1C1915]">
            Dashamarg Content Factory
          </h1>
          <p className="text-xs text-[#4A4236] mt-1">
            {needsInitialAdmin
              ? 'Initial Administrator Provisioning · Zero Public Registration'
              : 'Vedic Astronomy & Media Production Studio'}
          </p>
        </div>

        {needsInitialAdmin && (
          <div className="mb-5 p-3.5 rounded-lg bg-[#EFE9DC] border border-[#C6A45B]/45 text-xs text-[#1C1915] flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 text-[#9A7225] shrink-0 mt-0.5" />
            <div>
              No administrator account is provisioned yet. Create the primary studio administrator below. This setup
              endpoint locks permanently once created.
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-500/35 text-xs text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {needsInitialAdmin && (
            <div>
              <label className="block text-xs font-medium text-[#4A4236] mb-1.5">Administrator Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Acharya / Studio Lead"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915] placeholder:text-[#847B6D] focus:outline-none focus:border-[#C6A45B]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#4A4236] mb-1.5">Email Address</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="studio@dashamarg.com"
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915] placeholder:text-[#847B6D] focus:outline-none focus:border-[#C6A45B]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#4A4236] mb-1.5">
              Password {needsInitialAdmin && '(minimum 8 characters)'}
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={needsInitialAdmin ? 8 : 1}
                autoComplete={needsInitialAdmin ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-[#F4EFE4] border border-[#C6A45B]/35 text-sm text-[#1C1915] placeholder:text-[#847B6D] focus:outline-none focus:border-[#C6A45B]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E6557] hover:text-[#1C1915] p-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full mt-2 flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#D99B32] hover:bg-[#C6A45B] text-[#1C1915] font-semibold text-sm transition-colors disabled:opacity-60"
          >
            <Lock className="h-4 w-4" />
            <span>
              {submitting
                ? 'Authenticating...'
                : needsInitialAdmin
                  ? 'Provision Administrator & Enter Studio'
                  : 'Sign In to Studio'}
            </span>
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[#C6A45B]/35 text-center text-[11px] text-[#6E6557]">
          Dashamarg Deterministic Studio · https://dashamarg.com
        </div>
      </div>
    </div>
  );
};
