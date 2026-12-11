import {expect,it} from 'vitest';
import {gameNotice,GameNoticeHistory} from '../src/types/gameNotice';

it('accepts only next-stop and delay banners matching the existing announcement rules',()=>{
 expect(gameNotice('next-station',' Katowice ',undefined)).toEqual({kind:'next-station',station:'Katowice'});
 expect(gameNotice('delay',null,6)).toEqual({kind:'delay',delayMin:6});
 expect(gameNotice('delay',null,4)).toBeNull();
 expect(gameNotice('arrived','Katowice',null)).toBeNull();
});

it('suppresses repeat updates for the same event without hiding different runs or stop occurrences',()=>{
 const history=new GameNoticeHistory();
 expect(history.accept(undefined)).toBe(false);
 expect(history.accept('cz1:run-a:next:21')).toBe(true);
 expect(history.accept('cz1:run-a:next:21')).toBe(false);
 expect(history.accept('cz1:run-a:next:22')).toBe(true);
 expect(history.accept('cz1:run-b:next:21')).toBe(true);
 expect(history.accept('cz1:run-a:next:21')).toBe(false);
});
