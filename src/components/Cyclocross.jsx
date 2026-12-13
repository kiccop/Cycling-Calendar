import React, { useMemo, useState } from 'react';
import { Trophy, CalendarDays, MapPin, Medal } from 'lucide-react';
import { Chip, Flag, GenderToggle, SubTab, EmptyState, SectionHead, SourceLink } from './ui';
import { RaceMonthList, RaceFlatList } from './RaceList';
import { filterRaces } from '../lib/data';
import { fmtDate, fmtRange } from '../lib/data';

const CIRCUITS = [
    { id: 'worldcup', label: 'Coppa del Mondo' },
    { id: 'superprestige', label: 'Superprestige' },
    { id: 'x2o', label: 'X2O Trofee' },
    { id: 'hgcross', label: 'HG Cross' },
    { id: 'worlds', label: 'Mondiali' },
    { id: 'all', label: 'Tutte' },
];

function seasonOf(date) {
    return date >= '2026-07' ? '2026-27' : '2025-26';
}

function StandingsPanel({ standings, gender, onGender, season, url }) {
    const rows = (standings?.[gender] || []).slice(0, 10);
    return (
        <div className="panel">
            <div className="card-head">
                <h3 className="card-title"><Trophy size={15} style={{ color: 'var(--cx)' }} /> Classifica {season}</h3>
                <GenderToggle value={gender} onChange={onGender} />
            </div>
            {rows.length ? (
                <div className="leader-card" style={{ paddingTop: '0.4rem' }}>
                    {rows.map((r) => (
                        <div className="leader-row" key={r.pos}>
                            <span className="leader-pos num" style={r.pos === 1 ? { background: 'var(--cx)', color: '#1a0d00' } : undefined}>{r.pos}</span>
                            <Flag cc={r.country} size="sm" />
                            <span className="leader-name">{r.rider}</span>
                            <span className="leader-pts num">{r.total ?? '—'} pt</span>
                        </div>
                    ))}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.3rem' }}>
                        <span className="micro-label">{rows[0]?.wins ?? 0} vittorie per il leader</span>
                        <SourceLink url={url} label="Wikipedia" />
                    </div>
                </div>
            ) : (
                <EmptyState message="Classifica non disponibile per questa stagione." />
            )}
        </div>
    );
}

export default function Cyclocross({ races, cxwc, filters, today }) {
    const [season, setSeason] = useState('2026-27');
    const [circuit, setCircuit] = useState('worldcup');
    const [gender, setGender] = useState('men');

    const wc = season === '2026-27' ? cxwc?.current : cxwc?.previous;

    const seasonRaces = useMemo(() => {
        const base = races.filter((r) => r.discipline === 'cx' && seasonOf(r.date) === season);
        return filterRaces(base, { discipline: 'cx', chip: 'all', filters, today });
    }, [races, season, filters, today]);

    const circuitRaces = useMemo(() => {
        const list = circuit === 'all' ? seasonRaces : seasonRaces.filter((r) => r.series === circuit);
        return list.sort((a, b) => a.date.localeCompare(b.date));
    }, [seasonRaces, circuit]);

    const nextRound = useMemo(() => {
        if (!wc?.calendar) return null;
        return wc.calendar.find((c) => c.date >= today) || null;
    }, [wc, today]);

    const leaders = wc?.standings || { men: [], women: [] };

    return (
        <div>
            <SectionHead
                title="Ciclocross"
                sub="I grandi circuiti invernali: Coppa del Mondo, Superprestige, X2O Trofee e HG Cross."
                right={
                    <div className="chip-row">
                        <Chip active={season === '2026-27'} onClick={() => setSeason('2026-27')}>2026-27</Chip>
                        <Chip active={season === '2025-26'} onClick={() => setSeason('2025-26')}>2025-26</Chip>
                    </div>
                }
            />

            <div className="toolbar">
                <div className="toolbar-row">
                    <div className="chip-row">
                        {CIRCUITS.map((c) => (
                            <Chip key={c.id} active={circuit === c.id} onClick={() => setCircuit(c.id)} color={c.id === 'all' ? null : 'var(--cx)'}>
                                {c.label}
                            </Chip>
                        ))}
                    </div>
                    <div className="spacer" />
                    <span className="micro-label num">{circuitRaces.length} gare</span>
                </div>
            </div>

            {circuit === 'worldcup' ? (
                <div className="wc-layout">
                    <div>
                        {nextRound && (
                            <div className="panel next-round" style={{ marginBottom: '0.9rem', borderTop: '1px solid var(--border)' }}>
                                <div className="nr-date num">
                                    <div className="d">{nextRound.date.slice(8)}</div>
                                    <div className="m">{fmtDate(nextRound.date, { short: true }).split(' ')[1]}</div>
                                </div>
                                <div style={{ minWidth: 0 }}>
                                    <div className="micro-label" style={{ color: 'var(--cx)' }}>Prossima prova</div>
                                    <div style={{ fontWeight: 800, fontSize: '0.95rem' }}>{nextRound.race}</div>
                                    <div style={{ color: 'var(--text-2)', fontSize: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                        <MapPin size={12} /> {nextRound.location}
                                    </div>
                                </div>
                                <div style={{ marginLeft: 'auto' }}>
                                    <span className="badge soon">Prossimamente</span>
                                </div>
                            </div>
                        )}
                        <RaceFlatList races={circuitRaces} today={today} emptyMessage="Nessuna prova di Coppa del Mondo in calendario." />
                    </div>
                    <div className="wc-side">
                        <StandingsPanel standings={leaders} gender={gender} onGender={setGender} season={season} url={wc?.url} />
                        <div className="panel" style={{ padding: '1rem 1.2rem' }}>
                            <div className="micro-label" style={{ marginBottom: '0.5rem' }}>Leader di coppa</div>
                            {['men', 'women'].map((g) => {
                                const l = leaders[g]?.[0];
                                if (!l) return null;
                                return (
                                    <div className="leader-row" key={g} style={{ padding: '0.3rem 0' }}>
                                        <Medal size={16} style={{ color: g === 'men' ? 'var(--cx)' : '#ff8ed4', flex: 'none' }} />
                                        <Flag cc={l.country} size="sm" />
                                        <span className="leader-name">{l.rider}</span>
                                        <span className="leader-pts num">{l.total ?? '—'} pt</span>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            ) : (
                <RaceMonthList races={circuitRaces} today={today} emptyMessage="Nessuna gara trovata per questo circuito." />
            )}
        </div>
    );
}
