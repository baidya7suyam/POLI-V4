import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { api, type NormalizedInboundMessage, type SalonOutlet } from '../lib/api';

interface SimulateWhatsAppModalProps {
  open: boolean;
  onClose: () => void;
  salon: SalonOutlet;
  onSimulated: (conversationId?: number, summary?: string) => void;
}

const PRESETS = [
  {
    label: 'Check services & slots',
    name: 'Anisha Lama',
    phone: '9779805551100',
    text: 'Hi! What nail services do you offer and do you have any slots tomorrow?',
  },
  {
    label: 'Nepali inquiry',
    name: 'Binita Thapa',
    phone: '9779817772200',
    text: 'नमस्ते, भोलि ल्यास लिफ्टको लागि समय छ कि? मूल्य कति हो?',
  },
  {
    label: 'Human handoff request',
    name: 'Reema Shah',
    phone: '9779809993300',
    text: 'I need a refund on my last deposit and want to talk to a human manager please.',
  },
  {
    label: 'Duplicate name test',
    name: 'Priya Adhikari',
    phone: '9779824445566',
    text: 'Hey, I used a new number today—can you check my booking status?',
  },
];

export function SimulateWhatsAppModal({
  open,
  onClose,
  salon,
  onSimulated,
}: SimulateWhatsAppModalProps) {
  const [senderName, setSenderName] = useState(PRESETS[0].name);
  const [senderPhone, setSenderPhone] = useState(PRESETS[0].phone);
  const [text, setText] = useState(PRESETS[0].text);
  const [messageId, setMessageId] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<{
    envelope?: NormalizedInboundMessage;
    note: string;
  } | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setLoading(true);
    setError(null);
    setLastResult(null);

    try {
      const res = await api.simulateWhatsApp({
        salonId: salon.id,
        senderName: senderName.trim() || 'Guest',
        senderPhone: senderPhone.trim(),
        text: text.trim(),
        messageId: messageId.trim() || undefined,
      });

      let note = 'Processed via WhatsApp adapter.';
      if (res.duplicate) {
        note = 'Webhook deduplicated: message_id already exists for this salon and channel.';
      } else if (res.paused) {
        note = 'Inbound saved. AI did not reply because staff takeover or bot pause is active.';
      } else if (res.handedOff) {
        note = 'AI replied and triggered human handoff (staff takeover enabled).';
      } else if (res.replied) {
        note = res.isNewCustomer
          ? 'Created a new unverified customer profile (no auto-merge) and sent AI reply.'
          : 'Normalized message processed and AI reply dispatched via WhatsApp adapter.';
      }

      setLastResult({ envelope: res.envelope, note });
      onSimulated(res.conversationId, note);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1F1B20]/35 p-4 backdrop-blur-[1px]">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="sim-modal-title"
        className="w-full max-w-xl rounded-xl border border-[#ECE7EC] bg-white shadow-xl"
      >
        <div className="flex items-start justify-between border-b border-[#ECE7EC] px-6 py-4">
          <div>
            <h2 id="sim-modal-title" className="text-base font-semibold text-[#1F1B20]">
              Simulate Inbound WhatsApp Webhook
            </h2>
            <p className="mt-1 text-xs text-[#6E6570]">
              Wraps your message in a Meta Cloud API payload for <span className="font-medium text-[#1F1B20]">{salon.name}</span> and runs it through the live adapter, identity check, and AI booking agent.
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

        <form onSubmit={handleSubmit} className="space-y-4 px-6 py-5">
          <div>
            <p className="mb-2 text-xs font-medium text-[#6E6570]">Quick test scenarios</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setSenderName(p.name);
                    setSenderPhone(p.phone);
                    setText(p.text);
                    setMessageId('');
                  }}
                  className="whitespace-nowrap rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] px-2.5 py-1.5 text-xs font-medium text-[#1F1B20] transition-colors hover:border-[#C02D73] hover:bg-white"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#1F1B20]">
              Sender display name
              <input
                type="text"
                value={senderName}
                onChange={(e) => setSenderName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-sm focus:border-[#C02D73] focus:outline-none"
              />
            </label>
            <label className="block text-xs font-medium text-[#1F1B20]">
              WhatsApp number (external_user_id)
              <input
                type="text"
                value={senderPhone}
                onChange={(e) => setSenderPhone(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 font-mono text-sm focus:border-[#C02D73] focus:outline-none"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-[#1F1B20]">
            Message text (English, Nepali, or mixed)
            <textarea
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-sm focus:border-[#C02D73] focus:outline-none"
            />
          </label>

          <label className="block text-xs font-medium text-[#1F1B20]">
            Optional message_id (reuse to test deduplication)
            <input
              type="text"
              placeholder="Auto-generated if left blank"
              value={messageId}
              onChange={(e) => setMessageId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 font-mono text-xs focus:border-[#C02D73] focus:outline-none"
            />
          </label>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {lastResult && (
            <div className="space-y-2 rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] p-3.5">
              <p className="text-xs font-medium text-[#1F1B20]">{lastResult.note}</p>
              {lastResult.envelope && (
                <pre className="overflow-x-auto rounded-md bg-[#1F1B20] p-3 font-mono text-[11px] leading-relaxed text-[#F4EFF1]">
                  {JSON.stringify(lastResult.envelope, null, 2)}
                </pre>
              )}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium text-[#6E6570] transition-colors hover:bg-[#F9F2F7] hover:text-[#1F1B20]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={loading || !text.trim()}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#A52261] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {loading ? 'Sending through adapter...' : 'Send Webhook Event'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
