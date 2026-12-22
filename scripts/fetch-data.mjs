/**
 * Cycling Calendar — data pipeline
 * --------------------------------
 * Fetches pro cycling calendars, Grand Tour stages/standings and CX World Cup
 * standings from public sources and writes static JSON consumed by the app.
 *
 * Sources:
 *  - FirstCycling (races.php / cyclocross.php / mountainbike.php / gravel.php)
 *    → road (WT, ProSeries, 1.1/2.1, 1.2/2.2, national champs), CX (World Cup,
 *      Superprestige, X2O Trofee + full UCI calendar), MTB (World Cup, Worlds),
 *      gravel (UCI World Series, Worlds). Men + women (g=1) where available.
 *  - Wikipedia (REST API, polite UA + delays)
 *    → Grand Tours (stages, GC/points/mountains/young/team standings),
 *      CX World Cup (calendar, results, standings), Women's World Tour.
 *  - HG Cross (hgcross.be/kalender) → HG Cross series calendar (ex Exact Cross).
 *  - PCS archive (scripts/archive/pcs-2026.json) → fallback for 2026 continental
 *    tours and women elite races.
 *
 * Run: node scripts/fetch-data.mjs   (writes public/data/*.json)
 * Scheduled daily via .github/workflows/update-data.yml
 */
import fs from 'node:fs';
import path from 'node:path';
import * as cheerio from 'cheerio';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'data');

const FC = 'https://firstcycling.com';
const WIKI = 'https://en.wikipedia.org/api/rest_v1/page/html/';
const UA_BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const UA_BOT = 'CyclingCalendarBot/1.0 (personal cycling calendar project; github.com/kiccop/Cycling-Calendar)';

const NOW = new Date();
const YEAR = NOW.getUTCFullYear();          // 2026
const NEXT_YEAR = YEAR + 1;                 // 2027
const CX_SEASON = NEXT_YEAR;                // FC cyclocross y = season end year (2027 → 2026-27)
const CX_SEASON_PREV = YEAR;                // 2026 → 2025-26
const errors = [];

/* ------------------------------------------------------------------ utils */

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchText(url, { ua = UA_BROWSER, retries = 3, timeout = 25000 } = {}) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const res = await fetch(url, {
                headers: { 'User-Agent': ua, 'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8', 'Accept-Language': 'en-US,en;q=0.9' },
                signal: AbortSignal.timeout(timeout),
                redirect: 'follow',
            });
            if (res.status === 404) return null;
            if (res.status === 429 || res.status >= 500) {
                const wait = attempt * 15000;
                console.log(`  ${res.status} on ${url} — waiting ${wait / 1000}s (attempt ${attempt})`);
                await sleep(wait);
                continue;
            }
            const text = await res.text();
            if (res.status === 403 && /just a moment/i.test(text)) {
                throw new Error('Cloudflare challenge');
            }
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return text;
        } catch (e) {
            if (attempt === retries) {
                errors.push({ url, error: String(e.message || e) });
                console.log(`  FAILED ${url}: ${e.message}`);
                return null;
            }
            await sleep(attempt * 3000);
        }
    }
    return null;
}

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');

const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };

const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** FC date cell: "20.01-25.01" | "01.02" | "06.02 – 14.02" */
function parseFcDate(txt, year, { cxSeason = false } = {}) {
    const m = txt.trim().match(/^(\d{1,2})\.(\d{1,2})(?:\s*[-–]\s*(\d{1,2})\.(\d{1,2}))?/);
    if (!m) return null;
    const d1 = +m[1], mo1 = +m[2];
    let y1 = year;
    if (cxSeason) y1 = mo1 >= 8 ? year - 1 : year; // sept–dec → season start year
    const start = iso(y1, mo1, d1);
    let end = null;
    if (m[3]) {
        const d2 = +m[3], mo2 = +m[4];
        let y2 = y1;
        if (mo2 < mo1) y2 += 1; // cross-year range
        end = iso(y2, mo2, d2);
    }
    return { start, end };
}

/** Wikipedia date: "8 May" | "17–19 January" | "19–24 January" | "28 June – 20 July" */
function parseWikiDate(txt, year) {
    const t = txt.replace(/\([^)]*\)/g, '').trim(); // drop "(2026-11-27)" etc.
    const isoMatch = txt.match(/\((\d{4}-\d{2}-\d{2})\)/);
    if (isoMatch) {
        const start = isoMatch[1];
        const r = t.match(/(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s+([A-Za-z]+)/);
        let end = null;
        if (r && r[2]) {
            const mo = MONTHS[r[3].toLowerCase()];
            if (mo) end = iso(+start.slice(0, 4), mo, +r[2]);
        }
        return { start, end };
    }
    // "28 June – 20 July" (cross month)
    const cross = t.match(/(\d{1,2})\s+([A-Za-z]+)\s*[-–]\s*(\d{1,2})\s+([A-Za-z]+)/);
    if (cross) {
        const mo1 = MONTHS[cross[2].toLowerCase()], mo2 = MONTHS[cross[4].toLowerCase()];
        if (mo1 && mo2) {
            let y2 = year; if (mo2 < mo1) y2 += 1;
            return { start: iso(year, mo1, +cross[1]), end: iso(y2, mo2, +cross[3]) };
        }
    }
    // "17–19 January" | "8 May"
    const r = t.match(/(\d{1,2})(?:\s*[-–]\s*(\d{1,2}))?\s+([A-Za-z]+)/);
    if (r) {
        const mo = MONTHS[r[3].toLowerCase()];
        if (mo) return { start: iso(year, mo, +r[1]), end: r[2] ? iso(year, mo, +r[2]) : null };
    }
    return null;
}

/* ------------------------------------------------------- country mappings */

const IOC_TO_ISO = {
    FRA: 'FR', ITA: 'IT', ESP: 'ES', BEL: 'BE', NED: 'NL', GER: 'DE', GBR: 'GB', SUI: 'CH',
    DEN: 'DK', NOR: 'NO', SWE: 'SE', AUS: 'AU', NZL: 'NZ', USA: 'US', COL: 'CO', ECU: 'EC',
    URU: 'UY', ARG: 'AR', BRA: 'BR', CAN: 'CA', MEX: 'MX', POL: 'PL', POR: 'PT', IRL: 'IE',
    AUT: 'AT', CZE: 'CZ', SVK: 'SK', SLO: 'SI', CRO: 'HR', HUN: 'HU', ROU: 'RO', BUL: 'BG',
    GRE: 'GR', TUR: 'TR', RUS: 'RU', UKR: 'UA', BLR: 'BY', EST: 'EE', LAT: 'LV', LTU: 'LT',
    FIN: 'FI', ISL: 'IS', LUX: 'LU', MON: 'MC', AND: 'AD', SMR: 'SM', VAT: 'VA', MKD: 'MK',
    ALB: 'AL', SRB: 'RS', BIH: 'BA', MNE: 'ME', KOS: 'XK', MDA: 'MD', GEO: 'GE', ARM: 'AM',
    AZE: 'AZ', KAZ: 'KZ', UZB: 'UZ', CHN: 'CN', JPN: 'JP', KOR: 'KR', PRK: 'KP', MGL: 'MN',
    THA: 'TH', VIE: 'VN', MAS: 'MY', INA: 'ID', PHI: 'PH', IND: 'IN', IRI: 'IR', IRQ: 'IQ',
    ISR: 'IL', UAE: 'AE', QAT: 'QA', KSA: 'SA', OMA: 'OM', BHR: 'BH', KUW: 'KW', JOR: 'JO',
    LBN: 'LB', SYR: 'SY', EGY: 'EG', MAR: 'MA', ALG: 'DZ', TUN: 'TN', RSA: 'ZA', NAM: 'NA',
    BOT: 'BW', ZIM: 'ZW', ZAM: 'ZM', KEN: 'KE', ETH: 'ET', ERI: 'ER', RWA: 'RW', UGA: 'UG',
    TAN: 'TZ', MOZ: 'MZ', ANG: 'AO', CMR: 'CM', CIV: 'CI', SEN: 'SN', GHA: 'GH', NGR: 'NG',
    BEN: 'BJ', BUR: 'BF', TOG: 'TG', CGO: 'CG', COD: 'CD', GAB: 'GA', MAD: 'MG', MRI: 'MU',
    SEY: 'SC', VEN: 'VE', CHI: 'CL', PER: 'PE', PAR: 'PY', BOL: 'BO', CRC: 'CR', PAN: 'PA',
    GUA: 'GT', HON: 'HN', ESA: 'SV', NCA: 'NI', CUB: 'CU', DOM: 'DO', PUR: 'PUR', JAM: 'JM',
    TRI: 'TT', BAR: 'BB', BER: 'BM', BAH: 'BS', HAI: 'HT', ARU: 'AW', CUR: 'CW', TPE: 'TW',
    HKG: 'HK', MAC: 'MO', SGP: 'SG', BRU: 'BN', CAM: 'KH', LAO: 'LA', MYA: 'MM', BAN: 'BD',
    PAK: 'PK', SRI: 'LK', NEP: 'NP', AFG: 'AF', TKM: 'TM', TJK: 'TJ', KGZ: 'KG', UZB: 'UZ',
};

