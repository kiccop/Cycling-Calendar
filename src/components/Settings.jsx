import React from 'react';
import { Coffee, ExternalLink, Database } from 'lucide-react';
import { Modal, Toggle } from './ui';
import { CONTINENTS } from '../lib/constants';
import { fmtUpdatedAt } from '../lib/data';

export default function Settings({ filters, setFilters, meta, onClose }) {
    const set = (key) => (val) => setFilters({ ...filters, [key]: val });

    return (
        <Modal
            title="Impostazioni"
            onClose={onClose}
            footer={
                <button className="btn primary" style={{ width: '100%', padding: '0.8rem' }} onClick={onClose} type="button">
                    Salva e chiudi
                </button>
            }
        >
            <section className="settings-section">
                <h3>Categorie</h3>
                <Toggle label="Gare donne" desc="WorldTour femminile e gare elite donne" checked={filters.women} onChange={set('women')} />
                <Toggle label="Under 23" checked={filters.u23} onChange={set('u23')} />
                <Toggle label="Junior / Youth" checked={filters.junior} onChange={set('junior')} />
                <Toggle label="Gare minori (1.2 / 2.2)" desc="Include le gare continentali di seconda fascia" checked={filters.minor} onChange={set('minor')} />
                <Toggle label="Solo gare italiane" checked={filters.onlyItaly} onChange={set('onlyItaly')} />
            </section>

            <section className="settings-section">
                <h3>Circuiti continentali</h3>
                {CONTINENTS.map((c) => (
                    <Toggle key={c.key} label={c.label} checked={filters[c.key]} onChange={set(c.key)} />
                ))}
            </section>

            <section className="settings-section">
                <h3><Database size={12} style={{ display: 'inline', verticalAlign: '-1px', marginRight: '0.3rem' }} /> Fonti dati</h3>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-2)', marginBottom: '0.5rem' }}>
                    Ultimo aggiornamento: <b>{fmtUpdatedAt(meta?.updatedAt)}</b> · {meta?.counts?.total ?? 0} gare
                </div>
                {(meta?.sources || []).map((s) => (
                    <div className="source-item" key={s.name}>
                        <span className="s-name">
                            <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name} <ExternalLink size={11} /></a>
                        </span>
                        <span className="s-used">{s.usedFor}</span>
                    </div>
                ))}
                <div style={{ fontSize: '0.7rem', color: 'var(--text-3)', marginTop: '0.6rem' }}>
                    I dati vengono aggiornati automaticamente ogni giorno tramite GitHub Actions. Le classifiche dei Grand Tours e della Coppa del Mondo CX seguono lo svolgimento delle gare.
                </div>
            </section>

            <section className="settings-section">
                <div className="donate-box">
                    <div className="d-icon"><Coffee size={18} /></div>
                    <div className="d-text">
                        <div className="d-title">Supporta il progetto</div>
                        <div className="d-sub">Offri un caffè allo sviluppatore</div>
                    </div>
                    <button
                        className="btn primary"
                        style={{ padding: '0.45rem 0.9rem' }}
                        onClick={() => window.open('https://www.paypal.com/donate/?hosted_button_id=JSNCEXQNEEC6G', '_blank')}
                        type="button"
                    >
                        Dona
                    </button>
                </div>
            </section>
        </Modal>
    );
}
