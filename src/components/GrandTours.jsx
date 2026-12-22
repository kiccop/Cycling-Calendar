import React, { useMemo, useState } from 'react';
import { Mountain, Timer, Users, Minus, TrendingUp, Trophy, ArrowRight, ExternalLink, CalendarDays, Route, Flag as FlagIcon } from 'lucide-react';
import { Flag, Badge, SubTab, EmptyState, SourceLink } from './ui';
import { GT_CONFIG, GT_STATUS, STAGE_TYPES } from '../lib/constants';
import { fmtDate, fmtRange, fmtUpdatedAt, toursById, sortEditions } from '../lib/data';

const TYPE_ICON = { flat: Minus, hilly: TrendingUp, mountain: Mountain, itt: Timer, ttt: Users };

const JERSEYS = [
    { key: 'gc', label: 'Generale', color: null },
    { key: 'points', label: 'Punti', color: '#3ddc84' },
    { key: 'mountains', label: 'Scalatori', color: '#ff5c5c' },
    { key: 'young', label: 'Giovani', color: '#e9edf5' },
    { key: 'team', label: 'Squadre', color: '#4c8dff' },
];

function StageRow({ stage, today, gtColor }) {
    if (stage.rest) {
        return (
            <div className="rest-row">
                <span className="line" />
                <CalendarDays size={13} /> Riposo — {fmtDate(stage.date, { short: true })}
                <span className="line" />
            </div>
        );
    }
    const isTodayStage = stage.date === today;
    const future = stage.date > today;
    const t = STAGE_TYPES[stage.type] || STAGE_TYPES.flat;
    const Icon = TYPE_ICON[stage.type] || Minus;
    return (
        <div className={`stage-row ${isTodayStage ? 'today' : ''} ${future ? 'future' : ''}`}>
            <div className="stage-n num">{stage.n}</div>
            <div className="stage-date num">{fmtDate(stage.date, { weekday: true })}</div>
            <div className="stage-route">
                <div className="cities">
                    <Flag cc={stage.countryFrom} size="sm" />
                    <span>{stage.from}</span>
                    <ArrowRight size={13} className="arrow" />
                    <Flag cc={stage.countryTo} size="sm" />
                    <span>{stage.to}</span>
                    {isTodayStage && <span className="today-pill"><span className="dot" /> Oggi</span>}
                </div>
            </div>
            <div className="stage-km num">{stage.distance ? `${stage.distance} km` : '—'}</div>
            <div className="stage-type" style={{ color: t.color }}>
                <Icon size={14} />
                <span className="t-dot" style={{ background: t.color }} />
                {t.label}
            </div>
            <div className={`stage-winner ${stage.winner ? '' : 'none'}`}>
                {stage.winner ? (
                    <>
                        <Trophy size={13} style={{ color: gtColor, flex: 'none' }} />
                        <Flag cc={stage.winner.country} size="sm" />
                        <span className="w">{stage.winner.name}</span>
                    </>
                ) : (
                    <span>{future ? 'Da disputare' : '—'}</span>
                )}
            </div>
        </div>
    );
}

