import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, ChevronRight, Info, Package, Search, TrainFront, Wrench, X } from 'lucide-react';
import { guideEntries, guideGroups, traction } from '@/services/trainCategoryGuide';
import { normName } from '@/services/onboard';
import { useNavigation } from '@/stores/navigation';
import '../styles/trainCategoryGuide.css';

const groups = Object.entries(guideGroups);
const filters = [['all', 'Všechny'], ...groups] as const;
const icons = { all: BookOpen, passenger: TrainFront, freight: Package, service: Wrench };
type GuideEntry = (typeof guideEntries)[number];

function serviceAlias(code: string) {
  return code === 'EIJ' ? 'EIP · Pendolino' : code === 'MPE' ? 'TLK' : '';
}

function GroupIcon({ group, size = 20 }: { group: string; size?: number }) {
  const Icon = icons[group as keyof typeof icons] ?? BookOpen;
  return <Icon size={size} aria-hidden="true" />;
}

export function TrainCategoryGuidePage() {
  const requested = useNavigation(s => s.guideCode);
  const [group, setGroup] = useState('all');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(requested ?? 'EIJ');
  const detailRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (requested) {
      setGroup('all');
      setQuery('');
      setSelected(requested);
    }
  }, [requested]);

  const needle = normName(query);
  const filtered = guideEntries.filter(row =>
    (group === 'all' || group === row.group) &&
    normName([row.code, row.meaning, row.example, serviceAlias(row.code), guideGroups[row.group as keyof typeof guideGroups]].join(' ')).includes(needle)
  );
  const detail = filtered.find(row => row.code === selected) ?? filtered[0];

  function choose(row: GuideEntry) {
    setSelected(row.code);
    if (window.matchMedia('(max-width: 880px)').matches) {
      detailRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
    }
  }

  return <section className="category-guide">
    <div className="category-guide-content">
      <header className="category-guide-header">
        <div>
          <div className="category-guide-eyebrow"><BookOpen size={16} aria-hidden="true" /> PRŮVODCE SIMRAILEM</div>
          <h1>Kategorie vlaků</h1>
          <p>Provozní kódy, jejich význam a příklady ze skutečných jízdních řádů v multiplayeru.</p>
        </div>
        <div className="category-guide-counter"><BookOpen size={26} aria-hidden="true" /><div><strong>{guideEntries.length}</strong><span>kategorií ve vzorku</span></div></div>
      </header>

      <div className="category-guide-tools">
        <label className="category-guide-search">
          <Search size={20} aria-hidden="true" />
          <input aria-label="Hledat kategorii vlaku" placeholder="Hledej kód, význam nebo číslo vlaku…" value={query} onChange={e => setQuery(e.target.value)} />
          {query && <button className="category-guide-clear" type="button" onClick={() => setQuery('')} aria-label="Vymazat hledání"><X size={18}/></button>}
        </label>
        <div className="category-guide-filters" role="group" aria-label="Skupina vlaků">
          {filters.map(([id, label]) => <button key={id} type="button" data-group={id} aria-pressed={group === id} onClick={() => setGroup(id)}>
            <GroupIcon group={id} size={19}/><span>{label}</span><b>{id === 'all' ? guideEntries.length : guideEntries.filter(row => row.group === id).length}</b>
          </button>)}
        </div>
      </div>

      <div className="category-guide-grid">
        <div className="category-guide-list">
          <div className="category-guide-result-count" role="status">Zobrazeno <strong>{filtered.length} z {guideEntries.length}</strong> kategorií</div>
          {groups.map(([id, label]) => {
            const rows = filtered.filter(row => row.group === id);
            if (!rows.length) return null;
            return <section className="category-guide-group" key={id} data-group={id}>
              <h2><GroupIcon group={id}/>{label}<small>{rows.length}</small></h2>
              <div className="category-guide-cards">
                {rows.map(row => <button key={row.code} type="button" className="category-guide-card" aria-pressed={detail?.code === row.code} onClick={() => choose(row)}>
                  <span className="category-guide-card-top"><span className="category-guide-code">{row.code}</span><ChevronRight size={17} aria-hidden="true"/></span>
                  <span className="category-guide-meaning">{row.meaning}</span>
                  <span className="category-guide-card-footer"><span>Příklad <b>{row.example}</b></span><span>{row.digits} {String(row.digits)==='4'?'číslice':'číslic'}</span></span>
                </button>)}
              </div>
            </section>;
          })}
          {!filtered.length && <div className="category-guide-empty">
            <Search size={30} aria-hidden="true" />
            <strong>Žádná odpovídající kategorie</strong>
            <p>Zkus jiný kód, význam nebo zobraz všechny kategorie.</p>
            <button type="button" onClick={() => { setGroup('all'); setQuery(''); }}>Zobrazit všechny</button>
          </div>}
          <p className="category-guide-note"><Info size={16} aria-hidden="true"/> Počet číslic vychází z pozorovaných spojů. Provozní kód najdeš v jízdním řádu; samotný počet číslic kategorii spolehlivě neurčuje.</p>
        </div>

        <aside className="category-guide-sidebar" aria-label="Podrobnosti průvodce">
          <section className="category-guide-detail" aria-label="Detail kategorie" ref={detailRef} data-group={detail?.group}>
            <div className="category-guide-panel-title"><Info size={16} aria-hidden="true"/> DETAIL KATEGORIE</div>
            {detail ? <>
              <div className="category-guide-detail-hero"><span className="category-guide-detail-code">{detail.code}</span><GroupIcon group={detail.group} size={34}/></div>
              <small>{guideGroups[detail.group as keyof typeof guideGroups]}</small>
              <h2>{detail.meaning}</h2>
              <dl>
                <div><dt>Trakce</dt><dd>{traction[detail.code[2]]}</dd></div>
                <div><dt>Příklad z multiplayeru</dt><dd className="category-guide-example">{detail.example}</dd></div>
                <div><dt>Číslic ve vzorku</dt><dd>{detail.digits}</dd></div>
              </dl>
              {serviceAlias(detail.code) && <div className="category-guide-service-info"><strong>{serviceAlias(detail.code)}</strong><p>{detail.code === 'EIJ' ? 'EIP' : 'TLK'} je označení služby. {detail.code} je provozní kód.</p></div>}
            </> : <p className="category-guide-muted">Vyber kategorii ze seznamu.</p>}
          </section>
          <section className="category-guide-priority">
            <div className="category-guide-panel-title"><TrainFront size={17} aria-hidden="true"/> PROVOZ NA TRATI</div>
            <h2>Přednost vlaků</h2>
            <p>Orientačně se zvažují expresy, rychlíky, spěšné a zastávkové osobní vlaky, pak soupravové a nákladní jízdy.</p>
            <p>Rozhoduje jízdní řád, situace na trati a dopad předjetí. U služebních jízd záleží na konkrétní situaci.</p>
            <a href="https://wiki.simrail.cz/Sled_vlak%C5%AF" target="_blank" rel="noreferrer">Sled vlaků na SimRail Wiki <ArrowUpRight size={15}/></a>
          </section>
        </aside>
      </div>
    </div>
  </section>;
}