const NAME_TO_ISO = {
    france: 'FR', italy: 'IT', spain: 'ES', belgium: 'BE', netherlands: 'NL', germany: 'DE',
    'great britain': 'GB', 'united kingdom': 'GB', scotland: 'GB', england: 'GB', wales: 'GB',
    'northern ireland': 'GB', switzerland: 'CH', denmark: 'DK', norway: 'NO',
    sweden: 'SE', australia: 'AU', 'new zealand': 'NZ', 'united states': 'US', usa: 'US',
    colombia: 'CO', ecuador: 'EC', uruguay: 'UY', argentina: 'AR', brazil: 'BR', canada: 'CA',
    mexico: 'MX', poland: 'PL', portugal: 'PT', ireland: 'IE', austria: 'AT', czechia: 'CZ',
    'czech republic': 'CZ', slovakia: 'SK', slovenia: 'SI', croatia: 'HR', hungary: 'HU',
    romania: 'RO', bulgaria: 'BG', greece: 'GR', turkey: 'TR', russia: 'RU', ukraine: 'UA',
    belarus: 'BY', estonia: 'EE', latvia: 'LV', lithuania: 'LT', finland: 'FI', iceland: 'IS',
    luxembourg: 'LU', monaco: 'MC', andorra: 'AD', 'san marino': 'SM', albania: 'AL',
    serbia: 'RS', 'bosnia and herzegovina': 'BA', montenegro: 'ME', kosovo: 'XK', moldova: 'MD',
    georgia: 'GE', armenia: 'AM', azerbaijan: 'AZ', kazakhstan: 'KZ', uzbekistan: 'UZ',
    china: 'CN', japan: 'JP', 'south korea': 'KR', korea: 'KR', mongolia: 'MN', thailand: 'TH',
    vietnam: 'VN', malaysia: 'MY', indonesia: 'ID', philippines: 'PH', india: 'IN', iran: 'IR',
    iraq: 'IQ', israel: 'IL', 'united arab emirates': 'AE', qatar: 'QA', 'saudi arabia': 'SA',
    oman: 'OM', bahrain: 'BH', kuwait: 'KW', jordan: 'JO', lebanon: 'LB', syria: 'SY',
    egypt: 'EG', morocco: 'MA', algeria: 'DZ', tunisia: 'TN', 'south africa': 'ZA', namibia: 'NA',
    botswana: 'BW', zimbabwe: 'ZW', zambia: 'ZM', kenya: 'KE', ethiopia: 'ET', eritrea: 'ER',
    rwanda: 'RW', uganda: 'UG', tanzania: 'TZ', mozambique: 'MZ', angola: 'AO', cameroon: 'CM',
    'ivory coast': 'CI', senegal: 'SN', ghana: 'GH', nigeria: 'NG', benin: 'BJ', 'burkina faso': 'BF',
    togo: 'TG', congo: 'CG', 'dr congo': 'CD', gabon: 'GA', madagascar: 'MG', mauritius: 'MU',
    seychelles: 'SC', venezuela: 'VE', chile: 'CL', peru: 'PE', paraguay: 'PY', bolivia: 'BO',
    'costa rica': 'CR', panama: 'PA', guatemala: 'GT', honduras: 'HN', 'el salvador': 'SV',
    nicaragua: 'NI', cuba: 'CU', 'dominican republic': 'DO', 'puerto rico': 'PR', jamaica: 'JM',
    'trinidad and tobago': 'TT', barbados: 'BB', bermuda: 'BM', bahamas: 'BS', haiti: 'HT',
    aruba: 'AW', curacao: 'CW', ' chinese taipei': 'TW', taiwan: 'TW', 'hong kong': 'HK',
    macau: 'MO', singapore: 'SG', brunei: 'BN', cambodia: 'KH', laos: 'LA', myanmar: 'MM',
    bangladesh: 'BD', pakistan: 'PK', 'sri lanka': 'LK', nepal: 'NP', afghanistan: 'AF',
    turkmenistan: 'TM', tajikistan: 'TJ', kyrgyzstan: 'KG',
};

const ISO_TO_NAME = {
    FR: 'Francia', IT: 'Italia', ES: 'Spagna', BE: 'Belgio', NL: 'Paesi Bassi', DE: 'Germania',
    GB: 'Gran Bretagna', CH: 'Svizzera', DK: 'Danimarca', NO: 'Norvegia', SE: 'Svezia',
    AU: 'Australia', NZ: 'Nuova Zelanda', US: 'Stati Uniti', CO: 'Colombia', EC: 'Ecuador',
    UY: 'Uruguay', AR: 'Argentina', BR: 'Brasile', CA: 'Canada', MX: 'Messico', PL: 'Polonia',
    PT: 'Portogallo', IE: 'Irlanda', AT: 'Austria', CZ: 'Cechia', SK: 'Slovacchia', SI: 'Slovenia',
    HR: 'Croazia', HU: 'Ungheria', RO: 'Romania', BG: 'Bulgaria', GR: 'Grecia', TR: 'Turchia',
    RU: 'Russia', UA: 'Ucraina', BY: 'Bielorussia', EE: 'Estonia', LV: 'Lettonia', LT: 'Lituania',
    FI: 'Finlandia', IS: 'Islanda', LU: 'Lussemburgo', MC: 'Monaco', AD: 'Andorra', SM: 'San Marino',
    AL: 'Albania', RS: 'Serbia', BA: 'Bosnia', ME: 'Montenegro', XK: 'Kosovo', MD: 'Moldavia',
    GE: 'Georgia', AM: 'Armenia', AZ: 'Azerbaigian', KZ: 'Kazakistan', UZ: 'Uzbekistan',
    CN: 'Cina', JP: 'Giappone', KR: 'Corea del Sud', MN: 'Mongolia', TH: 'Thailandia',
    VN: 'Vietnam', MY: 'Malesia', ID: 'Indonesia', PH: 'Filippine', IN: 'India', IR: 'Iran',
    IQ: 'Iraq', IL: 'Israele', AE: 'Emirati Arabi', QA: 'Qatar', SA: 'Arabia Saudita',
    OM: 'Oman', BH: 'Bahrain', KW: 'Kuwait', JO: 'Giordania', LB: 'Libano', SY: 'Siria',
    EG: 'Egitto', MA: 'Marocco', DZ: 'Algeria', TN: 'Tunisia', ZA: 'Sudafrica', NA: 'Namibia',
    BW: 'Botswana', ZW: 'Zimbabwe', ZM: 'Zambia', KE: 'Kenya', ET: 'Etiopia', ER: 'Eritrea',
    RW: 'Ruanda', UG: 'Uganda', TZ: 'Tanzania', MZ: 'Mozambico', AO: 'Angola', CM: 'Camerun',
    CI: "Costa d'Avorio", SN: 'Senegal', GH: 'Ghana', NG: 'Nigeria', BJ: 'Benin', BF: 'Burkina Faso',
    TG: 'Togo', CG: 'Congo', CD: 'RD Congo', GA: 'Gabon', MG: 'Madagascar', MU: 'Mauritius',
    SC: 'Seychelles', VE: 'Venezuela', CL: 'Cile', PE: 'Perù', PY: 'Paraguay', BO: 'Bolivia',
    CR: 'Costa Rica', PA: 'Panama', GT: 'Guatemala', HN: 'Honduras', SV: 'El Salvador',
    NI: 'Nicaragua', CU: 'Cuba', DO: 'Rep. Dominicana', PR: 'Porto Rico', JM: 'Giamaica',
    TT: 'Trinidad e Tobago', BB: 'Barbados', BM: 'Bermuda', BS: 'Bahamas', HT: 'Haiti',
    AW: 'Aruba', CW: 'Curaçao', TW: 'Taipei', HK: 'Hong Kong', MO: 'Macao', SG: 'Singapore',
    BN: 'Brunei', KH: 'Cambogia', LA: 'Laos', MM: 'Myanmar', BD: 'Bangladesh', PK: 'Pakistan',
    LK: 'Sri Lanka', NP: 'Nepal', AF: 'Afghanistan', TM: 'Turkmenistan', TJ: 'Tagikistan', KG: 'Kirghizistan',
};

