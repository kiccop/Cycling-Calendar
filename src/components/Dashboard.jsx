import React, { useMemo } from 'react';
import { CalendarDays, Trophy, ArrowRight, MapPin, Flame, Bike, Mountain, Zap } from 'lucide-react';
import { Flag, Badge, EmptyState, WinnerLine } from './ui';
import { RaceRow } from './RaceList';
import { GT_CONFIG, GT_STATUS, SERIES_LABEL, DISCIPLINE_COLOR } from '../lib/constants';
import { majorRaces, isToday, fmtDate, fmtRange, addDaysISO, toursById, featuredTour } from '../lib/data';

function GtCard({ tour, onClick }) {
    const cfg = GT_CONFIG[tour.id];
    const status = GT_STATUS[tour.status] || GT_STATUS.upcoming;
    return (
        <button className="gt-card" style={{ '--gt-color': cfg.color }} onClick={onClick} type="button">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '0.5rem' }}>
                <span className="gt-name">{cfg.name}</span>
                <span className="gt-year num">{tour.year}</span>
            </div>
            <div className="gt-dates num">{fmtRange(tour.startDate, tour.endDate, { short: true })}</div>
            <div style={{ marginTop: '0.5rem' }}>
                <Badge cls={status.cls}>{status.label}</Badge>
            </div>
            {tour.winner && tour.status === 'completed' && (
                <div className="gt-winner">
                    <Trophy size={14} />
                    <Flag cc={tour.winner.country} size="sm" />
                    {tour.winner.name}
                </div>
            )}
            {tour.status === 'ongoing' && tour.standings?.gc?.[0] && (
                <div className="gt-winner">
                    <Trophy size={14} />
                    <Flag cc={tour.standings.gc[0].country} size="sm" />
                    {tour.standings.gc[0].rider}
                </div>
            )}
            {tour.status === 'upcoming' && (
                <div className="gt-winner" style={{ color: 'var(--text-2)' }}>
                    <CalendarDays size={14} />
                    {fmtDate(tour.startDate, { long: true })}
                </div>
            )}
        </button>
    );
}

