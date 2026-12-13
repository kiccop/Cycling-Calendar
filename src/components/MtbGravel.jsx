import React, { useMemo, useState } from 'react';
import { Mountain, Trophy } from 'lucide-react';
import { Chip, Flag, GenderToggle, SubTab, SectionHead, EmptyState, AgeBadge } from './ui';
import { RaceMonthList } from './RaceList';
import { MTB_DISCIPLINES, MTB_DISC_LABEL, SERIES_CHIPS } from '../lib/constants';
import { filterRaces, groupMtbVenues, fmtDate, fmtRange, todayISO } from '../lib/data';

const YEARS = [2026, 2027];

function VenueCard({ group, today }) {
    const dates = group.races.map((r) => r.date);
    const start = dates[0];
    const end = dates[dates.length - 1];
    return (
        <div className="venue-card">
            <div className="venue-head">
                <Flag cc={group.country} />
                <span className="venue-name">{group.venue}</span>
                <span className="venue-dates num">{fmtRange(start, end, { short: true })}</span>
            </div>
            <div className="venue-rows">
                {group.races.map((r) => (
                    <div className="venue-row" key={r.id}>
                        <span className="vr-date num">{fmtDate(r.date, { short: true })}</span>
                        <span className="vr-disc">{MTB_DISC_LABEL[r.mtbDiscipline] || r.mtbDiscipline}</span>
                        {r.winner ? (
                            <span className="vr-winner">
                                <Trophy size={12} style={{ color: 'var(--mtb)', flex: 'none' }} />
                                <Flag cc={r.winner.country} size="sm" />
                                <span className="w">{r.winner.name}</span>
                                <AgeBadge age={r.age} />
                            </span>
                        ) : (
                            <span className="vr-winner none">
                                {r.date >= today ? 'Da disputare' : '—'}
                                <AgeBadge age={r.age} />
                            </span>
                        )}
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function MtbGravel({ races, filters, today }) {
    const [tab, setTab] = useState('mtb');
    const [mtbSeries, setMtbSeries] = useState('worldcup');
    const [disc, setDisc] = useState('all');
    const [gender, setGender] = useState('men');
    const [year, setYear] = useState(2026);
    const [gravelChip, setGravelChip] = useState('major');
    const [gravelGender, setGravelGender] = useState('men');
    const [gravelYear, setGravelYear] = useState(2026);

    const mtbRaces = useMemo(() => {
        const base = races.filter((r) => r.discipline === 'mtb' && r.date.startsWith(String(year)) && r.gender === gender);
        const filtered = filterRaces(base, { discipline: 'mtb', chip: mtbSeries === 'all' ? 'all' : mtbSeries, filters, today });
        return disc === 'all' ? filtered : filtered.filter((r) => r.mtbDiscipline === disc);
    }, [races, year, gender, mtbSeries, disc, filters, today]);

    const venues = useMemo(() => (mtbSeries === 'worldcup' ? groupMtbVenues(mtbRaces) : []), [mtbRaces, mtbSeries]);

    const gravelRaces = useMemo(() => {
        const base = races.filter((r) => r.discipline === 'gravel' && r.date.startsWith(String(gravelYear)) && r.gender === gravelGender);
        return filterRaces(base, { discipline: 'gravel', chip: gravelChip, filters, today });
    }, [races, gravelYear, gravelGender, gravelChip, filters, today]);

    return (
        <div>
            <SectionHead
                title="MTB & Gravel"
                sub="Coppa del Mondo e Mondiali di mountain bike, UCI Gravel World Series e Mondiali gravel."
            />

            <div className="subtabs" style={{ marginBottom: '1.1rem' }}>
                <SubTab active={tab === 'mtb'} onClick={() => setTab('mtb')} color="var(--mtb)">
                    <Mountain size={15} /> Mountain Bike
                </SubTab>
                <SubTab active={tab === 'gravel'} onClick={() => setTab('gravel')} color="var(--gravel)">
                    <Mountain size={15} /> Gravel
                </SubTab>
            </div>

            {tab === 'mtb' ? (
                <div>
                    <div className="toolbar">
                        <div className="toolbar-row">
                            <div className="chip-row">
                                <Chip active={mtbSeries === 'worldcup'} onClick={() => setMtbSeries('worldcup')} color="var(--mtb)">Coppa del Mondo</Chip>
                                <Chip active={mtbSeries === 'worlds'} onClick={() => setMtbSeries('worlds')} color="var(--mtb)">Mondiali</Chip>
                                <Chip active={mtbSeries === 'all'} onClick={() => setMtbSeries('all')}>Tutte</Chip>
                            </div>
                            <div className="spacer" />
                            <GenderToggle value={gender} onChange={setGender} />
                            <div className="chip-row">
                                {YEARS.map((y) => <Chip key={y} active={year === y} onClick={() => setYear(y)}>{y}</Chip>)}
                            </div>
                        </div>
                        <div className="toolbar-row">
                            <div className="chip-row">
                                {MTB_DISCIPLINES.map((d) => (
                                    <Chip key={d.id} active={disc === d.id} onClick={() => setDisc(d.id)} title={d.full}>
                                        {d.label}
                                    </Chip>
                                ))}
                            </div>
                            <div className="spacer" />
                            <span className="micro-label num">{mtbRaces.length} gare</span>
                        </div>
                    </div>

                    {mtbSeries === 'worldcup' ? (
                        venues.length ? (
                            <div className="venue-grid">
                                {venues.map((v, i) => <VenueCard key={`${v.venue}-${i}`} group={v} today={today} />)}
                            </div>
                        ) : (
                            <EmptyState message="Nessuna prova di Coppa del Mondo trovata." hint="Prova a cambiare disciplina, anno o genere." />
                        )
                    ) : (
                        <RaceMonthList races={mtbRaces} today={today} emptyMessage="Nessuna gara trovata." />
                    )}
                </div>
            ) : (
                <div>
                    <div className="toolbar">
                        <div className="toolbar-row">
                            <div className="chip-row">
                                {SERIES_CHIPS.gravel.map((s) => (
                                    <Chip key={s.id} active={gravelChip === s.id} onClick={() => setGravelChip(s.id)} color={s.id === 'all' ? null : 'var(--gravel)'}>
                                        {s.label}
                                    </Chip>
                                ))}
                            </div>
                            <div className="spacer" />
                            <GenderToggle value={gravelGender} onChange={setGravelGender} />
                            <div className="chip-row">
                                {YEARS.map((y) => <Chip key={y} active={gravelYear === y} onClick={() => setGravelYear(y)}>{y}</Chip>)}
                            </div>
                        </div>
                        <div className="toolbar-row">
                            <span className="micro-label num">{gravelRaces.length} gare</span>
                        </div>
                    </div>
                    <RaceMonthList races={gravelRaces} today={today} emptyMessage="Nessuna gara gravel trovata." hint="La copertura femminile UCI gravel è ancora limitata sulle fonti pubbliche." />
                </div>
            )}
        </div>
    );
}
