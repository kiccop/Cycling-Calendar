/* Design tokens, labels and configuration shared across the app. */

export const DISCIPLINES = [
    { id: 'all', label: 'Tutte', color: 'var(--accent)' },
    { id: 'road', label: 'Strada', color: 'var(--road)' },
    { id: 'cx', label: 'Ciclocross', color: 'var(--cx)' },
    { id: 'mtb', label: 'MTB', color: 'var(--mtb)' },
    { id: 'gravel', label: 'Gravel', color: 'var(--gravel)' },
];

export const DISCIPLINE_COLOR = { road: 'var(--road)', cx: 'var(--cx)', mtb: 'var(--mtb)', gravel: 'var(--gravel)' };

export const SERIES_LABEL = {
    worldtour: 'WorldTour',
    proseries: 'ProSeries',
    continental: 'Continental',
    nationals: 'Nazionali',
    'women-wt': 'Women WorldTour',
    'women-elite': 'Donne Elite',
    worldcup: 'Coppa del Mondo',
    superprestige: 'Superprestige',
    x2o: 'X2O Trofee',
    hgcross: 'HG Cross',
    worlds: 'Mondiali',
    worldseries: 'World Series',
    'gravel-earth': 'Gravel Earth Series',
    other: 'Altre gare',
};

/* Series shown by default ("major") per discipline, and chip lists. */
export const MAJOR_SERIES = {
    road: ['worldtour', 'proseries', 'continental', 'women-wt'],
    cx: ['worldcup', 'superprestige', 'x2o', 'hgcross', 'worlds'],
    mtb: ['worldcup', 'worlds'],
    gravel: ['worldseries', 'worlds', 'gravel-earth'],
};

export const SERIES_CHIPS = {
    road: [
        { id: 'major', label: 'Principali' },
        { id: 'worldtour', label: 'WorldTour' },
        { id: 'proseries', label: 'ProSeries' },
        { id: 'continental', label: 'Continental' },
        { id: 'women', label: 'Donne' },
        { id: 'nationals', label: 'Nazionali' },
        { id: 'all', label: 'Tutte' },
    ],
    cx: [
        { id: 'major', label: 'Circuiti' },
        { id: 'worldcup', label: 'Coppa del Mondo' },
        { id: 'superprestige', label: 'Superprestige' },
        { id: 'x2o', label: 'X2O Trofee' },
        { id: 'hgcross', label: 'HG Cross' },
        { id: 'worlds', label: 'Mondiali' },
        { id: 'all', label: 'Tutte' },
    ],
    mtb: [
        { id: 'worldcup', label: 'Coppa del Mondo' },
        { id: 'worlds', label: 'Mondiali' },
        { id: 'all', label: 'Tutte' },
    ],
    gravel: [
        { id: 'major', label: 'Principali' },
        { id: 'worldseries', label: 'World Series' },
        { id: 'worlds', label: 'Mondiali' },
        { id: 'gravel-earth', label: 'Gravel Earth' },
        { id: 'all', label: 'Tutte' },
    ],
};

/* Resolve a chip id to a series array (or null = everything). */
export function seriesForChip(discipline, chip) {
    if (chip === 'all') return null;
    if (chip === 'major') return MAJOR_SERIES[discipline] || null;
    if (chip === 'women') return ['women-wt', 'women-elite'];
    return [chip];
}

export const GT_CONFIG = {
    giro: { name: "Giro d'Italia", short: 'Giro', color: '#FF2D95', jersey: 'Maglia Rosa', country: 'IT' },
    tour: { name: 'Tour de France', short: 'Tour', color: '#FFD700', jersey: 'Maglia Gialla', country: 'FR' },
    vuelta: { name: 'Vuelta a España', short: 'Vuelta', color: '#FF3B30', jersey: 'Maglia Rossa', country: 'ES' },
};

export const GT_STATUS = {
    completed: { label: 'Concluso', cls: 'done' },
    ongoing: { label: 'In corso', cls: 'live' },
    upcoming: { label: 'Al via', cls: 'soon' },
};

export const STAGE_TYPES = {
    flat: { label: 'Pianeggiante', color: '#4c8dff' },
    hilly: { label: 'Collinare', color: '#3ddc84' },
    mountain: { label: 'Montagna', color: '#ff5c5c' },
    itt: { label: 'Cronometro', color: '#b57bff' },
    ttt: { label: 'Cronosquadre', color: '#b57bff' },
};

export const MTB_DISCIPLINES = [
    { id: 'all', label: 'Tutte' },
    { id: 'XCO', label: 'XCO', full: 'Cross Country Olimpico' },
    { id: 'XCC', label: 'XCC', full: 'Short Track' },
    { id: 'DHI', label: 'DH', full: 'Discesa Libera' },
    { id: 'XCM', label: 'XCM', full: 'Marathon' },
];

export const MTB_DISC_LABEL = { XCO: 'XCO', XCC: 'XCC', DHI: 'DH', XCM: 'XCM', END: 'END' };