const EUROPE = new Set(['FR', 'IT', 'ES', 'BE', 'NL', 'DE', 'GB', 'CH', 'DK', 'NO', 'SE', 'PT', 'IE', 'AT', 'CZ', 'SK', 'SI', 'HR', 'HU', 'RO', 'BG', 'GR', 'TR', 'RU', 'UA', 'BY', 'EE', 'LV', 'LT', 'FI', 'IS', 'LU', 'MC', 'AD', 'SM', 'AL', 'RS', 'BA', 'ME', 'XK', 'MD', 'GE', 'AM', 'AZ', 'PL']);
const AMERICA = new Set(['US', 'CO', 'EC', 'UY', 'AR', 'BR', 'CA', 'MX', 'VE', 'CL', 'PE', 'PY', 'BO', 'CR', 'PA', 'GT', 'HN', 'SV', 'NI', 'CU', 'DO', 'PR', 'JM', 'TT', 'BB', 'BM', 'BS', 'HT', 'AW', 'CW']);
const ASIA = new Set(['CN', 'JP', 'KR', 'MN', 'TH', 'VN', 'MY', 'ID', 'PH', 'IN', 'IR', 'IQ', 'IL', 'AE', 'QA', 'SA', 'OM', 'BH', 'KW', 'JO', 'LB', 'SY', 'KZ', 'UZ', 'TW', 'HK', 'MO', 'SG', 'BN', 'KH', 'LA', 'MM', 'BD', 'PK', 'LK', 'NP', 'AF', 'TM', 'TJ', 'KG']);
const AFRICA = new Set(['EG', 'MA', 'DZ', 'TN', 'ZA', 'NA', 'BW', 'ZW', 'ZM', 'KE', 'ET', 'ER', 'RW', 'UG', 'TZ', 'MZ', 'AO', 'CM', 'CI', 'SN', 'GH', 'NG', 'BJ', 'BF', 'TG', 'CG', 'CD', 'GA', 'MG', 'MU', 'SC']);
const OCEANIA = new Set(['AU', 'NZ']);

function continentOf(isoCode) {
    if (EUROPE.has(isoCode)) return 'Europe Tour';
    if (AMERICA.has(isoCode)) return 'America Tour';
    if (ASIA.has(isoCode)) return 'Asia Tour';
    if (AFRICA.has(isoCode)) return 'Africa Tour';
    if (OCEANIA.has(isoCode)) return 'Oceania Tour';
    return null;
}

const flagEmoji = (cc) => cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0))) : '';

/* --------------------------------------------------------- FC extraction */

/** Extract rider {name, country} from a cell containing a rider.php link. */
function fcRider($, cell) {
    const $c = $(cell);
    const a = $c.find('a[href*="rider.php"]').first();
    if (!a.length) return null;
    const surname = a.find('.surname').text().trim();
    const full = a.text().trim().replace(/\s+/g, ' ');
    let name = full;
    if (surname && full.startsWith(surname)) name = (full.slice(surname.length).trim() + ' ' + surname).trim();
    const flag = $c.find('span.flag[class*="flag-"]').first();
    let country = null;
    if (flag.length) {
        const m = (flag.attr('class') || '').match(/flag-([a-z]{2})\b/);
        if (m) country = m[1].toUpperCase();
    }
    return { name, country };
}

function fcRaceCountry($, cell) {
    const flag = $(cell).find('span.flag[class*="flag-"]').first();
    if (flag.length) {
        const m = (flag.attr('class') || '').match(/flag-([a-z]{2})\b/);
        if (m) return m[1].toUpperCase();
    }
    return null;
}

function ageFromName(name) {
    const n = norm(name);
    if (/(u23|under23|sub23|espoirs)/.test(n)) return 'u23';
    if (/(junior|jr\b|jrs)/.test(n) || /\bjr$/.test(n) || /jr\d/.test(n)) return 'junior';
    if (/(youth|cadetti|allievi|novizi)/.test(n)) return 'youth';
    return 'elite';
}

/**
 * Parse an FC calendar page (road cal-list or discipline gravel-cal tables).
 * kind: 'road' | 'cx' | 'mtb' | 'gravel'
 */
function parseFcCalendar(html, { kind, year, gender, seriesOverride = null, cxSeason = false }) {
    const $ = cheerio.load(html);
    const out = [];
    const tableSel = kind === 'road' ? 'table.cal-list' : 'table.gravel-cal';
    $(tableSel).each((_, table) => {
        $(table).find('tr').each((_, tr) => {
            const $tr = $(tr);
            const cells = $tr.find('td');
            if (!cells.length) return;
            let dateTxt, catTxt, raceCell, winnerCell, extraCat = null;
            if (kind === 'road') {
                if (cells.length < 4) return;
                dateTxt = $(cells[0]).text(); catTxt = $(cells[3]).text().trim();
                raceCell = cells[1]; winnerCell = cells[2];
            } else if (kind === 'mtb') {
                if (cells.length < 5) return;
                dateTxt = $(cells[0]).text(); catTxt = $(cells[1]).text().trim(); extraCat = $(cells[2]).text().trim();
                raceCell = cells[3]; winnerCell = cells[4];
            } else {
                if (cells.length < 4) return;
                dateTxt = $(cells[0]).text(); catTxt = $(cells[1]).text().trim();
                raceCell = cells[2]; winnerCell = cells[3];
            }
            const dates = parseFcDate(dateTxt, year, { cxSeason });
            if (!dates) return;
            const $race = $(raceCell);
            const link = $race.find('a[href*="race.php"]').first();
            if (!link.length) return;
            const name = link.text().trim().replace(/\s+/g, ' ');
            const fullName = (link.attr('title') || '').replace(/^CX\s*-\s*/i, '').trim();
            const href = link.attr('href') || '';
            const idm = href.match(/r=(\d+)/);
            const raceId = idm ? idm[1] : norm(name);
            const country = fcRaceCountry($, raceCell);
            const winner = fcRider($, winnerCell);
            const age = ageFromName(name + ' ' + fullName);
            let g = gender;
            if (kind === 'road' && g === 'men' && /\bwomen\b|\bdames\b|\bfemmes\b|\bdonne\b|\(we\)|\bwe\b|femminil|female|\bw elite\b/i.test(name + ' ' + fullName)) g = 'women';

            let series = seriesOverride;
            let category = catTxt;
            if (kind === 'road') {
                // series set by caller via seriesOverride
            } else if (kind === 'cx') {
                if (catTxt === 'CDM') series = series || 'worldcup';
                else if (catTxt === 'CM') series = 'worlds';
                else if (catTxt === 'CC') series = series || 'continental';
                else if (catTxt === 'CN') series = series || 'nationals';
                else series = series || 'other';
            } else if (kind === 'mtb') {
                if (extraCat === 'CDM') series = 'worldcup';
                else if (extraCat === 'CM') series = 'worlds';
                else if (extraCat === 'CC') series = 'continental';
                else if (extraCat === 'CN') series = 'nationals';
                else series = seriesOverride || 'other';
                category = catTxt; // discipline: XCO/XCC/DHI/XCM
            } else if (kind === 'gravel') {
                const map = { 'UCI-Gr': 'worldseries', 'WC-Gr': 'worlds', 'CC-Gr': 'continental', 'CN-Gr': 'nationals', 'GES-Gr': 'gravel-earth' };
                series = map[catTxt];
                if (!series) return; // skip non-UCI amateur gravel events
            }

            out.push({
                id: `fc-${kind}-${raceId}-${dates.start}${g === 'women' ? '-w' : ''}`,
                fcId: raceId,
                name,
                fullName: fullName && fullName !== name ? fullName : undefined,
                discipline: kind,
                series,
                category: kind === 'mtb' ? extraCat : category,
                mtbDiscipline: kind === 'mtb' ? catTxt : undefined,
                date: dates.start,
                endDate: dates.end,
                country,
                gender: g,
                age,
                winner: winner && winner.name ? winner : null,
                url: `${FC}/${href}`,
                source: 'FirstCycling',
            });
        });
    });
    return out;
}

/* ------------------------------------------------------ Wikipedia helpers */

function wikiPerson($, cell) {
    const $c = $(cell);
    let txt = $c.text().trim().replace(/\s+/g, ' ');
    txt = txt.replace(/\[\d+\]/g, '').trim();
    let country = null;
    const ioc = txt.match(/\(([A-Z]{3})\)\s*$/);
    if (ioc) { country = IOC_TO_ISO[ioc[1]] || null; txt = txt.replace(/\s*\([A-Z]{3}\)\s*$/, '').trim(); }
    if (!country) {
        const img = $c.find('.flagicon img, img[alt]').first();
        const alt = (img.attr('alt') || '').toLowerCase().trim();
        if (alt && NAME_TO_ISO[alt]) country = NAME_TO_ISO[alt];
    }
    // remove trailing "(country)" leftovers like "(SUI)" already handled; strip links artifacts
    txt = txt.replace(/\s*\([^)]*\)\s*$/, '').trim();
    return txt ? { name: txt, country } : null;
}

function wikiTablesByHeading($) {
    // Walk the document, tracking h2/h3/h4, and collect wikitables with context.
    const result = [];
    let h2 = '', h3 = '', h4 = '';
    $('body').find('h2,h3,h4,table.wikitable').each((_, el) => {
        const tag = el.tagName.toLowerCase();
        const $el = $(el);
        const text = $el.text().trim().replace(/\[edit\]/g, '');
        if (tag === 'h2') { h2 = text; h3 = ''; h4 = ''; }
        else if (tag === 'h3') { h3 = text; h4 = ''; }
        else if (tag === 'h4') { h4 = text; }
        else {
            result.push({ h2, h3, h4, $t: $el, caption: $el.find('caption').text().trim() });
        }
    });
    return result;
}

/* ------------------------------------------------------------- road (FC) */

