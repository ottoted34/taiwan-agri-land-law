// 容許審查、現勘照片與災害勘查的瀏覽器驗收。先建置並執行 npm run preview -- --host 127.0.0.1 --port 4173，再以可載入 playwright 的 Node.js 執行。
// 第一個參數可改測其他網址，第二個參數為選用的 Excel 清冊。只使用虛構資料。
const {chromium}=require('playwright');const assert=require('assert');const fs=require('fs');const path=require('path');
const S=fs.mkdtempSync(path.join(require('os').tmpdir(),'tools-'));const site=process.argv[2]||'http://127.0.0.1:4173/';const sheet=process.argv[3];
(async()=>{
 const b=await chromium.launch();
 await Promise.all([['desktop',{viewport:{width:1280,height:900}}],['mobile',{viewport:{width:360,height:740},isMobile:true,hasTouch:true}],['dark',{viewport:{width:390,height:844},colorScheme:'dark'}]].map(async([name,opt])=>{
  const ctx=await b.newContext({...opt,acceptDownloads:true,geolocation:{latitude:24.1,longitude:120.6,accuracy:8},permissions:['geolocation']});
  const p=await ctx.newPage();p.setDefaultTimeout(20000);const errs=[],reqs=[];p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));p.on('dialog',d=>d.accept());p.on('request',r=>reqs.push(r.method()+' '+r.url()));
  const id=s=>p.locator(`[id="${s}"]`),btn=(n,o={})=>p.getByRole('button',{name:n,...o});
  const save=async(n,to)=>{const [d]=await Promise.all([p.waitForEvent('download'),btn(n).click()]);const q=path.join(S,name+'-'+to);await d.saveAs(q);return q;};
  const wide=async()=>{const w=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert(w<=0,'寬度超出 '+w);};
  const shot=n=>p.screenshot({path:path.join(S,name+'-'+n+'.png'),fullPage:true});
  // 容許審查
  await p.goto(site+'#/');if(await btn('選單').isVisible())await btn('選單').click();await p.locator('#mainnav').getByRole('link',{name:'設施容許',exact:true}).click();await p.getByRole('heading',{level:1,name:'容許使用審查工作單'}).waitFor();
  assert.equal(await p.getByText('檢核項目仍依').count(),0);await btn('載入虛構範例').click();
  await p.getByText('清單占地合計 3.2 平方公尺').first().waitFor();await p.getByText('附表換算上限 60 平方公尺').first().waitFor();
  const row=n=>p.locator('.permit-row').filter({has:p.locator('.permit-name',{hasText:n})}).first();
  const need=row('設施必要性');await need.getByRole('button',{name:'不符',exact:true}).click();await need.getByText('證據不足不能直接判為不符').waitFor();
  assert.equal(await p.locator('.permit-body').count(),1);await btn('其餘都符合').first().click();assert.equal(await p.locator('#g-docs .chip[aria-pressed=true]').count(),6);
  await p.locator('summary').filter({hasText:/^補正通知/}).click();const draft=await p.locator('pre.draft').first().innerText();assert(draft.includes('坐落測試段 0012-0001 地號')&&draft.includes('（一）設置目的（第12條第2款）')&&draft.includes('115年12月1日')&&draft.includes('請說明現有存放處所'));
  await p.locator('summary').filter({hasText:/^決定理由/}).click();await p.getByText('尚不產生決定理由草稿').waitFor();
  await id('p-applied').fill('四十五');await p.getByText('紅框欄位請填數字').waitFor();assert.equal(await id('p-applied').getAttribute('aria-invalid'),'true');await id('p-applied').fill('45');
  await id('p-visited').fill('2026-11-01');await p.getByText('現勘日期早於收件日期').waitFor();await id('p-visited').fill('2026-12-10');
  {const [d]=await Promise.all([p.waitForEvent('download'),btn('下載 Word').first().click()]);await d.saveAs(path.join(S,name+'-notice.docx'));}
  await id('p-label').fill('初次送件');await btn('另存目前版本').click();await id('p-applied').fill('30');await p.getByText('初次送件').first().click();await p.getByText('申請面積　45 → 30').waitFor();
  const q=await save('存成案件檔','permit.json');await wide();await shot('permit');if(name==='desktop')await p.pdf({path:path.join(S,'permit.pdf'),preferCSSPageSize:true});
  await btn('清除暫存').click();await p.locator('.area-file input').first().setInputFiles(q);await p.getByText('已開啟案件檔').waitFor();assert.equal(await id('p-applied').inputValue(),'30');
  // 由占地試算帶入
  await p.goto(site+'#/area-check');await btn('載入虛構範例').click();await p.goto(site+'#/permit-review');await btn('帶入占地試算結果').click();assert.equal(await id('p-land').inputValue(),'2500');assert.equal(await id('p-existing').inputValue(),'0','既有合計不可帶入同項目欄');assert.match(await id('p-place').inputValue(),/測試段/);assert.match(await id('p-note').inputValue(),/16\.4%/);
  // 現勘照片
  await p.goto(site+'#/survey');await btn('載入虛構範例').click();
  const jpg=path.join(S,name+'.jpg');fs.writeFileSync(jpg,Buffer.from(await p.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1800;const g=c.getContext('2d');g.fillStyle='#7a5';g.fillRect(0,0,2400,1800);g.fillStyle='#fff';g.fillRect(300,300,600,500);return c.toDataURL('image/jpeg').split(',')[1];}),'base64'));
  const inputs=p.locator('.survey-add input');await inputs.nth(0).setInputFiles(jpg);await p.getByText('已加入 1 張').waitFor();await inputs.nth(1).setInputFiles([jpg,sheet||jpg]);if(sheet)await p.getByRole('alert').getByText('不是可讀取的照片').waitFor();await p.locator('.survey-photo').nth(1).waitFor();
  assert.notEqual(await id('v.h1.taken').inputValue(),'');assert.equal(await id('v.h2.taken').inputValue(),'');
  assert.equal(await p.locator('.survey-photo img').first().getAttribute('width'),'1600');
  await btn('記錄目前位置').first().click();await p.getByText('誤差約 8 公尺。').waitFor();assert.equal(await id('v.h1.lat').inputValue(),'24.100000');
  await id('v.h1.note').fill('虛構說明 A&B');await id('v.h1.heading').selectOption('東');await save('匯出 Word 附件','survey.docx');const v=await save('存成案件檔','survey.json');await wide();await shot('survey');
  await btn('清除暫存').click();assert.equal(await p.locator('.survey-photo').count(),0);await p.locator('.area-file input').first().setInputFiles(v);await p.locator('.survey-photo').nth(1).waitFor();
  // 臺中市公所承辦流程
  await p.goto(site+'#/work');await p.getByText('我的縣市').waitFor();await p.locator('main select').selectOption('臺中市');await p.getByText('臺中市規定').first().waitFor();
  await p.goto(site+'#/permit-review');await id('p-item').selectOption('1-13');await id('p-applied').fill('45');await id('p-height').fill('4');await id('p-special').selectOption('no');
  await p.locator('#txg').getByText('公所核定',{exact:true}).waitFor();await p.getByText('申請高度 4 公尺，超過農業資材室 3.5 公尺').waitFor();await id('p-applied').fill('331');await p.locator('#txg').getByText('送市府核定',{exact:true}).waitFor();await id('p-land').fill('500');await p.getByText('核算和判定不一致').waitFor();await wide();await shot('taichung');
  await p.goto(site+'#/search?q='+encodeURIComponent('水稻 資材室'));await p.getByText('沒有資料同時提到所有的詞').waitFor();
  // 災害勘查
  await p.goto(site+'#/disaster');
  if(sheet){await p.locator('.area-file input[accept*=".xlsx"]').setInputFiles(sheet);await p.getByRole('alert').getByText('沒有標示面積單位').waitFor();assert.equal(await p.locator('.disaster-row').count(),0);await id('d-unit').selectOption('m2');await p.locator('.area-file input[accept*=".xlsx"]').setInputFiles(sheet);await p.getByText('已匯入 2 筆').waitFor();await p.getByText('未採用的欄位：電話').waitFor();}
  else{await p.getByText('從 Excel 複製貼上').click();await id('d-paste').fill('申請代號\t村里\t地段\t地號\t土地面積(公頃)\t申報作物\t申報面積(公頃)\t申請日期\nA1\t虛構里\t測試段\t0012-0000\t0.1\t水稻\t0.06\t2026-10-05\nA2\t虛構里\t測試段\t0012\t0.1\t水稻\t0.05\t115/10/6');await btn('匯入貼上的內容').click();}
  await p.locator('.disaster-row').first().locator('summary').click();await p.getByText('差額 100 平方公尺').first().waitFor();assert.equal(await p.locator('.disaster-row').count(),2);
  assert.equal(await id('r1.landNo').inputValue(),'0012-0000');assert.equal(await id('r1.applied').inputValue(),'2026-10-05');assert.equal(await id('r2.applied').inputValue(),'2026-10-06');
  for(const [k,x] of Object.entries({found:'水稻',planted:'600',damaged:'500',loss:'30',photos:'2',visited:'2026-10-08'}))await id('r1.'+k).fill(x);
  await p.getByText('救助標準未核實，停算').first().waitFor();await btn('＋ 新增作物標準').click();await id('d-s0c').fill('水稻');await id('d-s0a').fill('10000');await id('d-s0m').fill('20');await id('d-source').fill('虛構公告');await id('d-von').fill('2026-10-01');
  await p.getByLabel('我已對照公告原文').check();await p.getByText('500 元').first().waitFor();await id('d-s0a').fill('20000');await p.getByText('救助標準未核實，停算').first().waitFor();await p.getByLabel('我已對照公告原文').check();await p.getByText('1,000 元').first().waitFor();
  const m=await save('存成案件檔','disaster.json');const other=JSON.parse(fs.readFileSync(m,'utf8'));other.case.rows[0].damaged='450';fs.writeFileSync(m,JSON.stringify(other));
  await p.locator('.area-file input').nth(1).setInputFiles(m);await p.getByText('內容衝突 1 筆').waitFor();assert.equal(await p.locator('.disaster-row').count(),3);
  await save('匯出 Excel 清冊','disaster.xlsx');await wide();await shot('disaster');if(name==='desktop')await p.pdf({path:path.join(S,'disaster.pdf'),preferCSSPageSize:true});
  // 三七五租約、轉作申報與農情彙整
  await p.goto(site+'#/lease');await p.getByText('從 Excel 複製貼上').click();await id('l-paste').fill('租約清冊\n編號\t租約字號\t段別\t地號\t承租面積(公頃)\t租期迄日\t出租人申請\t承租人申請\t繼續耕作\n1\t虛構字第1號\t測試段\t0012\t0.2\t1151231\t未申請\t續租\t有');await btn('匯入貼上的內容').click();
  await p.getByText('准續訂租約').first().waitFor();await p.getByText('116年1月1日至116年2月15日').waitFor();await p.locator('.disaster-row summary').first().click();await p.locator('.disaster-row details summary').first().click();{const [d]=await Promise.all([p.waitForEvent('download'),p.locator('.disaster-row').getByRole('button',{name:'下載 Word'}).first().click()]);await d.saveAs(path.join(S,name+'-lease.docx'))}
  {const [d]=await Promise.all([p.waitForEvent('download'),btn('審查結果簽稿（1 份）').click()]);await d.saveAs(path.join(S,name+'-batch.docx'))}
  await save('匯出 Excel','lease.xlsx');const lf=await save('存成案件檔','lease.json');await btn('清除暫存').click();await p.locator('.area-file input[accept*="json"]').setInputFiles(lf);await p.getByText('已開啟案件檔').waitFor();await wide();await shot('lease');
  await p.goto(site+'#/crop-plan');await btn('載入虛構範例').click();await p.getByText('待查 4').first().waitFor();await p.locator('.disaster-row summary').first().click();await p.getByText('這筆地有三七五租約').first().waitFor();await save('匯出 Excel','plan.xlsx');await wide();await shot('plan');
  await p.goto(site+'#/census');await btn('載入虛構範例').click();await p.getByRole('cell',{name:'南瓜'}).first().waitFor();await save('匯出 Excel','census.xlsx');await wide();await shot('census');
  // 業務總覽與四種工作單
  await p.goto(site+'#/work');await p.getByRole('heading',{level:1,name:'業務總覽'}).waitFor();assert.equal(await p.locator('.work-list > section').count(),18);await p.getByLabel('找業務').fill('農保');assert.equal(await p.locator('.work-list > section').count(),1);await wide();await shot('work');
  for(const [k,title,last] of [['cert','農用證明審查工作單','駁回理由'],['house','農舍申請人資格審查工作單','不予核定理由'],['violation','農地違規使用查報工作單','移送查處意見'],['inspect','農業設施抽查工作單','廢止前查核理由']]){
   await p.goto(site+'#/worksheet/'+k);await p.getByRole('heading',{level:1,name:title}).waitFor();assert.equal(await p.getByText('檢核項目仍依').count(),0);await btn('載入虛構範例').click();
   const rows=p.locator('.permit-row');await rows.nth(0).locator('.chip').nth(3).click();await rows.nth(0).getByText('證據不足不能直接判為').waitFor();await rows.nth(0).locator('summary').first().click();assert((await rows.nth(0).locator('.provision p').first().innerText()).length>10);
   for(let i=0;i<await rows.count();i++)await rows.nth(i).locator('.chip').nth(0).click();
   await rows.nth(2).locator('.chip').nth(3).click();for(const [f,v] of [['evidence','照片 1（虛構）'],['date','2026-10-01'],['statement','當事人說明（虛構）'],['reason','虛構理由']])await rows.nth(2).locator(`[id$=".${f}"]`).fill(v);
   await p.locator('#g-drafts summary').last().click();const t=await p.locator('pre.draft').last().innerText();assert(t.includes('【待核定】'+last)&&t.includes('虛構理由')&&/第\d+條/.test(t),t);
   const wq=await save('存成案件檔',k+'.json');await btn('清除暫存').click();await p.locator('.area-file input').first().setInputFiles(wq);await p.getByText('已開啟案件檔').waitFor();await wide();if(k==='cert')await shot('cert');
  }
  const stored=await p.evaluate(()=>JSON.stringify(localStorage)+JSON.stringify(sessionStorage));assert(!stored.includes('虛構'));
  await btn('清除本站紀錄').click();await p.goto(site+'#/disaster');assert.equal(await p.locator('.disaster-row').count(),0);await p.goto(site+'#/survey');assert.equal(await p.locator('.survey-photo').count(),0);
  assert(reqs.every(r=>r.startsWith('GET '+site)||/ (blob|data):/.test(r)),reqs.filter(r=>!r.startsWith('GET '+site)).slice(0,3).join());assert.deepEqual(errs,[]);console.log(name,'通過');
 }));await b.close();console.log('產出',S);
})().catch(e=>{console.error(e);process.exit(1)});
