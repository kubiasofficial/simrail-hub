import {useState} from 'react';
import {AppDialog} from './AppDialog';
import {guideEntry} from '@/services/trainCategoryGuide';
import {useNavigation} from '@/stores/navigation';

export function CategoryGuideButton({value}:{value:string|null|undefined}){
 const [open,setOpen]=useState(false);
 const entry=guideEntry(value);
 if(!entry)return null;
 return <><button type="button" className="train-category-chip category-help-button" aria-label={'Význam kódu '+entry.code} aria-haspopup="dialog" onClick={()=>setOpen(true)}>{entry.code} <span aria-hidden="true">?</span></button>
 {open&&<AppDialog title={entry.code+' · Kategorie vlaku'} close={()=>setOpen(false)}><p>{entry.meaning}</p><button className="secondary-action" onClick={()=>{setOpen(false);useNavigation.getState().openGuide(entry.code);}}>Otevřít příručku kategorií</button></AppDialog>}</>;
}