const ROAD_CATS = [
    { t: 1, series: 'worldtour' },
    { t: 21, series: 'proseries' },
    { t: 22, series: 'continental' },
    { t: 23, series: 'continental', minor: true },
    { t: 8, series: 'nationals' },
];

async function fetchRoad() {
    const races = [];
    for (const year of [YEAR, NEXT_YEAR]) {
        for (const cat of ROAD_CATS) {
            const url = `${FC}/races.php?y=${year}&t=${cat.t}`;
            console.log(`road ${year} t=${cat.t} (${cat.series})`);
            const html = await fetchText(url);
            await sleep(1200);
            if (!html) continue;
            const parsed = parseFcCalendar(html, { kind: 'road', year, gender: 'men', seriesOverride: cat.series });
            parsed.forEach((r) => {
                r.uciTour = cat.series === 'worldtour' ? 'WorldTour' : cat.series === 'proseries' ? 'ProSeries' : continentOf(r.country);
                r.isMinor = !!cat.minor || /\.(2)$/.test(r.category || '') || /^2\.2$|^1\.2$/.test(r.category || '');
                races.push(r);
            });
            console.log(`  → ${parsed.length} races`);
        }
    }
    return races;
}

/* --------------------------------------------------------- women's road */

async function fetchWomenWt(year) {
    const title = `${year} UCI Women's World Tour`;
    console.log(`wiki: ${title}`);
    const html = await fetchText(WIKI + encodeURIComponent(title), { ua: UA_BOT });
    await sleep(6000 + Math.floor(Math.random() * 2000));
    if (!html) return [];
    const $ = cheerio.load(html);
    const out = [];
    $('table.wikitable').each((_, t) => {
        const $t = $(t);
        const headers = $t.find('tr').first().find('th').map((i, el) => $(el).text().trim()).get();
        if (!headers.includes('Race') || !headers.includes('Date')) return;
        $t.find('tr').slice(1).each((_, tr) => {
            const cells = $(tr).find('th,td');
            if (cells.length < 3) return;
            const name = $(cells[0]).text().replace(/\[\d+\]/g, '').trim();
            const dates = parseWikiDate($(cells[1]).text(), year);
            if (!name || !dates) return;
            const link = $(cells[0]).find('a[href*="wiki"], a[rel="mw:WikiLink"]').first().attr('href') || $(cells[0]).find('a').first().attr('href') || '';
            const winner = wikiPerson($, cells[2]);
            const second = cells[3] ? wikiPerson($, cells[3]) : null;
            const third = cells[4] ? wikiPerson($, cells[4]) : null;
            // race host country from the flagicon in the race cell
            let country = null;
            const alt = ($(cells[0]).find('.flagicon img').attr('alt') || '').toLowerCase().trim();
            if (alt && NAME_TO_ISO[alt]) country = NAME_TO_ISO[alt];
            out.push({
                id: `wiki-wwt-${year}-${norm(name)}`,
                name,
                discipline: 'road',
                series: 'women-wt',
                category: '2.WWT',
                date: dates.start,
                endDate: dates.end,
                country,
                uciTour: 'Women WorldTour',
                gender: 'women',
                age: 'elite',
                winner,
                podium: [winner, second, third].filter(Boolean),
                url: link.startsWith('http') ? link : `https://en.wikipedia.org/wiki/${link.replace(/^\.\//, '')}`,
                source: 'Wikipedia',
            });
        });
    });
    console.log(`  → ${out.length} races`);
    return out;
}

/* ------------------------------------------------------------ CX series */

async function fetchCx() {
    const races = [];
    const seriesByFcId = {}; // fcId → series (from cal=WC/SP/X20 fetches)
    for (const season of [CX_SEASON, CX_SEASON_PREV]) {
        for (const gender of ['men', 'women']) {
            const g = gender === 'women' ? '&g=1' : '';
            // series calendars first (to tag the full calendar)
            for (const [cal, series] of [['WC', 'worldcup'], ['SP', 'superprestige'], ['X20', 'x2o']]) {
                const url = `${FC}/cyclocross.php?y=${season}&cal=${cal}${g}`;
                console.log(`cx ${season} ${cal} ${gender}`);
                const html = await fetchText(url);
                await sleep(1200);
                if (!html) continue;
                const parsed = parseFcCalendar(html, { kind: 'cx', year: season, gender, seriesOverride: series, cxSeason: true });
                parsed.forEach((r) => {
                    seriesByFcId[`${r.fcId}-${gender}`] = series;
                    races.push(r);
                });
                console.log(`  → ${parsed.length}`);
            }
            // full UCI calendar
            const url = `${FC}/cyclocross.php?y=${season}${g}`;
            console.log(`cx ${season} ALL ${gender}`);
            const html = await fetchText(url);
            await sleep(1200);
            if (!html) continue;
            const parsed = parseFcCalendar(html, { kind: 'cx', year: season, gender, cxSeason: true });
            parsed.forEach((r) => {
                const tag = seriesByFcId[`${r.fcId}-${gender}`];
                if (tag && (!r.series || r.series === 'other' || r.series === 'continental')) r.series = tag;
                races.push(r);
            });
            console.log(`  → ${parsed.length}`);
        }
    }
    return races;
}

/* ------------------------------------------------------------- HG Cross */

