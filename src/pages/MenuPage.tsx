import {ArrowUpRight,Blocks,ChevronRight,History,House,Map,Monitor,Package,RadioTower,Server,TrainFront} from 'lucide-react';
import {useNavigation} from '@/stores/navigation';
import {menuItems} from './menuItems';
import '@/styles/serversV2.css';
import '@/styles/menuPage.css';

const icons={House,Server,Map,Monitor,RadioTower,History,TrainFront,Package,Blocks};

export function MenuPage(){
  const navigate=useNavigation(s=>s.setPage);
  return <section className="v2-servers v2-photo v2-menu-page" aria-labelledby="v2-menu-title">
    <div className="v2-servers-content menu-content">
      <div className="v2-servers-head menu-heading"><div>
        <h1 id="v2-menu-title">Menu</h1>
        <p className="menu-heading-copy">Vyber si, kam chceš pokračovat.</p>
      </div></div>
      <nav className="v2-server-grid" aria-label="Sekce launcheru">
        {menuItems.map(item=>{const Icon=icons[item.icon];return <button
          key={item.id} type="button" className="v2-server-tile menu-tile"
          aria-label={item.label} aria-describedby={'menu-description-'+item.id}
          data-menu-page={item.id} onClick={()=>navigate(item.id)}>
          <span className="menu-tile-header" aria-hidden="true">
            <span className="menu-icon"><Icon size={30} strokeWidth={1.75}/></span>
            <ArrowUpRight size={20} strokeWidth={1.75} className="menu-arrow"/>
          </span>
          <span className="menu-tile-label">{item.label}</span>
          <span id={'menu-description-'+item.id} className="menu-tile-description">{item.description}</span>
          <span className="menu-open" aria-hidden="true">Otevřít <ChevronRight size={16}/></span>
        </button>;})}
      </nav>
    </div>
  </section>;
}
