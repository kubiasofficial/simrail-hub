import {useState} from 'react';
import {BookOpen,Search} from 'lucide-react';
import {guideEntries,guideGroups,traction} from '@/services/trainCategoryGuide';
import {normName} from '@/services/onboard';
import {useNavigation} from '@/stores/navigation';
import '../styles/trainCategoryGuide.css';

export function TrainCategoryGuidePage(){
 const requested=useNavigation(s=>s.guideCode);
 const [group,setGroup]=useState('all');
 const [query,setQuery]=useState('');
 const [selected,setSelected]=useState(requested??'EIJ');
 const needle=normName(query);
 const filtered=guideEntries.filter(row=>(group==='all'||group===row.group)&&normName(row.code+' '+row.meaning+' '+row.example).includes(needle));
 const detail=filtered.find(row=>row.code===selected)??filtered[0];
 return <section className="category-guide">
  <header><BookOpen size={23}/><h1>Kategorie vlaků</h1></header>
  <p>Provozní kódy z jízdních řádů SimRailu, jejich význam a příklady z multiplayeru.</p>
  <div className="category-guide-grid">
   <div className="category-guide-list">
    <div className="category-guide-tools">
     <div role="group" aria-label="Skupina vlaků">{[['all','Všechny'],...Object.entries(guideGroups)].map(([id,label])=><button key={id} type="button" aria-pressed={group===id} onClick={()=>setGroup(id)}>{label}</button>)}</div>
     <label><Search size={16}/><input aria-label="Hledat kategorii vlaku" placeholder="Kód, význam nebo číslo vlaku…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
    </div>
    <div className="category-guide-table"><table><thead><tr><th>Kód</th><th>Význam</th><th>Číslic ve vzorku</th><th>Příklad</th></tr></thead>
     <tbody>{filtered.map(row=><tr key={row.code} data-selected={detail?.code===row.code} onClick={()=>setSelected(row.code)}><th scope="row"><button onClick={()=>setSelected(row.code)} aria-pressed={detail?.code===row.code}>{row.code}</button></th><td>{row.meaning}</td><td>{row.digits}</td><td>{row.example}</td></tr>)}</tbody>
    </table></div>
    {!filtered.length&&<p role="status">Tomuto hledání neodpovídá žádná kategorie.</p>}
    <p className="category-guide-note">Počet číslic vychází z pozorovaných spojů. Provozní kód najdeš v jízdním řádu.</p>
   </div>
   {detail&&<aside className="category-guide-detail" aria-label="Detail kategorie">
    <small>{guideGroups[detail.group as keyof typeof guideGroups]}</small><h2>{detail.code}</h2><strong>{detail.meaning}</strong>
    <dl><div><dt>Trakce</dt><dd>{traction[detail.code[2]]}</dd></div><div><dt>Příklad z multiplayeru</dt><dd>{detail.example}{detail.code==='EIJ'?' · EIP · Pendolino':detail.code==='MPE'?' · TLK':''}</dd></div></dl>
    {(detail.code==='EIJ'||detail.code==='MPE')&&<p>{detail.code==='EIJ'?'EIP':'TLK'} je označení služby. {detail.code} je provozní kód.</p>}
   <section className="category-guide-priority"><h2>Přednost na trati</h2><p>Orientačně se zvažují expresy, rychlíky, spěšné a zastávkové osobní vlaky, pak soupravové a nákladní jízdy. Rozhoduje jízdní řád, situace na trati a dopad předjetí. U služebních jízd záleží na konkrétní situaci.</p><a href="https://wiki.simrail.cz/Sled_vlak%C5%AF" target="_blank" rel="noreferrer">Sled vlaků na SimRail Wiki ↗</a></section>
   </aside>}
  </div>

 </section>;
}