async function fetchHgCross() {
    console.log('hg cross kalender');
    const html = await fetchText('https://hgcross.be/kalender/');
    if (!html) return [];
    const $ = cheerio.load(html);
    const text = $('body').text().replace(/\s+/g, ' ');
    const out = [];
    const re = /(\d{2})\.(\d{2})\.(\d{4})\s+([A-Za-zÀ-ÿ'’\- ]+?)\s+Meer info/g;
    let m;
    while ((m = re.exec(text)) !== null) {
        const date = iso(+m[3], +m[2], +m[1]);
        const city = m[4].trim();
        out.push({
            id: `hg-${date}-${norm(city)}`,
            name: `HG Cross ${city}`,
            discipline: 'cx',
            series: 'hgcross',
            category: 'C1',
            date,
            endDate: null,
            country: city.toLowerCase().includes('heerde') ? 'NL' : 'BE',
            gender: 'men',
            age: 'elite',
            winner: null,
            url: 'https://hgcross.be/kalender/',
            source: 'HG Cross',
            hgCity: city,
        });
    }
    console.log(`  → ${out.length} rounds`);
    return out;
}

/* --------------------------------------------------------------- MTB */

async function fetchMtb() {
    const races = [];
    for (const year of [YEAR, NEXT_YEAR]) {
        for (const cat of ['CDM', 'CM']) {
            for (const gender of ['men', 'women']) {
                const g = gender === 'women' ? '&g=1' : '';
                const url = `${FC}/mountainbike.php?y=${year}&cat=${cat}${g}`;
                console.log(`mtb ${year} ${cat} ${gender}`);
                const html = await fetchText(url);
                await sleep(1200);
                if (!html) continue;
                const parsed = parseFcCalendar(html, { kind: 'mtb', year, gender });
                races.push(...parsed);
                console.log(`  → ${parsed.length}`);
            }
        }
    }
    return races;
}

/* ------------------------------------------------------------- gravel */

async function fetchGravel() {
    const races = [];
    for (const year of [YEAR, NEXT_YEAR]) {
        for (const gender of ['men', 'women']) {
            const g = gender === 'women' ? '&g=1' : '';
            const url = `${FC}/gravel.php?y=${year}${g}`;
            console.log(`gravel ${year} ${gender}`);
            const html = await fetchText(url);
            await sleep(1200);
            if (!html) continue;
            const parsed = parseFcCalendar(html, { kind: 'gravel', year, gender });
            races.push(...parsed);
            console.log(`  → ${parsed.length}`);
        }
    }
    return races;
}

/* --------------------------------------------------------- Grand Tours */

const GT_DEFS = [
    {
        id: 'giro', name: "Giro d'Italia", country: 'IT', color: '#FF2D95', jersey: 'rosa',
        wiki: (y) => `${y} Giro d'Italia`,
        // English page is often the last to appear for the next season; it.wiki has the route first.
        alt: [{ lang: 'it', title: (y) => `Giro d'Italia ${y}` }],
    },
    { id: 'tour', name: 'Tour de France', country: 'FR', color: '#FFD700', jersey: 'gialla', wiki: (y) => `${y} Tour de France` },
    { id: 'vuelta', name: 'Vuelta a España', country: 'ES', color: '#FF3B30', jersey: 'rossa', wiki: (y) => `${y} Vuelta a España` },
];

const WIKI_LANGS = {
    en: 'https://en.wikipedia.org/api/rest_v1/page/html/',
    it: 'https://it.wikipedia.org/api/rest_v1/page/html/',
    de: 'https://de.wikipedia.org/api/rest_v1/page/html/',
};

async function fetchWikiHtml(lang, title) {
    const base = WIKI_LANGS[lang] || WIKI_LANGS.en;
    const html = await fetchText(base + encodeURIComponent(title), { ua: UA_BOT });
    await sleep(6000 + Math.floor(Math.random() * 2000));
    return html;
}

const STAGE_TYPES = [
    [/team time trial/i, 'ttt'], [/individual time trial|time trial/i, 'itt'],
    [/mountain/i, 'mountain'], [/hilly/i, 'hilly'], [/flat/i, 'flat'],
];

function stageType(txt) {
    for (const [re, code] of STAGE_TYPES) if (re.test(txt)) return code;
    return 'flat';
}

function parseCourse(txt, defaultCountry, $cell = null) {
    // "Nesebar (Bulgaria) to Burgas (Bulgaria)" | "Catanzaro to Cosenza" | "Rome to Rome"
    // Countries may also come from flagicon images (e.g. "Edinburgh to Carlisle" 🏴).
    const clean = txt.replace(/\[\w+\]/g, '').trim();
    let flagCountries = [];
    if ($cell) {
        flagCountries = $cell.find('.flagicon img').map((i, el) => {
            const alt = ($cell.find(el).attr('alt') || '').toLowerCase().trim();
            return NAME_TO_ISO[alt] || null;
        }).get().filter(Boolean);
    }
    const parts = clean.split(/\s+to\s+/i);
    const parseCity = (s, fallback, flagIdx) => {
        const m = s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
        if (m) {
            const cc = NAME_TO_ISO[m[2].toLowerCase().trim()] || fallback;
            return { city: m[1].trim(), country: cc };
        }
        return { city: s.trim(), country: flagCountries[flagIdx] || fallback };
    };
    if (parts.length === 2) {
        const from = parseCity(parts[0], defaultCountry, 0);
        const to = parseCity(parts[1], from.country || defaultCountry, 1);
        return { from, to };
    }
    const single = parseCity(clean, defaultCountry, 0);
    return { from: single, to: single };
}

function baseGt(def, year) {
    return {
        id: def.id, year, name: def.name, country: def.country, color: def.color, jersey: def.jersey,
        url: null, source: 'Wikipedia',
        stages: [], standings: {}, status: 'upcoming', currentStage: null,
        startDate: null, endDate: null, totalDistance: null, winner: null,
    };
}

function finalizeGt(gt, def) {
    const stageDates = gt.stages.filter((s) => !s.rest).map((s) => s.date).sort();
    if (stageDates.length) {
        gt.startDate = stageDates[0];
        gt.endDate = stageDates[stageDates.length - 1];
    }
    if (gt.startDate && gt.endDate && gt.status === 'upcoming') {
        const today = NOW.toISOString().slice(0, 10);
        if (today > gt.endDate && gt.standings.gc?.length) gt.status = 'completed';
        else if (today >= gt.startDate && today <= gt.endDate) gt.status = 'ongoing';
    }
    if (!gt.totalDistance) {
        const sum = gt.stages.reduce((a, s) => a + (s.distance || 0), 0);
        if (sum) gt.totalDistance = Math.round(sum * 10) / 10;
    }
    return gt;
}

function parseEnglishGt(html, def, year, title) {
    const $ = cheerio.load(html);
    const tables = wikiTablesByHeading($);

    const gt = baseGt(def, year);
    gt.url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;

    // --- stages table (under "Route and stages")
    const stageTable = tables.find((t) => /route and stages/i.test(t.h2) && /stage/i.test(t.caption) && t.$t.find('tr').first().text().includes('Course'));
    if (stageTable) {
        const headerTexts = stageTable.$t.find('tr').first().find('th').map((i, el) => $(el).text().trim()).get();
        const hasWinnerCol = headerTexts.some((h) => /winner/i.test(h));
        stageTable.$t.find('tr').slice(1).each((_, tr) => {
            const cells = $(tr).find('td,th');
            const texts = cells.map((i, el) => $(el).text().trim().replace(/\s+/g, ' ')).get();
            if (!texts.length) return;
            if (/^total/i.test(texts[0])) {
                const km = texts.join(' ').match(/([\d,.]+)\s*km/);
                if (km) gt.totalDistance = parseFloat(km[1].replace(/,/g, ''));
                return;
            }
            const dateTxt = texts[1] || '';
            const dates = parseWikiDate(dateTxt, year);
            if (!dates) return;
            if (/rest day/i.test(texts.join(' '))) {
                gt.stages.push({ rest: true, date: dates.start });
                return;
            }
            const n = parseInt(texts[0], 10);
            if (!Number.isFinite(n)) return;
            const course = parseCourse(texts[2] || '', def.country, $(cells[2]));
            const distM = (texts[3] || '').match(/([\d,.]+)\s*km/);
            const typeTexts = texts.slice(4, hasWinnerCol ? texts.length - 1 : texts.length);
            const type = stageType(typeTexts.join(' '));
            let winner = hasWinnerCol ? wikiPerson($, cells[cells.length - 1]) : null;
            if (winner && /^(flat|hilly|mountain|time trial|rest|individual|team)/i.test(winner.name)) winner = null;
            gt.stages.push({
                n, date: dates.start,
                from: course.from.city, to: course.to.city,
                countryFrom: course.from.country, countryTo: course.to.country,
                distance: distM ? parseFloat(distM[1].replace(/,/g, '')) : null,
                type,
                winner: winner && winner.name && !/^\d/.test(winner.name) ? winner : null,
            });
        });
    }

    // --- standings (h3 under "Classification standings")
    const wanted = { 'General classification': 'gc', 'Points classification': 'points', 'Mountains classification': 'mountains', 'Young rider classification': 'young', 'Team classification': 'team' };
    for (const [heading, key] of Object.entries(wanted)) {
        const t = tables.find((tb) => tb.h3 === heading && /classification standings/i.test(tb.h2) && tb.$t.find('tr').first().find('th').length >= 3 && !/^\s*legend/i.test(tb.$t.find('tr').first().text()));
        if (!t) continue;
        const rows = [];
        t.$t.find('tr').slice(1).each((_, tr) => {
            const cells = $(tr).find('th,td');
            if (cells.length < 3) return;
            const rank = parseInt($(cells[0]).text().trim(), 10);
            if (!Number.isFinite(rank)) return;
            if (key === 'team') {
                rows.push({ rank, team: $(cells[1]).text().replace(/\[\d+\]/g, '').trim(), time: $(cells[2]).text().trim() });
            } else {
                const rider = wikiPerson($, cells[1]);
                if (!rider) return;
                rows.push({ rank, rider: rider.name, country: rider.country, team: $(cells[2]).text().replace(/\[\d+\]/g, '').trim(), value: $(cells[3]).text().trim() });
            }
        });
        if (rows.length) gt.standings[key] = rows.slice(0, 10);
        if (key === 'gc' && rows.length) {
            gt.winner = { name: rows[0].rider, country: rows[0].country, team: rows[0].team };
            if (/final/i.test(t.caption)) gt.status = 'completed';
            else {
                const after = t.caption.match(/after stage\s*(\d+)/i);
                gt.status = 'ongoing';
                gt.currentStage = after ? +after[1] : null;
            }
        }
    }

    finalizeGt(gt, def);
    console.log(`  → ${gt.stages.filter((s) => !s.rest).length} stages, status=${gt.status}, gc=${(gt.standings.gc || []).length}`);
    return gt;
}

/* ---- Italian Wikipedia layout (it.wiki has the next Giro route before en.wiki) ---- */

const IT_MONTHS = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12 };
const DE_MONTHS = { januar: 1, februar: 2, 'märz': 3, maerz: 3, april: 4, mai: 5, juni: 6, juli: 7, august: 8, september: 9, oktober: 10, november: 11, dezember: 12 };

const CITY_ISO = { ...IOC_TO_ISO, SVN: 'SI' };

function parseLocalDate(txt, year, months) {
    const m = (txt || '').toLowerCase().match(/(\d{1,2})\.?\s+([a-zà-ÿ]+)/);
    if (!m) return null;
    const mo = months[m[2]];
    return mo ? iso(year, mo, +m[1]) : null;
}

function parseItalianRoute(txt) {
    let t = (txt || '').replace(/\[\w+\]/g, '').trim();
    let hint = null;
    if (/cron\.?\s*individuale|cronometro individuale/i.test(t)) hint = 'itt';
    else if (/cron\.?\s*(?:a\s*squadre|squadre)|cronosquadre/i.test(t)) hint = 'ttt';
    t = t.replace(/\s*\((?:cron[^)]*|cronometro[^)]*|cronosquadre[^)]*)\)/i, '').trim();
    const parts = t.split(/\s*>\s*/);
    const parseCity = (raw) => {
        let s = raw.trim();
        let country = null;
        const m = s.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
        if (m) {
            const code = m[2].trim().toUpperCase();
            if (/^[A-Z]{3}$/.test(code)) {
                country = CITY_ISO[code] || null;
                s = m[1].trim();
            } else if (/(autodromo|circuito|ippodromo|velodromo)/i.test(m[2])) {
                s = m[1].trim(); // drop venue annotations, keep climb names like "(Monte Livata)"
            }
        }
        return { city: s, country };
    };
    if (parts.length === 2) {
        const from = parseCity(parts[0]);
        const to = parseCity(parts[1]);
        if (!from.country) from.country = to.country;
        if (!to.country) to.country = from.country;
        return { from, to, hint };
    }
    const c = parseCity(t);
    return { from: c, to: c, hint };
}

