import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Settings as SettingsIcon, RefreshCw, CalendarDays, Trophy, Zap, Mountain, Flame, Bike, AlertTriangle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import Dashboard from './components/Dashboard';
import CalendarView from './components/CalendarView';
import GrandTours from './components/GrandTours';
import Cyclocross from './components/Cyclocross';
import MtbGravel from './components/MtbGravel';
import Settings from './components/Settings';
import { SkeletonList } from './components/ui';
import { loadData, loadFilters, saveFilters, enrichCxWorldCup, todayISO, fmtUpdatedAt } from './lib/data';

const SECTIONS = [
    { id: 'today', label: 'Oggi', icon: Flame },
    { id: 'calendar', label: 'Calendario', icon: CalendarDays },
    { id: 'gt', label: 'Grand Tours', icon: Trophy },
    { id: 'cx', label: 'Ciclocross', icon: Zap },
    { id: 'mtb', label: 'MTB & Gravel', icon: Mountain },
];

export default function App() {
    const [section, setSection] = useState('today');
    const [data, setData] = useState(null);
    const [loadState, setLoadState] = useState('loading'); // loading | ready | error
    const [errorMsg, setErrorMsg] = useState('');
    const [refreshing, setRefreshing] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [filters, setFilters] = useState(loadFilters);

    const today = todayISO();

    const load = useCallback(async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoadState('loading');
        try {
            const d = await loadData();
            setData(d);
            setLoadState('ready');
            setErrorMsg('');
        } catch (e) {
            setErrorMsg(String(e.message || e));
            setLoadState((prev) => (prev === 'ready' ? 'ready' : 'error'));
        } finally {
            setRefreshing(false);
        }
    }, []);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { saveFilters(filters); }, [filters]);
    useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' }); }, [section]);

    const races = useMemo(() => (data ? enrichCxWorldCup(data.races, data.cxwc) : []), [data]);

    const navigate = useCallback((s) => setSection(s), []);

    const stale = useMemo(() => {
        if (!data?.meta?.updatedAt) return false;
        return Date.now() - new Date(data.meta.updatedAt).getTime() > 36 * 3600 * 1000;
    }, [data]);

    return (
        <div className="app">
            <header className="header">
                <div className="brand">
                    <div className="brand-mark"><Bike size={20} strokeWidth={2.4} /></div>
                    <div>
                        <div className="brand-name">Cycling<span>Calendar</span></div>
                        <div className="brand-sub">Il calendario del ciclismo pro</div>
                    </div>
                </div>
                <div className="header-actions">
                    {data?.meta && (
                        <div className={`freshness ${stale ? 'stale' : ''}`} title={`Ultimo aggiornamento dati: ${fmtUpdatedAt(data.meta.updatedAt)}`}>
                            <span className="dot" />
                            <span className="f-text">Dati: {fmtUpdatedAt(data.meta.updatedAt)}</span>
                        </div>
                    )}
                    <button
                        className={`icon-btn ${refreshing ? 'spinning' : ''}`}
                        onClick={() => load(true)}
                        disabled={refreshing || loadState === 'loading'}
                        title="Ricarica i dati"
                        type="button"
                    >
                        <RefreshCw size={17} />
                    </button>
                    <button className="icon-btn" onClick={() => setShowSettings(true)} title="Impostazioni e filtri" type="button">
                        <SettingsIcon size={17} />
                    </button>
                </div>
            </header>

            <nav className="nav">
                {SECTIONS.map((s) => (
                    <button
                        key={s.id}
                        className={`nav-tab ${section === s.id ? 'active' : ''}`}
                        onClick={() => setSection(s.id)}
                        type="button"
                    >
                        <s.icon size={17} />
                        <span className="nav-label">{s.label}</span>
                    </button>
                ))}
            </nav>

            <main className="main">
                {loadState === 'loading' && (
                    <div>
                        <div className="skeleton" style={{ height: 92, marginBottom: '1.25rem' }} />
                        <SkeletonList rows={7} />
                    </div>
                )}

                {loadState === 'error' && (
                    <div className="error-box">
                        <AlertTriangle size={36} style={{ color: 'var(--accent)' }} />
                        <div>
                            <b>Impossibile caricare i dati.</b>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-3)', marginTop: '0.3rem' }}>{errorMsg}</div>
                        </div>
                        <button className="btn primary" onClick={() => load()} type="button"><RefreshCw size={15} /> Riprova</button>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-3)' }}>
                            In locale: esegui <code>node scripts/fetch-data.mjs</code> per generare i dati.
                        </div>
                    </div>
                )}

                {loadState === 'ready' && data && (
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={section}
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -6 }}
                            transition={{ duration: 0.18, ease: 'easeOut' }}
                        >
                            {section === 'today' && (
                                <Dashboard races={races} tours={data.tours} cxwc={data.cxwc} filters={filters} today={today} onNavigate={navigate} />
                            )}
                            {section === 'calendar' && (
                                <CalendarView races={races} filters={filters} today={today} onOpenSettings={() => setShowSettings(true)} />
                            )}
                            {section === 'gt' && (
                                <GrandTours tours={data.tours} today={today} updatedAt={data.meta?.updatedAt} />
                            )}
                            {section === 'cx' && (
                                <Cyclocross races={races} cxwc={data.cxwc} filters={filters} today={today} />
                            )}
                            {section === 'mtb' && (
                                <MtbGravel races={races} filters={filters} today={today} />
                            )}
                        </motion.div>
                    </AnimatePresence>
                )}
            </main>

            <footer className="footer">
                <div>
                    <b style={{ color: 'var(--text-2)' }}>CyclingCalendar</b> — dati da FirstCycling, Wikipedia, HG Cross e archivio ProCyclingStats.
                    {data?.meta && <> Aggiornato il {fmtUpdatedAt(data.meta.updatedAt)}.</>}
                </div>
                <div>
                    <a href="https://github.com/kiccop/Cycling-Calendar" target="_blank" rel="noopener noreferrer">GitHub</a>
                    {' · '}
                    <a href="https://www.paypal.com/donate/?hosted_button_id=JSNCEXQNEEC6G" target="_blank" rel="noopener noreferrer">Sostieni il progetto ☕</a>
                </div>
            </footer>

            <AnimatePresence>
                {showSettings && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
                        <Settings filters={filters} setFilters={setFilters} meta={data?.meta} onClose={() => setShowSettings(false)} />
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
