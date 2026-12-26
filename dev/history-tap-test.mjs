import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const b=await chromium.launch({executablePath:process.env.CHROME});
try {
const p=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
p.setDefaultTimeout(6000);
const errors=[];
p.on('pageerror',e=>errors.push(e.message));
await p.goto(process.env.URL);
await p.waitForFunction(async()=>{window.app=await import(document.querySelector('script[src*="app.js"]').src);return app.rec.connected&&app.rec.history.length});
await p.tap('[data-act="live"]');
await p.evaluate(()=>{
 const s=app.scanner;
 window.make=(i,tg=1001)=>({path:'demo/'+i,record:{...app.rec.history[0].record,short_name:'metro',talkgroup:tg,encrypted:0}});
 window.end=()=>s.player.dispatchEvent(new Event('ended'));
 s.player.play=()=>s.player.dispatchEvent(new Event('playing'));
 s.player.stop=()=>0;
 s.setEnabled(['metro:2001'],false);
 s.playSearchFrom([make(1),make(2,2001),make(3)],0);
 end();end();end();
 app.draw();
});
const row=p.locator('#history tr[data-i="2"]');
await row.tap();await row.tap();
const seen=await p.evaluate(()=>{
 const s=app.scanner; s.offer(make(4,2001));s.offer(make(5));
 return [1,2,3,4].map(()=>{const pair=[s.current?.entry.path,s.current?.from];end();return pair});
});
assert.deepEqual(seen,[['demo/1','replay'],['demo/2','replay'],['demo/3','replay'],['demo/5','live']]);
assert.deepEqual(errors,[]);
console.log('PASS History double tap, disabled Search call replayed, disabled queue call filtered');
}finally{await b.close()}