function StandingsTable({ rows, jerseyKey, gtColor }) {
    const jerseyColor = jerseyKey === 'gc' ? gtColor : (JERSEYS.find((j) => j.key === jerseyKey)?.color || gtColor);
    const isTeam = jerseyKey === 'team';
    const isPoints = jerseyKey === 'points' || jerseyKey === 'mountains';
    return (
        <div className="panel standings-wrap">
            <table className="standings-table" style={{ '--jersey': jerseyColor }}>
                <thead>
                    <tr>
                        <th className="rank">#</th>
                        <th>{isTeam ? 'Squadra' : 'Corridore'}</th>
                        {!isTeam && <th>Squadra</th>}
                        <th style={{ textAlign: 'right' }}>{isPoints ? 'Punti' : 'Tempo'}</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.rank}>
                            <td className="rank">
                                <span className={`rank-badge num ${r.rank <= 3 ? 'p' + r.rank : ''}`}>{r.rank}</span>
                            </td>
                            {isTeam ? (
                                <td className="rider">{r.team}</td>
                            ) : (
                                <>
                                    <td>
                                        <span className="rider"><Flag cc={r.country} size="sm" /> {r.rider}</span>
                                    </td>
                                    <td className="team">{r.team}</td>
                                </>
                            )}
                            <td className={`value num ${r.rank > 1 && !isPoints ? 'gap' : ''}`}>{r.value}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export default function GrandTours({ tours, today, updatedAt }) {
    const byId = useMemo(() => toursById(tours), [tours]);
    const ids = Object.keys(GT_CONFIG).filter((id) => byId[id]?.length);
    const [selId, setSelId] = useState(ids[0] || 'giro');
    const [years, setYears] = useState({});
    const [subtab, setSubtab] = useState('stages');
    const [jersey, setJersey] = useState('gc');

    if (!ids.length) {
        return <EmptyState message="Dati Grand Tours non disponibili." hint="Esegui lo scraper: node scripts/fetch-data.mjs" />;
    }

    const id = ids.includes(selId) ? selId : ids[0];
    const editions = sortEditions(byId[id]);
    const year = years[id] || editions[0].year;
    const tour = editions.find((t) => t.year === year) || editions[0];
    const cfg = GT_CONFIG[id];
    const status = GT_STATUS[tour.status] || GT_STATUS.upcoming;
    const stages = tour.stages.filter((s) => !s.rest);
    const availableJerseys = JERSEYS.filter((j) => tour.standings[j.key]?.length);
    const activeJersey = availableJerseys.find((j) => j.key === jersey) ? jersey : (availableJerseys[0]?.key || 'gc');

    return (
        <div>
            <div className="gt-selector">
                {ids.map((tid) => {
                    const t = sortEditions(byId[tid])[0];
                    const c = GT_CONFIG[tid];
                    return (
                        <button
                            key={tid}
                            className={`gt-select-btn ${tid === id ? 'active' : ''}`}
                            style={{ '--gt-color': c.color }}
                            onClick={() => { setSelId(tid); setSubtab('stages'); }}
                            type="button"
                        >
                            <span className="n">{c.name}</span>
                            <span className="y">
                                {t.year} · {GT_STATUS[t.status]?.label}
                                {t.winner ? ` · ${t.winner.name}` : ''}
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="gt-hero" style={{ '--gt-color': cfg.color }}>
                <div className="gt-hero-top">
                    <div>
                        <h1 className="gt-hero-name">{cfg.name} <span className="year">{tour.year}</span></h1>
                        <div style={{ marginTop: '0.4rem', display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                            <Badge cls={status.cls}>{status.label}</Badge>
                            <span style={{ color: 'var(--text-2)', fontSize: '0.8rem' }}>
                                {fmtRange(tour.startDate, tour.endDate, { long: false })}
                            </span>
                        </div>
                    </div>
                    {editions.length > 1 && (
                        <select className="year-select" value={year} onChange={(e) => setYears({ ...years, [id]: +e.target.value })}>
                            {editions.map((t) => <option key={t.year} value={t.year}>{t.year}</option>)}
                        </select>
                    )}
                </div>

                <div className="gt-hero-meta">
                    <div className="m"><div className="v num">{stages.length || '—'}</div><div className="k">Tappe</div></div>
                    {tour.totalDistance && <div className="m"><div className="v num">{tour.totalDistance.toLocaleString('it-IT')} km</div><div className="k">Distanza totale</div></div>}
                    <div className="m"><div className="v"><Flag cc={cfg.country} size="lg" /></div><div className="k">Paese</div></div>
                    {tour.status === 'ongoing' && tour.currentStage && (
                        <div className="m"><div className="v num">Tappa {tour.currentStage}</div><div className="k">Ultima disputata</div></div>
                    )}
                </div>

                {tour.winner && tour.status === 'completed' && (
                    <div className="gt-winner-banner">
                        <div className="jersey"><Trophy size={18} /></div>
                        <div>
                            <div className="w-name"><Flag cc={tour.winner.country} size="sm" /> {tour.winner.name}</div>
                            <div className="w-team">{tour.winner.team} · Vincitore — {cfg.jersey}</div>
                        </div>
                    </div>
                )}
                {tour.status === 'ongoing' && tour.standings.gc?.[0] && (
                    <div className="gt-winner-banner">
                        <div className="jersey"><Trophy size={18} /></div>
                        <div>
                            <div className="w-name"><Flag cc={tour.standings.gc[0].country} size="sm" /> {tour.standings.gc[0].rider}</div>
                            <div className="w-team">Leader della generale dopo la tappa {tour.currentStage || '?'}</div>
                        </div>
                    </div>
                )}
                {tour.status === 'upcoming' && tour.startDate && (
                    <div className="gt-winner-banner">
                        <div className="jersey"><CalendarDays size={18} /></div>
                        <div>
                            <div className="w-name">Partenza: {fmtDate(tour.startDate, { long: true })}</div>
                            <div className="w-team">{stages[0] ? `${stages[0].from} → ${stages[0].to} · Percorso provvisorio` : 'Percorso non ancora annunciato'}</div>
                        </div>
                    </div>
                )}
            </div>

            <div className="subtabs">
                <SubTab active={subtab === 'stages'} onClick={() => setSubtab('stages')} color={cfg.color}>
                    <Route size={15} /> Tappe
                </SubTab>
                <SubTab active={subtab === 'standings'} onClick={() => setSubtab('standings')} color={cfg.color}>
                    <Trophy size={15} /> Classifiche
                </SubTab>
            </div>

            {subtab === 'stages' ? (
                tour.stages.length ? (
                    <div className="stage-list">
                        {tour.stages.map((s, i) => <StageRow key={s.rest ? `rest-${i}` : s.n} stage={s} today={today} gtColor={cfg.color} />)}
                    </div>
                ) : (
                    <EmptyState
                        message="Percorso non ancora annunciato."
                        hint={tour.startDate ? `Edizione in programma dal ${fmtDate(tour.startDate, { long: true })} al ${fmtDate(tour.endDate, { long: true })}. Le tappe appariranno appena pubblicate.` : undefined}
                    />
                )
            ) : availableJerseys.length ? (
                <div>
                    <div className="jersey-tabs">
                        {availableJerseys.map((j) => (
                            <button
                                key={j.key}
                                className={`jersey-tab ${activeJersey === j.key ? 'active' : ''}`}
                                onClick={() => setJersey(j.key)}
                                type="button"
                            >
                                <span className="j-dot" style={{ background: j.key === 'gc' ? cfg.color : j.color }} />
                                {j.label}
                            </button>
                        ))}
                    </div>
                    <StandingsTable rows={tour.standings[activeJersey]} jerseyKey={activeJersey} gtColor={cfg.color} />
                    <div className="standings-note">
                        <span>
                            {tour.status === 'completed' ? 'Classifica finale' : tour.currentStage ? `Classifica dopo la tappa ${tour.currentStage}` : 'Classifica provvisoria'}
                            {' · '}aggiornata al {fmtUpdatedAt(updatedAt)}
                        </span>
                        <SourceLink url={tour.url} label="Wikipedia" />
                    </div>
                </div>
            ) : (
                <EmptyState message="Classifiche non ancora disponibili." hint="Le classifiche appariranno dopo la prima tappa." />
            )}
        </div>
    );
}
