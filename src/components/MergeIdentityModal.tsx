import { useEffect, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { api, type CustomerWithMeta } from '../lib/api';

interface MergeIdentityModalProps {
  open: boolean;
  onClose: () => void;
  salonId: number;
  initialSourceCustomerId?: number | null;
  onMerged: (message: string) => void;
}

export function MergeIdentityModal({
  open,
  onClose,
  salonId,
  initialSourceCustomerId,
  onMerged,
}: MergeIdentityModalProps) {
  const [customers, setCustomers] = useState<CustomerWithMeta[]>([]);
  const [sourceId, setSourceId] = useState<string>('');
  const [targetId, setTargetId] = useState<string>('');
  const [method, setMethod] = useState<'otp' | 'staff'>('otp');
  const [staffName, setStaffName] = useState('Sujata Tamang');
  const [reason, setReason] = useState('');
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeId: string;
    contactHint: string;
    previewCode: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setOtpChallenge(null);
    setOtpCode('');
    setReason('');
    api
      .getCustomers(salonId)
      .then((data) => {
        setCustomers(data.customers);
        const defaultSource =
          initialSourceCustomerId && data.customers.some((c) => c.id === initialSourceCustomerId)
            ? initialSourceCustomerId
            : data.customers.find((c) => c.identities.some((i) => !i.is_verified))?.id ??
              data.customers[0]?.id;
        setSourceId(defaultSource ? String(defaultSource) : '');
        const defaultTarget = data.customers.find((c) => c.id !== defaultSource)?.id;
        setTargetId(defaultTarget ? String(defaultTarget) : '');
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load customers.'));
  }, [open, salonId, initialSourceCustomerId]);

  if (!open) return null;

  async function handleRequestOtp() {
    if (!sourceId || !targetId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.requestMergeOtp(salonId, Number(sourceId), Number(targetId));
      setOtpChallenge({
        challengeId: res.challengeId,
        contactHint: res.contactHint,
        previewCode: res.previewCode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send OTP.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmOtp() {
    if (!otpChallenge || !otpCode.trim()) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.verifyMergeOtp(otpChallenge.challengeId, otpCode.trim(), staffName);
      onMerged(
        `Verified merge complete (OTP). Moved ${res.audit.identities_moved} identity and ${res.audit.bookings_moved} booking(s) into Customer #${res.audit.target_customer_id}.`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP verification failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStaffMerge() {
    if (!sourceId || !targetId) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.staffVerifyMerge({
        salonId,
        sourceCustomerId: Number(sourceId),
        targetCustomerId: Number(targetId),
        staffName,
        reason,
      });
      onMerged(
        `Staff-verified merge logged (#${res.audit.id}). Customer #${res.audit.source_customer_id} merged into #${res.audit.target_customer_id}.`,
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Staff merge failed.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B20]/35 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-modal-title"
        className="w-full max-w-lg rounded-xl border border-[#ECE7EC] bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-[#ECE7EC] px-6 py-4">
          <div>
            <h2 id="merge-modal-title" className="text-base font-semibold text-[#1F1B20]">
              Verify & Link Customer Identity
            </h2>
            <p className="mt-1 text-xs text-[#6E6570]">
              Profiles are never auto-merged across channels or matching names. Complete OTP or staff verification to log an audited merge.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#6E6570] transition-colors hover:bg-[#F9F2F7] hover:text-[#1F1B20]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#1F1B20]">
              Source profile (will merge)
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-sm text-[#1F1B20] focus:border-[#C02D73] focus:outline-none"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} · {c.display_name} ({c.identities[0]?.external_user_id ?? 'no id'})
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[#1F1B20]">
              Target profile (keep)
              <select
                value={targetId}
                onChange={(e) => setTargetId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-sm text-[#1F1B20] focus:border-[#C02D73] focus:outline-none"
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    #{c.id} · {c.display_name} ({c.identities[0]?.external_user_id ?? 'no id'})
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#F9F2F7] p-1">
            <button
              type="button"
              onClick={() => setMethod('otp')}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                method === 'otp'
                  ? 'bg-white text-[#1F1B20] shadow-sm'
                  : 'text-[#6E6570] hover:text-[#1F1B20]'
              }`}
            >
              OTP Verification
            </button>
            <button
              type="button"
              onClick={() => setMethod('staff')}
              className={`flex-1 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                method === 'staff'
                  ? 'bg-white text-[#1F1B20] shadow-sm'
                  : 'text-[#6E6570] hover:text-[#1F1B20]'
              }`}
            >
              Staff-Verified Merge
            </button>
          </div>

          {method === 'otp' ? (
            <div className="space-y-3 rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] p-4">
              {!otpChallenge ? (
                <>
                  <p className="text-xs leading-relaxed text-[#6E6570]">
                    Send a 6-digit one-time verification code to the target profile’s verified contact before linking channel identities.
                  </p>
                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={submitting || !sourceId || !targetId || sourceId === targetId}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#A52261] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {submitting ? 'Generating code...' : 'Send OTP Code'}
                  </button>
                </>
              ) : (
                <div className="space-y-3">
                  <p className="text-xs text-[#6E6570]">
                    Code sent to <span className="font-medium text-[#1F1B20]">{otpChallenge.contactHint}</span>.{' '}
                    <span className="font-mono text-[#C02D73]">
                      Preview code: {otpChallenge.previewCode}
                    </span>
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter 6-digit code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="flex-1 rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 font-mono text-sm tracking-widest text-[#1F1B20] focus:border-[#C02D73] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleConfirmOtp}
                      disabled={submitting || otpCode.trim().length !== 6}
                      className="whitespace-nowrap rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#A52261] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {submitting ? 'Verifying...' : 'Confirm Merge'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3 rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] p-4">
              <label className="block text-xs font-medium text-[#1F1B20]">
                Approving staff member
                <input
                  type="text"
                  value={staffName}
                  onChange={(e) => setStaffName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-sm text-[#1F1B20] focus:border-[#C02D73] focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-[#1F1B20]">
                Verification reason (recorded in audit log)
                <input
                  type="text"
                  placeholder="e.g., Verified phone ID in person at reception desk"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-sm text-[#1F1B20] focus:border-[#C02D73] focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={handleStaffMerge}
                disabled={submitting || !reason.trim() || sourceId === targetId}
                className="inline-flex items-center gap-2 rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#A52261] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {submitting ? 'Recording...' : 'Approve Audited Merge'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
