# Cycling Calendar 🚴

Il calendario del ciclismo professionistico mondiale — **WorldTour, Grand Tours, ciclocross, MTB e gravel** — in un'unica web app pulita e moderna.

🌐 **Live:** [cycling-calendar.vercel.app](https://cycling-calendar.vercel.app)

---

## Cosa contiene

| Sezione | Contenuto |
|---|---|
| **Oggi** | Dashboard: gare di oggi (con badge LIVE), prossimi 7 giorni, stato dei 3 Grand Tours, leader e prossima prova di Coppa del Mondo CX |
| **Calendario** | Tutte le gare (strada / CX / MTB / gravel) raggruppate per mese, con filtri per disciplina, categoria, ricerca e "solo prossime" |
| **Grand Tours** | Giro, Tour e Vuelta: **tappe** (percorso, km, tipo, vincitore) e **classifiche** (generale, punti, scalatori, giovani, squadre) che si aggiornano durante la gara |
| **Ciclocross** | I grandi circuiti: **Coppa del Mondo, Superprestige, X2O Trofee, HG Cross** (ex Exact Cross), Mondiali + classifica di Coppa del Mondo uomini/donne |
| **MTB & Gravel** | Coppa del Mondo MTB (XCO / XCC / DH / XCM) raggruppata per sede, Mondiali MTB, UCI Gravel World Series e Mondiali gravel |

Copertura: **~2.300 gare** tra stagione 2026 e 2027, uomini e donne, elite / U23 / junior.

## Fonti dati

Le fonti sono state scelte perché **pubbliche, strutturate e aggiornate** (niente API a pagamento o calendar iCal inventati):

- **[FirstCycling](https://firstcycling.com)** — calendari strada (WorldTour, ProSeries, continentali, campionati nazionali), ciclocross (con filtro per circuito `cal=WC/SP/X20`), MTB (`cat=CDM/CM`) e gravel. Donne tramite `g=1` dove disponibile.
- **[Wikipedia](https://en.wikipedia.org)** (REST API) — **Grand Tours**: tappe + classifiche complete (aggiornate dopo ogni tappa); per le edizioni future non ancora presenti su en.wiki il percorso viene preso da it.wiki (Giro) e i tipi di tappa da de.wiki, mentre le date della Vuelta arrivano dalla pagina `YYYY UCI World Tour` finché il percorso non è pubblicato. Inoltre: **Coppa del Mondo CX** (calendario, risultati e classifiche uomini/donne) e **Women's World Tour** con podi.
- **[HG Cross](https://hgcross.be)** — calendario del circuito HG Cross (ex Exact Cross).
- **ProCyclingStats (archivio)** — fallback statico per continentali 2026 e gare donne elite non coperte altrove (`scripts/archive/pcs-2026.json`).

> Nota: le pagine `race.php` / `ranking.php` di FirstCycling e ProCyclingStats sono protette da Cloudflare e non sono scrapeabili in modo affidabile; per questo si usano le pagine calendario (aperte) e Wikipedia per tappe/classifiche.

## Architettura

```
scripts/fetch-data.mjs      → scraper Node + cheerio: fetcha le fonti, normalizza,
                              deduplica (alias cross-lingua), scrive public/data/*.json
public/data/                → races.json, grand-tours.json, cx-worldcup.json, meta.json
src/                        → React 19 + Vite: legge i JSON a runtime (fetch /data/*.json)
.github/workflows/          → update-data.yml: cron giornaliero che rigenera i dati e committa
```

Il frontend è **statico**: carica i JSON da `public/data/` a runtime. Niente CORS proxy, niente iCal fragile. Quando lo scraper aggiorna i dati e il commit viene pushato, Vercel rideploya e l'app mostra i dati nuovi (badge "Dati: …" nell'header + pulsante refresh).

### Aggiornamento automatico

` .github/workflows/update-data.yml` gira **ogni giorno alle 05:00 UTC** (e on-demand via `workflow_dispatch`):

1. `npm ci`
2. `node scripts/fetch-data.mjs`
3. commit + push di `public/data/` se cambiato → Vercel rideploya.

Durante la stagione dei Grand Tours il run giornaliero recepisce risultati di tappa e classifiche GC aggiornate da Wikipedia entro ~24h.

## Sviluppo

```bash
npm install
npm run fetch-data   # genera public/data/*.json (richiede ~3-4 min, pause anti rate-limit)
node scripts/fetch-data.mjs --gt-only   # aggiorna solo public/data/grand-tours.json
npm run dev          # http://localhost:5173
npm run build        # build di produzione in dist/
npm run preview
```

Lo scraper usa pause educate (1.2s tra richieste FirstCycling, 6-8s tra richieste Wikipedia) e retry con backoff; rifiuta di pubblicare un dataset vuoto (<100 gare) per non sovrascrivere dati buoni con un fetch fallito.

## Stack

React 19 · Vite 7 · framer-motion · lucide-react · cheerio (scraper) · Inter · flagcdn (bandiere)

## Licenza

Progetto personale. I dati appartengono alle rispettive fonti (FirstCycling, Wikipedia, HG Cross, ProCyclingStats).
