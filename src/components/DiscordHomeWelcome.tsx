import {UserRound} from 'lucide-react';
import {CareerHomeBadge} from './CareerPanel';
import {useDiscordIdentity} from '@/stores/discordIdentity';
export function DiscordHomeWelcome(){
 const data=useDiscordIdentity(s=>s.data);
 if(!data?.connected||!data.profile)return <div className="v2-home-welcome"><CareerHomeBadge/></div>;
 return <div className="v2-home-welcome" aria-label="Přihlášený profil">
  <span className="v2-home-welcome-avatar">{data.profile.avatar?<img src={data.profile.avatar} alt="" width={42} height={42}/>:<UserRound size={23} aria-hidden="true"/>}</span>
  <div className="v2-home-welcome-text"><span>Vítej zpátky,</span><strong data-no-translate title={data.profile.name}>{data.profile.name}</strong><CareerHomeBadge/></div>
 </div>;
}
