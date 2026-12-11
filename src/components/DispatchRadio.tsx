import {useState} from 'react';
import {Radio} from 'lucide-react';
import {AppDialog} from './AppDialog';
import {CabRadio} from './CabRadio';

export function DispatchRadio(){
 const [open,setOpen]=useState(false);
 return <>
  <button type="button" className="secondary-action dispatch-radio-button" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)}><Radio size={16}/>Rádio</button>
  {open&&<AppDialog title="Rádio" close={()=>setOpen(false)} className="dispatch-radio-dialog"><CabRadio presetsOnly/></AppDialog>}
 </>;
}
