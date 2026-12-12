import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Globe, Plus, Search, X } from 'lucide-react';
import { SelectedZone, ZoneMeta } from '../types/clock';
import { formatZoneTime, getZoneCatalog } from '../utils/timezones';

interface TimezonePickerModalProps {
  open: boolean;
  onClose: () => void;
  selectedZones: SelectedZone[];
  onToggleZone: (timeZone: string) => void;
  now: Date;
  baseTimeZone: string;
  use24Hour: boolean;
}

const REGION_FILTERS = ['All', 'America', 'Europe', 'Asia', 'Pacific', 'Africa', 'Atlantic', 'Indian', 'UTC'];

export const TimezonePickerModal: React.FC<TimezonePickerModalProps> = ({
  open,
  onClose,
  selectedZones,
  onToggleZone,
  now,
  baseTimeZone,
  use24Hour,
}) => {
  const [query, setQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState('All');
  const inputRef = useRef<HTMLInputElement>(null);

  const catalog = useMemo(() => getZoneCatalog(), []);
  const selectedSet = useMemo(
    () => new Set(selectedZones.map((z) => z.timeZone)),
    [selectedZones]
  );

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const filtered: ZoneMeta[] = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((z) => {
      if (regionFilter !== 'All') {
        if (regionFilter === 'UTC') {
          if (z.timeZone !== 'UTC' && !z.timeZone.startsWith('Etc/')) return false;
        } else if (!z.timeZone.startsWith(regionFilter + '/')) {
          return false;
        }
      }
      if (!q) return true;
      return z.searchText.includes(q);
    });
  }, [catalog, query, regionFilter]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Add worldwide timezones">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-row">
            <Globe size={18} className="accent-icon" />
            <div>
              <h2>Worldwide Timezones</h2>
              <p className="muted-caption">
                {catalog.length} IANA zones available · {selectedZones.length} selected
              </p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="picker-search">
          <Search size={16} className="picker-search__icon" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search city, country, UTC+8, EST, Tokyo, Manila, London..."
          />
          {query && (
            <button
              type="button"
              className="icon-btn icon-btn--xs"
              onClick={() => setQuery('')}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <div className="region-tabs" role="tablist" aria-label="Filter by region">
          {REGION_FILTERS.map((region) => (
            <button
              key={region}
              type="button"
              role="tab"
              aria-selected={regionFilter === region}
              className={`chip ${regionFilter === region ? 'chip--active' : ''}`}
              onClick={() => setRegionFilter(region)}
            >
              {region}
            </button>
          ))}
        </div>

        <div className="picker-list">
          {filtered.length === 0 ? (
            <div className="picker-empty">
              No timezones matched “{query}”. Try searching by city, continent, or offset like UTC+8.
            </div>
          ) : (
            filtered.slice(0, 140).map((zone) => {
              const isSelected = selectedSet.has(zone.timeZone);
              const preview = formatZoneTime(now, zone.timeZone, baseTimeZone, { use24Hour });
              return (
                <button
                  key={zone.timeZone}
                  type="button"
                  className={`picker-row ${isSelected ? 'picker-row--selected' : ''}`}
                  onClick={() => onToggleZone(zone.timeZone)}
                >
                  <div className="picker-row__info">
                    <span className="picker-row__city">{zone.city}</span>
                    <span className="picker-row__meta">
                      {zone.region} · {zone.abbr ? `${zone.abbr} · ` : ''}
                      {zone.offsetLabel}
                    </span>
                  </div>
                  <div className="picker-row__right">
                    <span className="picker-row__time">
                      {preview.timeMain}
                      {!use24Hour && preview.period ? ` ${preview.period}` : ''}
                    </span>
                    <span className={`picker-row__badge ${isSelected ? 'is-added' : ''}`}>
                      {isSelected ? <Check size={14} /> : <Plus size={14} />}
                      {isSelected ? 'Added' : 'Add'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
          {filtered.length > 140 && (
            <div className="picker-hint">
              Showing first 140 of {filtered.length} matches — refine your search to narrow down.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
