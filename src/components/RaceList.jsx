import React from 'react';
import { ExternalLink, Trophy } from 'lucide-react';
import { Flag, Badge, AgeBadge, WomenBadge, ItaBadge, WinnerLine, TvChips, EmptyState } from './ui';
import { SERIES_LABEL, DISCIPLINE_COLOR } from '../lib/constants';
import { fmtDate, fmtRange, groupByMonth, monthLabel, isToday, isPast, raceEnd } from '../lib/data';

const MONTHS_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];

export function RaceRow({ race, today }) {
    const live = isToday(race, today);
    const past = isPast(race, today);
    const [, m, d] = race.date.split('-').map(Number);
    const color = DISCIPLINE_COLOR[race.discipline] || 'var(--accent)';
    const seriesLabel = SERIES_LABEL[race.series] || race.series;
    const hasUrl = !!race.url;

    const inner = (
        <>
            <div className="race-date num">
                <div className="d">{d}</div>
                <div className="m">{MONTHS_SHORT[m - 1]}</div>
                {race.endDate && race.endDate !== race.date && (
                    <div className="range">→ {fmtDate(race.endDate, { short: true }).replace(/ \d{4}$/, '')}</div>
                )}
            </div>
            <div className="race-bar" style={{ background: color }} />
            <div className="race-body">
                <div className="race-name-line">
                    <span className="race-name">{race.name}</span>
                    {race.category && <Badge cls="cat">{race.category}</Badge>}
                    <span className="series-tag" style={{ color }}>{seriesLabel}</span>
                    <WomenBadge gender={race.gender} />
                    <AgeBadge age={race.age} />
                    <ItaBadge race={race} />
                    {live && <span className="today-pill"><span className="dot" /> Oggi</span>}
                </div>
                <div className="race-meta">
                    <span className="loc">
                        <Flag cc={race.country} size="sm" />
                        {race.location && race.location !== '—' && race.location !== 'TBD' ? race.location : (race.countryName || '')}
                    </span>
                    {past && race.winner ? (
                        <>
                            <span className="sep">·</span>
                            <WinnerLine winner={race.winner} />
                        </>
                    ) : !past && race.tv && race.tv.length ? (
                        <>
                            <span className="sep">·</span>
                            <TvChips tv={race.tv} />
                        </>
                    ) : null}
                    {race.leader && race.leader.name && (
                        <>
                            <span className="sep">·</span>
                            <span className="winner-line">Leader: <b>{race.leader.name}</b></span>
                        </>
                    )}
                </div>
            </div>
            <div className="race-right">
                <span className="src">{race.source}</span>
                {hasUrl && <ExternalLink size={14} />}
            </div>
        </>
    );

    const cls = `race-row ${live ? 'today' : ''} ${past ? 'past' : ''}`;
    return hasUrl ? (
        <a className={cls} href={race.url} target="_blank" rel="noopener noreferrer" title={`${race.name} — apri su ${race.source}`}>
            {inner}
        </a>
    ) : (
        <div className={cls}>{inner}</div>
    );
}

export function RaceMonthList({ races, today, emptyMessage, emptyHint }) {
    if (!races.length) return <EmptyState message={emptyMessage} hint={emptyHint} />;
    const groups = groupByMonth(races);
    return (
        <div>
            {groups.map(([key, list]) => (
                <section key={key} className="month-section">
                    <div className="month-head">
                        <h2 className="month-title">{monthLabel(key)}</h2>
                        <span className="month-count num">{list.length} {list.length === 1 ? 'gara' : 'gare'}</span>
                    </div>
                    <div className="race-list">
                        {list.map((r) => <RaceRow key={r.id} race={r} today={today} />)}
                    </div>
                </section>
            ))}
        </div>
    );
}

/* Compact flat list (no month headers) for circuit panels. */
export function RaceFlatList({ races, today, emptyMessage }) {
    if (!races.length) return <EmptyState message={emptyMessage || 'Nessuna gara in calendario.'} />;
    return (
        <div className="race-list">
            {races.map((r) => <RaceRow key={r.id} race={r} today={today} />)}
        </div>
    );
}
