import React from 'react';
import { ExternalLink, Trophy, SearchX } from 'lucide-react';
import { COUNTRY_NAME, AGE_LABEL } from '../lib/constants';

/* Country flag via flagcdn (renders on every platform, unlike emoji flags on Windows). */
export function Flag({ cc, size = 'md', title }) {
    if (!cc || cc.length !== 2) return null;
    const cls = size === 'sm' ? 'flag-img sm' : size === 'lg' ? 'flag-img lg' : 'flag-img';
    return (
        <img
            className={cls}
            src={`https://flagcdn.com/w40/${cc.toLowerCase()}.png`}
            srcSet={`https://flagcdn.com/w80/${cc.toLowerCase()}.png 2x`}
            alt={cc}
            title={title || COUNTRY_NAME[cc] || cc}
            loading="lazy"
        />
    );
}

export function Badge({ children, cls = '', style }) {
    return <span className={`badge ${cls}`} style={style}>{children}</span>;
}

export function AgeBadge({ age }) {
    if (!age || age === 'elite') return null;
    return <Badge cls="age">{AGE_LABEL[age] || age}</Badge>;
}

export function WomenBadge({ gender }) {
    if (gender !== 'women') return null;
    return <Badge cls="women">Donne</Badge>;
}

export function ItaBadge({ race }) {
    if (!race.isItaly && race.country !== 'IT') return null;
    return <Badge cls="ita">ITA</Badge>;
}

export function Chip({ active, onClick, children, color, title }) {
    return (
        <button className={`chip ${active ? 'active' : ''}`} onClick={onClick} title={title} type="button">
            {color && <span className="chip-dot" style={{ background: color }} />}
            {children}
        </button>
    );
}

export function Toggle({ checked, onChange, label, desc }) {
    return (
        <div className="setting-row">
            <div>
                <div>{label}</div>
                {desc && <div className="desc">{desc}</div>}
            </div>
            <label className="switch">
                <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
                <span className="slider" />
            </label>
        </div>
    );
}

export function GenderToggle({ value, onChange, womenOnly = false }) {
    return (
        <div className="gender-toggle" role="tablist">
            <button className={value === 'men' ? 'active' : ''} onClick={() => onChange('men')} type="button">Uomini</button>
            <button className={value === 'women' ? 'active' : ''} onClick={() => onChange('women')} type="button">Donne</button>
        </div>
    );
}

export function SubTab({ active, onClick, children, color }) {
    return (
        <button className={`subtab ${active ? 'active' : ''}`} onClick={onClick} type="button" style={active && color ? { borderColor: color, color } : undefined}>
            {children}
        </button>
    );
}

export function EmptyState({ message = 'Nessuna gara trovata.', hint, icon: Icon = SearchX }) {
    return (
        <div className="empty">
            <Icon size={34} strokeWidth={1.5} />
            <p>{message}</p>
            {hint && <p style={{ fontSize: '0.75rem' }}>{hint}</p>}
        </div>
    );
}

export function SectionHead({ title, sub, right }) {
    return (
        <div className="section-head">
            <div>
                <h1 className="section-title">{title}</h1>
                {sub && <div className="section-sub">{sub}</div>}
            </div>
            {right}
        </div>
    );
}

export function WinnerLine({ winner, prefix = null }) {
    if (!winner || !winner.name) return null;
    return (
        <span className="winner-line">
            <Trophy size={12} />
            {prefix}
            <Flag cc={winner.country} size="sm" />
            <b>{winner.name}</b>
        </span>
    );
}

export function TvChips({ tv }) {
    if (!tv || !tv.length) return null;
    return (
        <span className="tv-chips">
            {tv.slice(0, 3).map((t) => <span key={t} className="tv-chip">{t}</span>)}
        </span>
    );
}

export function SourceLink({ url, label = 'Fonte' }) {
    if (!url) return null;
    return (
        <a href={url} target="_blank" rel="noopener noreferrer" className="card-link" onClick={(e) => e.stopPropagation()}>
            {label} <ExternalLink size={12} />
        </a>
    );
}

export function SkeletonList({ rows = 8 }) {
    return (
        <div className="loading-wrap">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="skeleton" style={{ height: 62, opacity: 1 - i * 0.09 }} />
            ))}
        </div>
    );
}

export function Modal({ title, onClose, children, footer }) {
    return (
        <div className="modal-overlay" onClick={onClose}>
            <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={title}>
                <div className="modal-head">
                    <h2>{title}</h2>
                    <button className="icon-btn" onClick={onClose} aria-label="Chiudi" type="button">✕</button>
                </div>
                <div className="modal-body">{children}</div>
                {footer && <div className="modal-foot">{footer}</div>}
            </div>
        </div>
    );
}
