// 面積檢核的瀏覽器驗收。先建置並執行 npm run preview -- --host 127.0.0.1 --port 4173，再以可載入 playwright 的 Node.js 執行。
// 涵蓋桌機、360px 手機及深色畫面，只使用虛構資料。
const {chromium}=require('playwright');const assert=require('assert');const fs=require('fs');const S=fs.mkdtempSync(require('path').join(require('os').tmpdir(),'area-check-'));
(async()=>{
 const b=await chromium.launch();
 await Promise.all([['desktop',{viewport:{width:1280,height:900}}],['mobile',{viewport:{width:360,height:740},isMobile:true,hasTouch:true}],['dark',{viewport:{width:390,height:844},colorScheme:'dark'}]].map(async([name,opt])=>{
  const ctx=await b.newContext({...opt,acceptDownloads:true});const p=await ctx.newPage();p.setDefaultTimeout(8000);
  const errs=[],reqs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  let unload=0;p.on('dialog',d=>{if(d.type()==='beforeunload')unload++;return d.accept();});
  const base='http://127.0.0.1:4173/#';
  await p.goto(base+'/permit/plan');await p.locator('main').getByRole('link',{name:'設施占地比例試算'}).click();
  await p.getByRole('heading',{level:1,name:'設施占地比例試算'}).waitFor();
  await p.goto(base+'/desk');await p.getByRole('link',{name:/設施占地比例試算/}).click();
  await p.waitForFunction(()=>document.title.startsWith('設施占地比例試算'));
  p.on('request',r=>reqs.push(r.method()+' '+r.url()));
  await p.screenshot({path:S+`/${name}-0.png`});
  const f=(id,v)=>p.locator(`[id="${id}"]`).fill(v);
  // 手動輸入驗收案例
  for(const [i,n,a] of [[1,'0000','1500'],[2,'0001','1000']]){
   if(i>1)await p.getByRole('button',{name:'＋ 新增土地'}).click();
   for(const [k,v] of Object.entries({county:'測試市',town:'範例區',section:'測試段',parent:'0012',child:n,registered:a}))await f(`parcels.p${i}.${k}`,v);
   await p.getByRole('button',{name:'全部計入（同登記面積）'}).nth(i-1).click();
  }
  await p.getByRole('button',{name:'＋ 新增設施'}).click();
  await f('facilities.f1.name','既有設施');await f('facilities.f1.area','350');await f('facilities.f1.allocations.p1','200');
  await p.getByRole('button',{name:'第 2 筆土地帶入剩餘面積'}).click();
  assert.equal(await p.locator('[id="facilities.f1.allocations.p2"]').inputValue(),'150');
  await p.getByRole('button',{name:'＋ 新增設施'}).click();
  await f('facilities.f2.name','本次設施');await p.locator('[id="facilities.f2.kind"]').selectOption('applied');
  await f('facilities.f2.area','60');await f('facilities.f2.allocations.p2','60');
  const st=()=>p.locator('.area-tool .area-status').innerText();
  assert.equal(await st(),'適用基準待確認');
  await f('limit','40');await f('basis','測試假設');assert.match(await st(),/剩餘 590 平方公尺/);
  const t=await p.locator('.area-tool dl.kv').innerText();assert(t.includes('410 平方公尺')&&t.includes('16.4%')&&t.includes('2,500 平方公尺'));
  await f('facilities.f2.area','700');assert.equal(await p.locator('.area-tool .area-status').count(),0);
  await p.getByText('少 640 平方公尺').first().waitFor();
  await f('facilities.f2.allocations.p2','700');assert.match(await st(),/超過所填上限 50 平方公尺/);
  await p.locator('.area-status').first().scrollIntoViewIfNeeded();await p.screenshot({path:S+`/${name}-1.png`});
  await p.screenshot({path:S+`/${name}-full.png`,fullPage:true});
  // 重複、負數
  await f('parcels.p2.child','');await p.getByText('與第 1 筆土地重複').first().waitFor();
  await f('parcels.p1.included','-1');
  await p.getByRole('button',{name:/要計入的面積不可為負數/}).click();
  assert.equal(await p.evaluate(()=>document.activeElement.id),'parcels.p1.included');
  assert.equal(await p.locator('[id="parcels.p1.included"]').getAttribute('aria-invalid'),'true');
  await p.screenshot({path:S+`/${name}-2.png`});
  await f('parcels.p1.included','0');await f('parcels.p2.included','0');await p.getByText('分母不可為零').first().waitFor();
  await f('parcels.p1.included','1500');await f('parcels.p2.included','1000');await f('parcels.p2.child','0001');
  // 匯出/匯入
  const dl=async()=>{const [d]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'匯出 JSON'}).click()]);const q=S+`/${name}-${Date.now()}.json`;await d.saveAs(q);return q;};
  const q=await dl();const before=await p.locator('.area-tool dl.kv').innerText();
  await p.getByRole('button',{name:'清除暫存'}).click();assert.equal(await p.locator('[id="parcels.p1.parent"]').inputValue(),'');
  await p.locator('.area-file input').setInputFiles(q);await p.getByText('已匯入 2 筆土地').waitFor();
  assert.equal(await p.locator('.area-tool dl.kv').innerText(),before);assert.equal(await p.locator('[id="parcels.p1.parent"]').inputValue(),'0012');
  const q2=await dl();assert.equal(fs.readFileSync(q,'utf8'),fs.readFileSync(q2,'utf8'));
  fs.writeFileSync(S+'/'+name+'bad.json','{"format":"x"}');await p.locator('.area-file input').setInputFiles(S+'/'+name+'bad.json');await p.getByText('無法匯入').waitFor();
  assert.equal(await p.locator('.area-tool dl.kv').innerText(),before);
  // 換頁保留
  await p.locator('.area-tool').getByRole('link',{name:'容許辦法第 7 條'}).click();await p.goBack();
  assert.equal(await p.locator('[id="parcels.p1.parent"]').inputValue(),'0012');
  // 換到法規頁後重新整理仍須提醒，且捨棄暫存
  await p.locator('.area-tool').getByRole('link',{name:'設施附表'}).click();await p.getByRole('heading',{level:1}).first().waitFor();
  await p.reload();assert.equal(unload,1,'離開提醒');await p.goto(base+'/area-check');
  // 達到匯入上限時不可再新增
  const big=JSON.parse(fs.readFileSync(q,'utf8'));
  big.case.facilities=[];big.case.parcels=Array.from({length:500},(_,i)=>({...big.case.parcels[0],id:'p'+(i+1),parent:String(i+1).padStart(4,'0')}));
  fs.writeFileSync(S+'/'+name+'big.json',JSON.stringify(big));await p.locator('.area-file input').setInputFiles(S+'/'+name+'big.json');await p.getByText('已匯入 500 筆土地').waitFor();
  assert(await p.getByRole('button',{name:'＋ 新增土地'}).isDisabled(),'新增上限');await p.getByText('已達 500 筆上限').waitFor();
  const over=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert(over<=0,'overflow '+over);
  const store=await p.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage));assert(!store.includes('測試市'));
  await p.getByRole('button',{name:'載入虛構範例'}).click();assert.match(await st(),/590/);
  await p.locator('#show-unit').selectOption('ping');assert.match(await st(),/178.48 坪/);await p.locator('#show-unit').selectOption('m2');
  if(name==='desktop'){await p.pdf({path:S+'/print.pdf',preferCSSPageSize:true});}
  await p.getByRole('button',{name:'清除本站紀錄'}).click();await p.goto(base+'/area-check');
  assert.equal(await p.locator('[id="parcels.p1.parent"]').inputValue(),'');
  assert(reqs.every(r=>r.startsWith('GET http://127.0.0.1')||r.includes('blob:')),reqs.join());
  assert.deepEqual(errs,[]);console.log(name,'通過');
 }));await b.close();console.log('截圖與列印稿',S);
})().catch(e=>{console.error(e);process.exit(1)});
