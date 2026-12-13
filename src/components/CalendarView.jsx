import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, CalendarDays } from 'lucide-react';
import { Chip, SectionHead, EmptyState } from './ui';
import { RaceMonthList } from './RaceList';
import { DISCIPLINES, SERIES_CHIPS } from '../lib/constants';
import { filterRaces, majorRaces, isMajor } from '../lib/data';

const DEFAULT_CHIP = { all: 'major', road: 'major', cx: 'major', mtb: 'worldcup', gravel: 'major' };

export default function CalendarView({ races, filters, today, onOpenSettings }) {
    const [discipline, setDiscipline] = useState('all');
    const [chips, setChips] = useState(DEFAULT_CHIP);
    const [search, setSearch] = useState('');
    const [upcomingOnly, setUpcomingOnly] = useState(false);

    const chip = chips[discipline] || 'major';

    const filtered = useMemo(() => {
        let base = races;
        if (discipline === 'all' && chip === 'major') base = races.filter(isMajor);
        const effectiveChip = discipline === 'all' ? 'all' : chip;
        return filterRaces(base, { discipline, chip: effectiveChip, search, filters, upcomingOnly, today });
    }, [races, discipline, chip, search, filters, upcomingOnly, today]);

    const seriesChips = discipline === 'all'
        ? [{ id: 'major', label: 'Principali' }, { id: 'all', label: 'Tutte' }]
        : (SERIES_CHIPS[discipline] || []);

    return (
        <div>
            <SectionHead
                title="Calendario"
                sub="Tutte le gare del ciclismo professionistico mondiale, stagione per stagione."
                right={
                    <button className="btn ghost" onClick={onOpenSettings} type="button">
                        <SlidersHorizontal size={15} /> Filtri
                    </button>
                }
            />

            <div className="toolbar">
                <div className="toolbar-row">
                    <div className="chip-row">
                        {DISCIPLINES.map((d) => (
                            <Chip key={d.id} active={discipline === d.id} onClick={() => setDiscipline(d.id)} color={d.id === 'all' ? null : d.color}>
                                {d.label}
                            </Chip>
                        ))}
                    </div>
                    <div className="spacer" />
                    <label className="search-box">
                        <Search size={15} />
                        <input
                            type="search"
                            placeholder="Cerca gara, località…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </label>
                    <button className={`toggle-inline ${upcomingOnly ? 'on' : ''}`} onClick={() => setUpcomingOnly(!upcomingOnly)} type="button">
                        <CalendarDays size={14} /> Solo prossime
                    </button>
                </div>
                <div className="toolbar-row">
                    <div className="chip-row">
                        {seriesChips.map((s) => (
                            <Chip key={s.id} active={chip === s.id} onClick={() => setChips({ ...chips, [discipline]: s.id })}>
                                {s.label}
                            </Chip>
                        ))}
                    </div>
                    <div className="spacer" />
                    <span className="micro-label num">{filtered.length} gare</span>
                </div>
            </div>

            <RaceMonthList
                races={filtered}
                today={today}
                emptyMessage="Nessuna gara trovata con questi filtri."
                hint="Prova a cambiare disciplina, categoria o a disattivare 'Solo prossime'."
            />
        </div>
    );
}