function parseItalianGt($, gt, def, year) {
    const stageTable = $('table').toArray().find((t) => {
        const head = $(t).find('tr').first().text().replace(/\s+/g, ' ');
        return /Tappa/i.test(head) && /Percorso/i.test(head) && /km/i.test(head);
    });
    if (!stageTable) return false;
    $(stageTable).find('tr').slice(1).each((_, tr) => {
        const cells = $(tr).find('td,th');
        const texts = cells.map((i, el) => $(el).text().replace(/\s+/g, ' ').trim()).get();
        if (!texts.length) return;
        if (/^totale/i.test(texts[0])) {
            const clean = texts.join(' ').replace(/[^\d.,\s]/g, ' ').trim().replace(/\s/g, '');
            const val = parseFloat(clean.replace(/\./g, '').replace(',', '.'));
            if (Number.isFinite(val)) gt.totalDistance = val;
            return;
        }
        const date = parseLocalDate(texts[1], year, IT_MONTHS);
        if (!date) return;
        if (/giorno di riposo/i.test(texts.slice(1).join(' ')) && !texts[0]) {
            gt.stages.push({ rest: true, date });
            return;
        }
        const n = parseInt(texts[0], 10);
        if (!Number.isFinite(n)) return;
        const { from, to, hint } = parseItalianRoute(texts[2] || '');
        const distTxt = (texts[3] || '').replace(/\s/g, '').replace(',', '.');
        const dist = parseFloat(distTxt.replace(/[^\d.]/g, ''));
        const winner = cells.length > 4 ? wikiPerson($, cells[4]) : null;
        gt.stages.push({
            n, date,
            from: from.city, to: to.city,
            countryFrom: from.country || def.country, countryTo: to.country || def.country,
            distance: Number.isFinite(dist) ? dist : null,
            type: hint || 'flat',
            winner: winner && winner.name && !/^\d/.test(winner.name) ? winner : null,
        });
    });
    return gt.stages.length > 0;
}

/* ---- German Wikipedia has the stage "type" column (Flachetappe, Hügelige Etappe, ...) ---- */

const DE_STAGE_TYPES = [
    [/bergzeitfahren/i, 'itt'],
    [/einzelzeitfahren/i, 'itt'],
    [/mannschaftszeitfahren/i, 'ttt'],
    [/hochgebirgsetappe|bergetappe|königsetappe/i, 'mountain'],
    [/hügelige|huegelige|mittelschwere/i, 'hilly'],
    [/flachetappe|flachetappe|flach/i, 'flat'],
];

function deStageType(txt) {
    for (const [re, code] of DE_STAGE_TYPES) if (re.test(txt || '')) return code;
    return null;
}

async function enrichFromGerman(gt, year) {
    const title = gt.id === 'giro' ? `Giro d\u2019Italia ${year}` : gt.id === 'tour' ? `Tour de France ${year}` : `Vuelta a España ${year}`;
    const html = await fetchWikiHtml('de', title);
    if (!html) return;
    const $ = cheerio.load(html);
    const stageTable = $('table').toArray().find((t) => {
        const head = $(t).find('tr').first().text().replace(/\s+/g, ' ');
        return /Etappe/i.test(head) && /\(km\)/i.test(head) && /type/i.test(head);
    });
    if (!stageTable) return;
    $(stageTable).find('tr').slice(1).each((_, tr) => {
        const cells = $(tr).find('td,th');
        const texts = cells.map((i, el) => $(el).text().replace(/\s+/g, ' ').trim()).get();
        const n = parseInt(texts[0], 10);
        if (!Number.isFinite(n)) return;
        const stage = gt.stages.find((s) => s.n === n);
        if (!stage) return;
        const kind = texts.map(deStageType).find(Boolean);
        if (kind) stage.type = kind;
        const deDate = parseLocalDate(texts[1], year, DE_MONTHS);
        if (deDate) stage.date = deDate;
    });
}

/* ---- Last resort for a next-season edition without a page yet: dates from "{year} UCI World Tour" ---- */

