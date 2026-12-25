import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {expect,it} from 'vitest';

const require=createRequire(import.meta.url);
const stable=require('../package.json').build;
const test=require('../build/test.config.cjs');
const sha=(path:string)=>createHash('sha256').update(readFileSync(new URL('../'+path,import.meta.url))).digest('hex');

it('uses the approved green switch icon in both Windows builds',()=>{
 expect(stable.win.icon).toBe('build/icon.ico');
 expect(test.win.icon).toBe(stable.win.icon);
 expect(sha(stable.win.icon)).toBe('a309d90c13c3265c308642eb6dcf7fbdb785d9ec9df68e9007ae2f1208f76535');
 expect(sha('build/icon.png')).toBe('03f43ce2a36c6df1032edeff6bb8014dabd405932209f0e6e335b493d6990301');
});
it('retains the approved seasonal switch and both runtime assets',()=>{
 expect(sha('build/icon-christmas.png')).toBe('10b42af0ee1d2f09068fd7e09b5d018f0d1b741e73833822c96d91be095cfa11');
 expect(stable.files).toContain('build/icon.png');
 expect(stable.files).toContain('build/icon-christmas.png');
 expect(stable.files).toContain('build/icon-new-year.png');
 expect(sha('build/icon-new-year.png')).toBe('47242e8edcb4055caba8281efc67ab75cf6ca8fe6d0303f75de446a7d804d8db');
 expect(test.files).toEqual(stable.files);
});
