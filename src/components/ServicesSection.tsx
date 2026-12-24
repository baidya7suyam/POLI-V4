import { useEffect, useState } from 'react';
import { api, type SalonOutlet } from '../lib/api';
import { ServicesView } from './ServicesView';

interface ServicesSectionProps {
  onNotify: (message: string) => void;
}

export function ServicesSection({ onNotify }: ServicesSectionProps) {
  const [salons, setSalons] = useState<SalonOutlet[]>([]);
  const [selectedSalonId, setSelectedSalonId] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    api
      .getSalons()
      .then((res) => {
        setSalons(res.salons);
        if (res.salons.length > 0) setSelectedSalonId(res.salons[0].id);
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed to load outlets.'));
  }, []);

  const activeSalon = salons.find((s) => s.id === selectedSalonId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ECE4E9] bg-white px-4 py-2.5">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search services or categories..."
          className="w-full max-w-xs rounded-lg border border-[#ECE4E9] bg-[#FAF8FA] px-3 py-1.5 text-xs text-[#230418] focus:border-[#C02D73] focus:bg-white focus:outline-none"
        />
        {salons.length > 0 && (
          <select
            aria-label="Select studio outlet"
            value={selectedSalonId}
            onChange={(e) => setSelectedSalonId(Number(e.target.value))}
            className="rounded-lg border border-[#ECE4E9] bg-[#FAF8FA] px-2.5 py-1.5 text-xs font-medium text-[#230418] focus:border-[#C02D73] focus:outline-none"
          >
            {salons.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.currency_code})
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#ECE4E9] bg-white shadow-[0_8px_30px_-20px_rgba(35,4,24,0.22)]">
        {!activeSalon ? (
          <div className="p-12 text-center text-sm text-[#7A5C6E]">Loading services...</div>
        ) : (
          <ServicesView
            salon={activeSalon}
            searchQuery={searchQuery}
            refreshTick={0}
            onNotify={(msg) => onNotify(msg)}
          />
        )}
      </div>
    </div>
  );
}
