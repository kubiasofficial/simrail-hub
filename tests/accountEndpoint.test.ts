import {describe,it,expect} from 'vitest';
import {accountEndpoint,PUBLIC_ACCOUNT_ENDPOINT} from '../src/services/accountEndpoint';
describe('isolated account deployment',()=>{
 it('pins public accounts independently of local TEST configuration',()=>{expect(accountEndpoint('stable',false,'https://test.invalid')).toBe(PUBLIC_ACCOUNT_ENDPOINT);});
 it('leaves fixtures offline and requires an explicit valid TEST origin',()=>{expect(accountEndpoint('stable',true)).toBeNull();expect(accountEndpoint('test',false)).toBeNull();for(const v of ['https://test.invalid/path','javascript:alert(1)','http://foreign.invalid'])expect(accountEndpoint('test',false,v)).toBeNull();expect(accountEndpoint('test',false,'https://test.invalid')).toBe('https://test.invalid');expect(accountEndpoint('test',false,'http://127.0.0.1:4200')).toBe('http://127.0.0.1:4200');});
});