export const AGE_LABEL = { u23: 'U23', junior: 'JR', youth: 'YTH' };

export const DEFAULT_FILTERS = {
    women: true,
    u23: false,
    junior: false,
    minor: false,
    onlyItaly: false,
    europe: true,
    america: true,
    asia: true,
    africa: true,
    oceania: true,
};

export const CONTINENTS = [
    { key: 'europe', tour: 'Europe Tour', label: 'Europe Tour' },
    { key: 'america', tour: 'America Tour', label: 'America Tour' },
    { key: 'asia', tour: 'Asia Tour', label: 'Asia Tour' },
    { key: 'africa', tour: 'Africa Tour', label: 'Africa Tour' },
    { key: 'oceania', tour: 'Oceania Tour', label: 'Oceania Tour' },
];

/* ISO country codes → Italian names (for flags/tooltips). */
export const COUNTRY_NAME = {
    FR: 'Francia', IT: 'Italia', ES: 'Spagna', BE: 'Belgio', NL: 'Paesi Bassi', DE: 'Germania',
    GB: 'Gran Bretagna', CH: 'Svizzera', DK: 'Danimarca', NO: 'Norvegia', SE: 'Svezia',
    AU: 'Australia', NZ: 'Nuova Zelanda', US: 'Stati Uniti', CO: 'Colombia', EC: 'Ecuador',
    UY: 'Uruguay', AR: 'Argentina', BR: 'Brasile', CA: 'Canada', MX: 'Messico', PL: 'Polonia',
    PT: 'Portogallo', IE: 'Irlanda', AT: 'Austria', CZ: 'Cechia', SK: 'Slovacchia', SI: 'Slovenia',
    HR: 'Croazia', HU: 'Ungheria', RO: 'Romania', BG: 'Bulgaria', GR: 'Grecia', TR: 'Turchia',
    RU: 'Russia', UA: 'Ucraina', EE: 'Estonia', LV: 'Lettonia', LT: 'Lituania', FI: 'Finlandia',
    LU: 'Lussemburgo', RS: 'Serbia', BA: 'Bosnia', ME: 'Montenegro', XK: 'Kosovo', MD: 'Moldavia',
    GE: 'Georgia', AM: 'Armenia', AZ: 'Azerbaigian', KZ: 'Kazakistan', UZ: 'Uzbekistan',
    CN: 'Cina', JP: 'Giappone', KR: 'Corea del Sud', MN: 'Mongolia', TH: 'Thailandia',
    VN: 'Vietnam', MY: 'Malesia', ID: 'Indonesia', PH: 'Filippine', IN: 'India', IR: 'Iran',
    AE: 'Emirati Arabi', QA: 'Qatar', SA: 'Arabia Saudita', OM: 'Oman', BH: 'Bahrain',
    EG: 'Egitto', MA: 'Marocco', DZ: 'Algeria', TN: 'Tunisia', ZA: 'Sudafrica', NA: 'Namibia',
    BW: 'Botswana', ZW: 'Zimbabwe', ZM: 'Zambia', KE: 'Kenya', ET: 'Etiopia', ER: 'Eritrea',
    RW: 'Ruanda', UG: 'Uganda', TZ: 'Tanzania', CM: 'Camerun', CI: "Costa d'Avorio", SN: 'Senegal',
    GH: 'Ghana', NG: 'Nigeria', BJ: 'Benin', BF: 'Burkina Faso', CG: 'Congo', CD: 'RD Congo',
    MG: 'Madagascar', MU: 'Mauritius', VE: 'Venezuela', CL: 'Cile', PE: 'Perù', PY: 'Paraguay',
    BO: 'Bolivia', CR: 'Costa Rica', PA: 'Panama', GT: 'Guatemala', HN: 'Honduras', SV: 'El Salvador',
    NI: 'Nicaragua', CU: 'Cuba', DO: 'Rep. Dominicana', PR: 'Porto Rico', JM: 'Giamaica',
    TT: 'Trinidad e Tobago', BB: 'Barbados', BM: 'Bermuda', AW: 'Aruba', CW: 'Curaçao',
    TW: 'Taipei', HK: 'Hong Kong', SG: 'Singapore', LK: 'Sri Lanka', PK: 'Pakistan', NP: 'Nepal',
    IS: 'Islanda', MC: 'Monaco', AD: 'Andorra', SM: 'San Marino', AL: 'Albania', MK: 'Macedonia',
    BY: 'Bielorussia', IL: 'Israele', JO: 'Giordania', LB: 'Libano', SY: 'Siria', IQ: 'Iraq',
    KW: 'Kuwait', KH: 'Cambogia', LA: 'Laos', MM: 'Myanmar', BD: 'Bangladesh', AF: 'Afghanistan',
    TM: 'Turkmenistan', TJ: 'Tagikistan', KG: 'Kirghizistan', MO: 'Macao', BN: 'Brunei',
    SC: 'Seychelles', GA: 'Gabon', AO: 'Angola', MZ: 'Mozambico', TG: 'Togo', HT: 'Haiti', BS: 'Bahamas',
};