async function fillDatesFromWorldTour(gt, def, year) {
    const title = `${year} UCI World Tour`;
    const html = await fetchWikiHtml('en', title);
    if (!html) return false;
    const $ = cheerio.load(html);
    const names = { giro: /Giro d'Italia/i, tour: /Tour de France/i, vuelta: /Vuelta a Espa[ñn]a/i };
    const re = names[def.id];
    let found = null;
    $('table').each((_, t) => {
        if (found) return;
        $(t).find('tr').each((_, tr) => {
            if (found) return;
            const cells = $(tr).find('td,th');
            if (cells.length < 2) return;
            if (!re.test($(cells[0]).text().replace(/\s+/g, ' ').trim())) return;
            const dates = parseWikiDate($(cells[1]).text().replace(/\s+/g, ' ').trim(), year);
            if (dates) found = dates;
        });
    });
    if (!found) return false;
    gt.startDate = found.start;
    gt.endDate = found.end || found.start;
    gt.status = 'upcoming';
    gt.source = 'Wikipedia';
    gt.provisional = true;
    gt.url = `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`;
    return true;
}

async function fetchGrandTour(def, year) {
    const title = def.wiki(year);
    console.log(`wiki GT: ${title}`);
    const html = await fetchWikiHtml('en', title);
    if (html) {
        const gt = parseEnglishGt(html, def, year, title);
        const hasData = gt.stages.length || Object.keys(gt.standings).length;
        if (hasData) {
            console.log(`  → ${gt.stages.filter((s) => !s.rest).length} stages, status=${gt.status}, gc=${(gt.standings.gc || []).length}`);
            return gt;
        }
    }

    // English page missing or empty (e.g. next season's Giro/Vuelta): try other-language editions.
    for (const alt of def.alt || []) {
        const altTitle = alt.title(year);
        console.log(`wiki GT (${alt.lang}): ${altTitle}`);
        const altHtml = await fetchWikiHtml(alt.lang, altTitle);
        if (!altHtml) continue;
        const $ = cheerio.load(altHtml);
        const gt = baseGt(def, year);
        gt.url = `https://${alt.lang}.wikipedia.org/wiki/${encodeURIComponent(altTitle.replace(/ /g, '_'))}`;
        let ok = false;
        if (alt.lang === 'it') ok = parseItalianGt($, gt, def, year);
        if (!ok) continue;
        await enrichFromGerman(gt, year);
        finalizeGt(gt, def);
        console.log(`  → ${gt.stages.filter((s) => !s.rest).length} stages (${alt.lang}), status=${gt.status}`);
        return gt;
    }

    // No edition page yet: keep the edition with its dates ("Percorso non ancora annunciato").
    console.log(`wiki GT dates: ${year} UCI World Tour`);
    const gt = baseGt(def, year);
    if (await fillDatesFromWorldTour(gt, def, year)) {
        console.log(`  → dates ${gt.startDate} – ${gt.endDate} (route not announced yet)`);
        return gt;
    }
    return null;
}

async function fetchGrandTours() {
    const tours = [];
    for (const def of GT_DEFS) {
        for (const year of [YEAR, NEXT_YEAR]) {
            const gt = await fetchGrandTour(def, year);
            if (gt && (gt.stages.length || gt.standings.gc || gt.startDate)) tours.push(gt);
        }
    }
    return tours;
}

/* ------------------------------------------------- CX World Cup (wiki) */

async function fetchCxWorldCup(season) {
    // season = 2027 → "2026–27 UCI Cyclo-cross World Cup"
    const label = `${season - 1}–${String(season).slice(2)}`;
    const title = `${label} UCI Cyclo-cross World Cup`;
    console.log(`wiki CX WC: ${title}`);
    const html = await fetchText(WIKI + encodeURIComponent(title), { ua: UA_BOT });
    await sleep(6000 + Math.floor(Math.random() * 2000));
    if (!html) return null;
    const $ = cheerio.load(html);
    const tables = wikiTablesByHeading($);
    const seasonStartYear = season - 1;

    const wc = { season: label, seasonEndYear: season, url: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`, source: 'Wikipedia', calendar: [], results: { men: [], women: [] }, standings: { men: [], women: [] } };

    // calendar
    const cal = tables.find((t) => /calendar/i.test(t.h2) && t.$t.find('tr').first().text().includes('Location'));
    if (cal) {
        cal.$t.find('tr').slice(1).each((_, tr) => {
            const cells = $(tr).find('td');
            if (cells.length < 4) return;
            const n = parseInt($(cells[0]).text().trim(), 10);
            const dates = parseWikiDate($(cells[1]).text(), seasonStartYear);
            if (!dates) return;
            const race = $(cells[2]).text().replace(/\[\d+\]/g, '').trim();
            const location = $(cells[3]).text().replace(/\[\d+\]/g, '').trim();
            const categories = $(cells[4]).text().trim();
            wc.calendar.push({ n: Number.isFinite(n) ? n : null, date: dates.start, race, location, categories });
        });
    }

    // results + standings per gender
    for (const [h3, gender] of [['Elite Women', 'women'], ['Elite Men', 'men']]) {
        const res = tables.find((t) => t.h3 === h3 && /race results/i.test(t.h4));
        if (res) {
            res.$t.find('tr').slice(1).each((_, tr) => {
                const cells = $(tr).find('td');
                if (cells.length < 6) return;
                const dates = parseWikiDate($(cells[0]).text(), seasonStartYear);
                const race = $(cells[1]).text().replace(/\[\d+\]/g, '').trim();
                if (!race) return;
                const distM = $(cells[2]).text().match(/([\d.]+)\s*km/);
                const winner = wikiPerson($, cells[3]);
                const second = wikiPerson($, cells[4]);
                const third = wikiPerson($, cells[5]);
                const leader = cells[6] ? wikiPerson($, cells[6]) : null;
                wc.results[gender].push({
                    date: dates ? dates.start : null, race,
                    distance: distM ? +distM[1] : null,
                    podium: [winner, second, third].filter(Boolean),
                    leader: leader && leader.name ? leader : null,
                });
            });
        }
        const stand = tables.find((t) => t.h3 === h3 && /world cup standings/i.test(t.h4) && t.$t.find('tr').length > 3);
        if (stand) {
            const headerCells = stand.$t.find('tr').first().find('th');
            const totalIdx = headerCells.length - 1;
            stand.$t.find('tr').slice(1).each((_, tr) => {
                const cells = $(tr).find('th,td');
                if (cells.length < 4) return;
                const pos = parseInt($(cells[0]).text().trim(), 10);
                if (!Number.isFinite(pos)) return;
                const rider = wikiPerson($, cells[1]);
                if (!rider) return;
                const total = parseInt($(cells[totalIdx]).text().trim(), 10);
                // round columns: positions per round (1 = win)
                let wins = 0, podiums = 0;
                for (let i = 2; i < totalIdx; i++) {
                    const v = parseInt($(cells[i]).text().trim(), 10);
                    if (v === 1) wins++;
                    if (v >= 1 && v <= 3) podiums++;
                }
                wc.standings[gender].push({ pos, rider: rider.name, country: rider.country, total: Number.isFinite(total) ? total : null, wins, podiums });
            });
        }
    }
    console.log(`  → calendar ${wc.calendar.length}, standings M${wc.standings.men.length}/W${wc.standings.women.length}`);
    return wc;
}

/* ---------------------------------------------------------- PCS archive */

function loadPcsArchive() {
    const p = path.join(__dirname, 'archive', 'pcs-2026.json');
    if (!fs.existsSync(p)) return [];
    try {
        const arr = JSON.parse(fs.readFileSync(p, 'utf8'));
        return arr.map((r) => ({
            id: `pcs-${r.id}`,
            name: r.name,
            discipline: 'road',
            series: r.uciTour === 'WorldTour' ? 'worldtour' : r.uciTour === 'ProSeries' ? 'proseries' : r.uciTour === 'Women WorldTour' ? 'women-wt' : r.uciTour === 'Women Elite' ? 'women-elite' : 'continental',
            category: r.category,
            date: r.date,
            endDate: r.endDate || null,
            country: r.countryCode || null,
            location: r.location,
            uciTour: r.uciTour,
            gender: r.isWomen ? 'women' : 'men',
            age: r.isUnder || /espoirs|u23|under\s?23/i.test(r.name) ? 'u23' : /junior|\bjr\b/i.test(r.name) ? 'junior' : 'elite',
            isMinor: !!r.isMinor,
            winner: r.winner || null,
            isItaly: !!r.isItaly,
            url: r.url || null,
            source: 'PCS (archivio)',
        }));
    } catch (e) {
        errors.push({ url: 'pcs-archive', error: String(e) });
        return [];
    }
}

/* --------------------------------------------------------------- merge */

/* Cross-language aliases for road classics (tested on normalized names,
   gender suffixes already stripped). Order matters: specific first. */
const ROAD_ALIASES = [
    [/milansanremo|milanosanremo/, 'milansanremo'],
    [/dwarsdoor|atraverslaflandre/, 'dwarsdoorvlaanderen'],
    [/^e3|e3saxo|e3prijs|binckbankclassic|harelbeke/, 'e3classic'],
    [/rondevanvlaanderen|tourofflanders|girodellefiandre|tourdesflandres/, 'rondevanvlaanderen'],
    [/wevelgem|inflandersfields/, 'gentwevelgem'],
    [/^parisroubaix/, 'parisroubaix'],
    [/liegebastogneliege|liegibastogneliegi/, 'liegebastogneliege'],
    [/lombardia/, 'lombardia'],
    [/nieuwsblad/, 'omloopnieuwsblad'],
    [/rondevanbrugge|tourofbruges/, 'tourofbruges'],
    [/flechewallonne/, 'flechewallonne'],
    [/amstelgold/, 'amstelgoldrace'],
    [/cadel|greatocean/, 'cadelevans'],
    [/tourdownunder/, 'tourdownunder'],
    [/catalunya|cataluna/, 'catalunya'],
    [/itzulia|paisvasco|basquecountry/, 'itzulia'],
    [/dauphine|auvergnerhonealpes/, 'dauphine'],
    [/tourdepologne|tourofpoland/, 'tourdepologne'],
    [/cyclassics/, 'cyclassics'],
    [/renewi|binckbanktour|enecotour/, 'renewitour'],
    [/donostia|sansebastian|klasikoa|^dssk/, 'klasikoa'],
    [/bretagneclassic|ouestfrance/, 'bretagneclassic'],
    [/quebec/, 'gpquebec'],
    [/montreal/, 'gpmontreal'],
    [/chongming/, 'chongming'],
    [/guangxi/, 'guangxi'],
    [/romandie/, 'romandie'],
    [/tourdesuisse|tourofswitzerland/, 'toursdesuisse'],
    [/eschborn|frankfurt/, 'eschbornfrankfurt'],
    [/tirreno/, 'tirrenoadriatico'],
    [/parisnice/, 'parisnice'],
    [/uaetour/, 'uaetour'],
    [/^giroditalia/, 'giroditalia'],
    [/^tourdefrance/, 'tourdefrance'],
    [/vuelta.*espana|^lavuelta$|^vuelta$/, 'vueltaespana'],
    [/stradebianche/, 'stradebianche'],
    [/binda/, 'binda'],
    [/copenhagensprint/, 'copenhagensprint'],
    [/tourofbritain/, 'tourofbritain'],
    [/lorient/, 'lorient'],
];

const GENDER_SUFFIX = /(women|donne|femmes|feminine|femenina|feminas|dames|we|welite|womenelite)$/;
const GENDER_PREFIX = /^(women|donne|femmes|womens)/;

function canonicalRoad(name) {
    let n = norm(name);
    n = n.replace(GENDER_SUFFIX, '').replace(GENDER_PREFIX, '');
    for (const [re, canon] of ROAD_ALIASES) if (re.test(n)) return canon;
    return n;
}

const AGE_MARK = /(espoirs|u23|under23|junior|jr|youth|cadetti)/;

function mergeRaces(lists) {
    const byKey = new Map();
    const priority = { 'FirstCycling': 3, 'Wikipedia': 2, 'HG Cross': 2, 'PCS (archivio)': 1 };
    const keyOf = (r) => r.discipline === 'road'
        ? `${canonicalRoad(r.name)}|${r.date}|${r.gender || 'men'}|${r.age || 'elite'}|road`
        : `${norm(r.name)}|${r.date}|${r.gender || 'men'}|${r.discipline}`;
    const enrich = (base, other) => {
        for (const f of ['winner', 'podium', 'country', 'uciTour', 'fullName', 'url', 'category', 'endDate']) {
            if (!base[f] && other[f]) base[f] = other[f];
        }
        if (!base.location || base.location === 'TBD') {
            if (other.location && other.location !== 'TBD') base.location = other.location;
        }
        if (other.series && other.series !== 'other' && (!base.series || base.series === 'other' || base.series === 'continental')) {
            base.series = other.series;
        }
    };
    for (const list of lists) {
        for (const r of list) {
            if (!r.date || !r.name) continue;
            const key = keyOf(r);
            const existing = byKey.get(key);
            if (!existing) { byKey.set(key, r); continue; }
            const keepNew = (priority[r.source] || 0) > (priority[existing.source] || 0);
            const base = keepNew ? r : existing;
            const other = keepNew ? existing : r;
            enrich(base, other);
            byKey.set(key, base);
        }
    }
    let merged = [...byKey.values()];

    // Alias pass (road only): same date/gender/age, one name's token set is a
    // subset of the other's → same race with sponsor prefixes/suffixes.
    const STOP = new Set(['de', 'van', 'het', 'der', 'den', 'la', 'le', 'les', 'di', 'del', 'della', 'of', 'the', 'a', 'an', 'il', 'lo', 'gli', 'i', 'su', 'per', 'in', 'con', 'et', 'y', 'e', 'und', 'da', 'do', 'dos', 'das', 'du', 'des', 'von', 'am', 'im', 'op', 'te', 'ten', 'ter', 'bij', 'voor', 's', 't']);
    const tokens = (s) => new Set((s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]+/g)?.filter((t) => t.length >= 3 && !STOP.has(t)) || []);
    const isSubset = (a, b) => [...a].every((t) => b.has(t));
    const groups = new Map();
    for (const r of merged) {
        if (r.discipline !== 'road') continue;
        const k = `${r.date}|${r.gender}|${r.age}`;
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
    }
    const drop = new Set();
    for (const list of groups.values()) {
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = list[i], b = list[j];
                if (drop.has(a.id) || drop.has(b.id)) continue;
                if (AGE_MARK.test(norm(a.name)) !== AGE_MARK.test(norm(b.name))) continue;
                const ta = tokens(a.name), tb = tokens(b.name);
                if (ta.size < 2 || tb.size < 2) continue;
                if (!isSubset(ta, tb) && !isSubset(tb, ta)) continue;
                const keep = (priority[a.source] || 0) >= (priority[b.source] || 0) ? a : b;
                const lose = keep === a ? b : a;
                enrich(keep, lose);
                drop.add(lose.id);
            }
        }
    }
    merged = merged.filter((r) => !drop.has(r.id));

    // Close-date pass (road only): identical canonical name, different sources,
    // start dates within 4 days → same race with a date discrepancy.
    const cgroups = new Map();
    for (const r of merged) {
        if (r.discipline !== 'road') continue;
        const k = `${canonicalRoad(r.name)}|${r.gender}|${r.age}`;
        if (!cgroups.has(k)) cgroups.set(k, []);
        cgroups.get(k).push(r);
    }
    const drop2 = new Set();
    for (const list of cgroups.values()) {
        if (list.length < 2) continue;
        list.sort((a, b) => a.date.localeCompare(b.date));
        for (let i = 0; i < list.length; i++) {
            for (let j = i + 1; j < list.length; j++) {
                const a = list[i], b = list[j];
                if (drop2.has(a.id) || drop2.has(b.id)) continue;
                if (a.source === b.source) continue;
                const gap = Math.abs((new Date(a.date) - new Date(b.date)) / 86400000);
                if (gap > 4) continue;
                const keep = (priority[a.source] || 0) >= (priority[b.source] || 0) ? a : b;
                const lose = keep === a ? b : a;
                enrich(keep, lose);
                drop2.add(lose.id);
            }
        }
    }
    return merged.filter((r) => !drop2.has(r.id));
}

function finalizeRace(r) {
    const cc = r.country || null;
    let name = r.name;
    // Nationals: "Australia ITT-JR" → "Campionati Australia (ITT)"
    if (r.series === 'nationals' && r.discipline === 'road') {
        const m = name.match(/^(.*?)\s*(RR|ITT|Criterium|Mixed Relay|Team Relay)\b/i);
        if (m) {
            const base = m[1].trim() || (cc ? ISO_TO_NAME[cc] : name);
            const type = m[2].toUpperCase() === 'CRITERIUM' ? 'Criterium' : m[2].toUpperCase();
            const cname = cc ? (ISO_TO_NAME[cc] || base) : base;
            name = `Campionati ${cname} (${type})`;
        }
    }
    const loc = r.location && r.location !== 'TBD' ? r.location : null;
    return {
        id: r.id,
        name,
        fullName: r.fullName || undefined,
        discipline: r.discipline,
        series: r.series || 'other',
        category: r.category || null,
        mtbDiscipline: r.mtbDiscipline || undefined,
        date: r.date,
        endDate: r.endDate || null,
        country: cc,
        countryName: cc ? (ISO_TO_NAME[cc] || cc) : loc,
        location: loc || (cc ? ISO_TO_NAME[cc] : null) || '—',
        uciTour: r.uciTour || (r.discipline === 'road' ? continentOf(cc) : null),
        gender: r.gender || 'men',
        age: r.age || 'elite',
        isMinor: r.isMinor ?? /^(1\.2|2\.2)$/.test(r.category || ''),
        isItaly: r.isItaly ?? cc === 'IT',
        winner: r.winner || null,
        podium: r.podium || undefined,
        tv: r.tv || defaultTv(r),
        url: r.url || null,
        source: r.source,
    };
}

function defaultTv(r) {
    const tv = [];
    const isGT = r.discipline === 'road' && /giro d|tour de france|vuelta/i.test(r.name);
    if (r.isItaly || isGT || /italian|italia/i.test(r.name)) tv.push('RAI');
    if (r.series === 'worldtour' || r.series === 'women-wt' || isGT || r.discipline === 'cx' && r.series === 'worldcup') tv.push('Eurosport', 'Discovery+');
    else if (r.discipline !== 'road') tv.push('Eurosport');
    if (!tv.length) tv.push('Eurosport');
    return [...new Set(tv)];
}

/* ---------------------------------------------------------------- main */

async function main() {
    console.log(`=== Cycling Calendar data fetch — ${NOW.toISOString()} ===`);
    fs.mkdirSync(OUT_DIR, { recursive: true });

    if (process.argv.includes('--gt-only')) {
        const tours = await fetchGrandTours();
        fs.writeFileSync(path.join(OUT_DIR, 'grand-tours.json'), JSON.stringify({ updatedAt: NOW.toISOString(), tours }));
        console.log('grand tours:', tours.map((t) => `${t.id} ${t.year} (${t.status}, ${t.stages.filter((s) => !s.rest).length} stages)`).join(', '));
        if (errors.length) console.log('errors:', errors.length, errors.slice(0, 10));
        return;
    }

    const road = await fetchRoad();
    const wwt26 = await fetchWomenWt(YEAR);
    const wwt27 = await fetchWomenWt(NEXT_YEAR);
    const cx = await fetchCx();
    const hg = await fetchHgCross();
    const mtb = await fetchMtb();
    const gravel = await fetchGravel();
    const pcs = loadPcsArchive();

    // tag HG Cross rounds onto matching FC cx races (by date + city)
    const cxAll = cx;
    for (const h of hg) {
        const match = cxAll.find((r) => r.date === h.date && r.gender === 'men' && norm(r.name).includes(norm(h.hgCity)));
        if (match) { match.series = 'hgcross'; match.hgCity = h.hgCity; }
        else cxAll.push(h);
    }

    let races = mergeRaces([road, wwt26, wwt27, cxAll, mtb, gravel, pcs]);
    races = races.map(finalizeRace).sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name));

    const tours = await fetchGrandTours();
    const wcCurrent = await fetchCxWorldCup(CX_SEASON);
    const wcPrev = await fetchCxWorldCup(CX_SEASON_PREV);

    // sanity guard: refuse to publish a near-empty dataset
    if (races.length < 100) {
        console.error(`ABORT: only ${races.length} races fetched — keeping previous data.`);
        process.exit(1);
    }

    const counts = {};
    for (const r of races) counts[r.discipline] = (counts[r.discipline] || 0) + 1;

    const meta = {
        updatedAt: NOW.toISOString(),
        season: { road: YEAR, roadNext: NEXT_YEAR, cx: `${CX_SEASON - 1}-${String(CX_SEASON).slice(2)}`, mtb: YEAR, gravel: YEAR },
        counts: { total: races.length, ...counts, grandTours: tours.length },
        sources: [
            { name: 'FirstCycling', url: 'https://firstcycling.com', usedFor: 'Calendari strada / CX / MTB / gravel' },
            { name: 'Wikipedia', url: 'https://en.wikipedia.org', usedFor: 'Grand Tours (tappe + classifiche; edizioni future da it/de wiki), CX World Cup, Women’s World Tour' },
            { name: 'HG Cross', url: 'https://hgcross.be', usedFor: 'Calendario HG Cross (ex Exact Cross)' },
            { name: 'ProCyclingStats (archivio)', url: 'https://www.procyclingstats.com', usedFor: 'Archivio 2026 continentali / donne elite' },
        ],
        errors,
    };

    fs.writeFileSync(path.join(OUT_DIR, 'races.json'), JSON.stringify(races));
    fs.writeFileSync(path.join(OUT_DIR, 'grand-tours.json'), JSON.stringify({ updatedAt: NOW.toISOString(), tours }));
    fs.writeFileSync(path.join(OUT_DIR, 'cx-worldcup.json'), JSON.stringify({ updatedAt: NOW.toISOString(), current: wcCurrent, previous: wcPrev }));
    fs.writeFileSync(path.join(OUT_DIR, 'meta.json'), JSON.stringify(meta, null, 2));

    console.log('\n=== DONE ===');
    console.log('races:', races.length, counts);
    console.log('grand tours:', tours.map((t) => `${t.id} ${t.year} (${t.status}, ${t.stages.filter((s) => !s.rest).length} stages)`).join(', '));
    console.log('cx world cup:', wcCurrent ? `${wcCurrent.season} ✓` : 'missing', wcPrev ? `| ${wcPrev.season} ✓` : '');
    if (errors.length) console.log('errors:', errors.length, errors.slice(0, 10));
}

main().catch((e) => { console.error(e); process.exit(1); });