export default function Dashboard({ races, tours, cxwc, filters, today, onNavigate }) {
    const major = useMemo(() => majorRaces(races, filters), [races, filters]);

    const todays = useMemo(() => major.filter((r) => isToday(r, today)), [major, today]);
    const next7 = useMemo(() => {
        const limit = addDaysISO(7);
        return major.filter((r) => r.date > today && r.date <= limit).slice(0, 10);
    }, [major, today]);
    const nextRace = useMemo(() => major.find((r) => r.date > today), [major, today]);

    const byId = useMemo(() => toursById(tours), [tours]);
    const featured = ['giro', 'tour', 'vuelta'].map((id) => {
        const list = byId[id];
        if (!list?.length) return null;
        return featuredTour(list);
    }).filter(Boolean);

    const wc = cxwc?.current;
    const nextRound = wc?.calendar?.find((c) => c.date >= today);
    const leaders = wc?.standings || {};

    const stats = useMemo(() => ({
        total: races.length,
        wt: races.filter((r) => r.series === 'worldtour').length,
        cx: races.filter((r) => r.discipline === 'cx' && ['worldcup', 'superprestige', 'x2o', 'hgcross'].includes(r.series)).length,
        mtb: races.filter((r) => r.discipline === 'mtb' && r.series === 'worldcup').length,
    }), [races]);

    const todayLabel = new Date().toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    return (
        <div>
            <div className="dash-hero">
                <div>
                    <div className="dash-date">{todayLabel}</div>
                    <div className="dash-date-sub">
                        {todays.length
                            ? `${todays.length} ${todays.length === 1 ? 'gara in programma oggi' : 'gare in programma oggi'} nel ciclismo pro mondiale`
                            : nextRace
                                ? `Nessuna gara oggi — prossima: ${nextRace.name}, ${fmtDate(nextRace.date, { long: true })}`
                                : 'Nessuna gara in calendario oggi'}
                    </div>
                </div>
                <div className="dash-stats">
                    <div className="dash-stat"><div className="v num">{stats.total}</div><div className="k">Gare totali</div></div>
                    <div className="dash-stat"><div className="v num">{stats.wt}</div><div className="k">WorldTour</div></div>
                    <div className="dash-stat"><div className="v num">{stats.cx}</div><div className="k">CX circuiti</div></div>
                    <div className="dash-stat"><div className="v num">{stats.mtb}</div><div className="k">MTB World Cup</div></div>
                </div>
            </div>

            <div className="dash-grid">
                <div className="dash-col">
                    <section className="panel">
                        <div className="card-head">
                            <h2 className="card-title"><Flame size={16} style={{ color: 'var(--live)' }} /> Oggi in gara</h2>
                            <button className="card-link" onClick={() => onNavigate('calendar')} type="button">Calendario <ArrowRight size={13} /></button>
                        </div>
                        <div style={{ padding: '0.4rem 1.2rem 1.2rem' }}>
                            {todays.length ? (
                                <div className="race-list">
                                    {todays.map((r) => <RaceRow key={r.id} race={r} today={today} />)}
                                </div>
                            ) : (
                                <EmptyState
                                    icon={Bike}
                                    message="Oggi nessuna gara professionistica in programma."
                                    hint={nextRace ? `Si riparte con ${nextRace.name} (${fmtDate(nextRace.date, { long: true })}).` : undefined}
                                />
                            )}
                        </div>
                    </section>

                    <section className="panel">
                        <div className="card-head">
                            <h2 className="card-title"><CalendarDays size={16} style={{ color: 'var(--accent)' }} /> Prossimi 7 giorni</h2>
                            <button className="card-link" onClick={() => onNavigate('calendar')} type="button">Vedi tutti <ArrowRight size={13} /></button>
                        </div>
                        <div style={{ padding: '0.4rem 1.2rem 1.2rem' }}>
                            {next7.length ? (
                                <div className="race-list">
                                    {next7.map((r) => <RaceRow key={r.id} race={r} today={today} />)}
                                </div>
                            ) : (
                                <EmptyState message="Nessuna gara principale nei prossimi 7 giorni." hint="Controlla il calendario completo per tutte le categorie." />
                            )}
                        </div>
                    </section>
                </div>

                <div className="dash-col">
                    <section>
                        <div className="micro-label" style={{ margin: '0 0 0.6rem 0.2rem' }}>Grand Tours</div>
                        <div className="gt-cards" style={{ gridTemplateColumns: '1fr' }}>
                            {featured.map((t) => <GtCard key={`${t.id}-${t.year}`} tour={t} onClick={() => onNavigate('gt')} />)}
                        </div>
                    </section>

                    {wc && (
                        <section className="panel">
                            <div className="card-head">
                                <h2 className="card-title"><Zap size={16} style={{ color: 'var(--cx)' }} /> CX World Cup {wc.season}</h2>
                                <button className="card-link" onClick={() => onNavigate('cx')} type="button">Circuiti <ArrowRight size={13} /></button>
                            </div>
                            {nextRound && (
                                <div className="next-round">
                                    <div className="nr-date num">
                                        <div className="d">{nextRound.date.slice(8)}</div>
                                        <div className="m">{fmtDate(nextRound.date, { short: true }).split(' ')[1]}</div>
                                    </div>
                                    <div style={{ minWidth: 0 }}>
                                        <div className="micro-label" style={{ color: 'var(--cx)' }}>Prossima prova</div>
                                        <div style={{ fontWeight: 800, fontSize: '0.9rem' }}>{nextRound.race}</div>
                                        <div style={{ color: 'var(--text-2)', fontSize: '0.72rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                            <MapPin size={11} /> {nextRound.location}
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div className="leader-card">
                                {['men', 'women'].map((g) => {
                                    const l = leaders[g]?.[0];
                                    if (!l) return null;
                                    return (
                                        <div className="leader-row" key={g}>
                                            <span className="leader-pos" style={{ background: g === 'men' ? 'var(--cx)' : 'rgba(255,110,199,0.2)', color: g === 'men' ? '#1a0d00' : '#ff8ed4' }}>1</span>
                                            <Flag cc={l.country} size="sm" />
                                            <span className="leader-name">{l.rider}</span>
                                            <span className="leader-pts num">{l.total ?? '—'} pt</span>
                                        </div>
                                    );
                                })}
                                <div className="micro-label">Leader di coppa · uomini / donne</div>
                            </div>
                        </section>
                    )}

                    <section className="panel" style={{ padding: '1rem 1.2rem' }}>
                        <div className="micro-label" style={{ marginBottom: '0.6rem' }}>Esplora</div>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                            <button className="btn ghost" style={{ justifyContent: 'flex-start' }} onClick={() => onNavigate('gt')} type="button">
                                <Trophy size={15} style={{ color: 'var(--tour)' }} /> Grand Tours — tappe e classifiche
                            </button>
                            <button className="btn ghost" style={{ justifyContent: 'flex-start' }} onClick={() => onNavigate('cx')} type="button">
                                <Zap size={15} style={{ color: 'var(--cx)' }} /> Ciclocross — tutti i circuiti
                            </button>
                            <button className="btn ghost" style={{ justifyContent: 'flex-start' }} onClick={() => onNavigate('mtb')} type="button">
                                <Mountain size={15} style={{ color: 'var(--mtb)' }} /> MTB & Gravel — World Cup e Mondiali
                            </button>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}
