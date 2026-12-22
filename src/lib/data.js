/* Data loading + pure helpers shared by the views. */
import { MAJOR_SERIES, seriesForChip, DEFAULT_FILTERS } from './constants';

const FILES = ['meta', 'races', 'grand-tours', 'cx-worldcup'];

export async function loadData() {
    const results = await Promise.all(FILES.map(async (name) => {
        const res = await fetch(`/data/${name}.json`, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`Impossibile caricare ${name}.json (${res.status})`);
        return res.json();
    }));
    const [meta, races, gt, cxwc] = results;
    return { meta, races, tours: gt.tours || [], cxwc };
}

/* ---------------------------------------------------------------- dates */

export const todayISO = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function addDaysISO(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const MONTHS_SHORT = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'];
const MONTHS_LONG = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const DAYS_SHORT = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab'];

export function fmtDate(isoStr, opts = {}) {
    if (!isoStr) return '';
    const [y, m, d] = isoStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    if (opts.weekday) return `${DAYS_SHORT[date.getDay()]} ${d} ${MONTHS_SHORT[m - 1]}`;
    if (opts.long) return `${d} ${MONTHS_LONG[m - 1]} ${y}`;
    if (opts.short) return `${d} ${MONTHS_SHORT[m - 1]}`;
    return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

export function fmtRange(start, end, opts = {}) {
    if (!end || end === start) return fmtDate(start, opts);
    const [y1, m1, d1] = start.split('-').map(Number);
    const [y2, m2, d2] = end.split('-').map(Number);
    if (y1 === y2 && m1 === m2) return `${d1}–${d2} ${MONTHS_SHORT[m1 - 1]} ${y1}`;
    if (y1 === y2) return `${d1} ${MONTHS_SHORT[m1 - 1]} – ${d2} ${MONTHS_SHORT[m2 - 1]} ${y1}`;
    return `${fmtDate(start, { short: true })} ${y1} – ${fmtDate(end, { short: true })} ${y2}`;
}

export function monthKey(isoStr) { return isoStr.slice(0, 7); }

export function monthLabel(key) {
    const [y, m] = key.split('-').map(Number);
    return `${MONTHS_LONG[m - 1]} ${y}`;
}

export function fmtUpdatedAt(isoStr) {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
}

export const raceEnd = (r) => r.endDate || r.date;
export const isToday = (r, today) => r.date <= today && raceEnd(r) >= today;
export const isPast = (r, today) => raceEnd(r) < today;

/* -------------------------------------------------------------- filters */

export function loadFilters() {
    try {
        const raw = localStorage.getItem('cc_filters');
        if (raw) return { ...DEFAULT_FILTERS, ...JSON.parse(raw) };
    } catch { /* ignore */ }
    return { ...DEFAULT_FILTERS };
}

export function saveFilters(f) {
    try { localStorage.setItem('cc_filters', JSON.stringify(f)); } catch { /* ignore */ }
}

const GLOBAL_SERIES = new Set(['worldtour', 'proseries', 'women-wt', 'worldcup', 'superprestige', 'x2o', 'hgcross', 'worlds', 'worldseries', 'gravel-earth']);

const EUROPE = new Set(['FR', 'IT', 'ES', 'BE', 'NL', 'DE', 'GB', 'CH', 'DK', 'NO', 'SE', 'PT', 'IE', 'AT', 'CZ', 'SK', 'SI', 'HR', 'HU', 'RO', 'BG', 'GR', 'TR', 'RU', 'UA', 'BY', 'EE', 'LV', 'LT', 'FI', 'IS', 'LU', 'MC', 'AD', 'SM', 'AL', 'RS', 'BA', 'ME', 'XK', 'MD', 'GE', 'AM', 'AZ', 'PL', 'MK']);
const AMERICA = new Set(['US', 'CO', 'EC', 'UY', 'AR', 'BR', 'CA', 'MX', 'VE', 'CL', 'PE', 'PY', 'BO', 'CR', 'PA', 'GT', 'HN', 'SV', 'NI', 'CU', 'DO', 'PR', 'JM', 'TT', 'BB', 'BM', 'BS', 'HT', 'AW', 'CW']);
const ASIA = new Set(['CN', 'JP', 'KR', 'MN', 'TH', 'VN', 'MY', 'ID', 'PH', 'IN', 'IR', 'IQ', 'IL', 'AE', 'QA', 'SA', 'OM', 'BH', 'KW', 'JO', 'LB', 'SY', 'KZ', 'UZ', 'TW', 'HK', 'MO', 'SG', 'BN', 'KH', 'LA', 'MM', 'BD', 'PK', 'LK', 'NP', 'AF', 'TM', 'TJ', 'KG']);
const AFRICA = new Set(['EG', 'MA', 'DZ', 'TN', 'ZA', 'NA', 'BW', 'ZW', 'ZM', 'KE', 'ET', 'ER', 'RW', 'UG', 'TZ', 'MZ', 'AO', 'CM', 'CI', 'SN', 'GH', 'NG', 'BJ', 'BF', 'TG', 'CG', 'CD', 'GA', 'MG', 'MU', 'SC']);
const OCEANIA = new Set(['AU', 'NZ']);

export function continentOf(r) {
    if (r.uciTour && r.uciTour !== 'WorldTour' && r.uciTour !== 'ProSeries' && r.uciTour !== 'Women WorldTour') return r.uciTour;
    const cc = r.country;
    if (EUROPE.has(cc)) return 'Europe Tour';
    if (AMERICA.has(cc)) return 'America Tour';
    if (ASIA.has(cc)) return 'Asia Tour';
    if (AFRICA.has(cc)) return 'Africa Tour';
    if (OCEANIA.has(cc)) return 'Oceania Tour';
    return null;
}

const normSearch = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

export function filterRaces(races, { discipline = 'all', chip = 'major', search = '', filters = DEFAULT_FILTERS, upcomingOnly = false, today = todayISO() } = {}) {
    const series = discipline === 'all' ? null : seriesForChip(discipline, chip);
    const q = normSearch(search.trim());
    const contToggles = { 'Europe Tour': filters.europe, 'America Tour': filters.america, 'Asia Tour': filters.asia, 'Africa Tour': filters.africa, 'Oceania Tour': filters.oceania };

    return races.filter((r) => {
        if (discipline !== 'all' && r.discipline !== discipline) return false;
        if (series && !series.includes(r.series)) return false;
        if (!filters.women && r.gender === 'women') return false;
        if (!filters.u23 && r.age === 'u23') return false;
        if (!filters.junior && (r.age === 'junior' || r.age === 'youth')) return false;
        if (!filters.minor && r.isMinor) return false;
        if (filters.onlyItaly && !r.isItaly && r.country !== 'IT') return false;
        if (!GLOBAL_SERIES.has(r.series)) {
            const cont = continentOf(r);
            if (cont && contToggles[cont] === false) return false;
        }
        if (upcomingOnly && raceEnd(r) < today) return false;
        if (q) {
            const hay = normSearch(`${r.name} ${r.fullName || ''} ${r.location || ''} ${r.countryName || ''}`);
            if (!hay.includes(q)) return false;
        }
        return true;
    });
}

export function groupByMonth(races) {
    const groups = new Map();
    for (const r of races) {
        const k = monthKey(r.date);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
    }
    return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
}

/* Dashboard: major races only, across disciplines. */
export function isMajor(r) {
    const set = MAJOR_SERIES[r.discipline];
    return set ? set.includes(r.series) : false;
}

export function majorRaces(races, filters) {
    return races.filter((r) => {
        if (!isMajor(r)) return false;
        if (!filters.women && r.gender === 'women') return false;
        if (!filters.u23 && r.age === 'u23') return false;
        if (!filters.junior && (r.age === 'junior' || r.age === 'youth')) return false;
        if (!filters.minor && r.isMinor) return false;
        if (filters.onlyItaly && !r.isItaly && r.country !== 'IT') return false;
        return true;
    });
}

/* Most relevant edition of a GT: ongoing > next upcoming > latest completed. */
export function gtRelevance(t) {
    if (t.status === 'ongoing') return 0;
    if (t.status === 'upcoming') return 1;
    return 2;
}

export function sortEditions(list) {
    return [...list].sort((a, b) => {
        const ra = gtRelevance(a), rb = gtRelevance(b);
        if (ra !== rb) return ra - rb;
        if (ra === 2) return (b.endDate || '').localeCompare(a.endDate || '');
        return (a.startDate || '').localeCompare(b.startDate || '');
    });
}

export function featuredTour(list) {
    return sortEditions(list)[0];
}

/* ------------------------------------------------------------ grand tours */

export function toursById(tours) {
    const map = {};
    for (const t of tours) {
        (map[t.id] = map[t.id] || []).push(t);
    }
    for (const id in map) map[id].sort((a, b) => b.year - a.year);
    return map;
}

export function gtProgress(tour, today) {
    if (!tour) return null;
    const stages = tour.stages.filter((s) => !s.rest);
    const done = stages.filter((s) => s.date < today || (s.date === today && s.winner)).length;
    return { done, total: stages.length };
}

/* --------------------------------------------------------- CX world cup */

/* Attach Wikipedia results (podium, leader, location) to FC world cup races by date+gender. */
export function enrichCxWorldCup(races, cxwc) {
    if (!cxwc) return races;
    const seasons = [cxwc.current, cxwc.previous].filter(Boolean);
    const byDateGender = new Map();
    for (const s of seasons) {
        for (const gender of ['men', 'women']) {
            for (const res of s.results[gender] || []) {
                if (res.date) byDateGender.set(`${res.date}|${gender}`, { ...res, season: s.season });
            }
        }
    }
    const calByDate = new Map();
    for (const s of seasons) for (const c of s.calendar || []) calByDate.set(c.date, c);
    return races.map((r) => {
        if (r.discipline !== 'cx' || r.series !== 'worldcup') return r;
        const res = byDateGender.get(`${r.date}|${r.gender}`);
        const cal = calByDate.get(r.date);
        if (!res && !cal) return r;
        return {
            ...r,
            podium: res ? res.podium : r.podium,
            winner: res && res.podium && res.podium[0] ? res.podium[0] : r.winner,
            leader: res ? res.leader : undefined,
            location: cal ? cal.location : r.location,
            wikiRace: cal ? cal.race : undefined,
        };
    });
}

/* ------------------------------------------------------------- MTB venues */

const VENUE_SUFFIX = /\s*(U23|JR|Jr|Junior|Youth|Women|WE|Donne)\s*$/;

export function venueBase(name) {
    let n = name.replace(VENUE_SUFFIX, '').trim();
    n = n.replace(/\s+(I|II|III|IV|V|1|2|3)$/, '').trim();
    return n;
}

export function groupMtbVenues(races) {
    const groups = new Map();
    for (const r of races) {
        const base = venueBase(r.name);
        const key = `${base}|${r.country || ''}`;
        if (!groups.has(key)) groups.set(key, { venue: base, country: r.country, races: [] });
        groups.get(key).races.push(r);
    }
    const out = [];
    for (const g of groups.values()) {
        g.races.sort((a, b) => a.date.localeCompare(b.date));
        // split visits far apart in time
        let chunk = [g.races[0]];
        for (let i = 1; i < g.races.length; i++) {
            const prev = chunk[chunk.length - 1];
            const gap = (new Date(g.races[i].date) - new Date(prev.date)) / 86400000;
            if (gap > 10) { out.push({ ...g, races: chunk }); chunk = []; }
            chunk.push(g.races[i]);
        }
        out.push({ ...g, races: chunk });
    }
    out.sort((a, b) => a.races[0].date.localeCompare(b.races[0].date));
    return out;
}
