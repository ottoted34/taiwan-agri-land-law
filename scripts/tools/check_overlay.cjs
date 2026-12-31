// 地籍套繪量測的瀏覽器驗收。先建置並執行 npm run preview -- --host 127.0.0.1 --port 4173，再以可載入 playwright 的 Node.js 執行。
// 可用第一個參數改測其他網址。只使用虛構圖形。
const {chromium}=require('playwright');const assert=require('assert');const fs=require('fs');const path=require('path');
const S=fs.mkdtempSync(path.join(require('os').tmpdir(),'overlay-'));const site=process.argv[2]||'http://127.0.0.1:4173/';
const file=(name,text)=>{const p=path.join(S,name);fs.writeFileSync(p,text);return p;};
const kml=file('sample.kml',`<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><Placemark><name>虛構地</name><Polygon><outerBoundaryIs><LinearRing><coordinates>121,24,0 121.001,24,0 121.001,24.001,0 121,24.001,0 121,24,0</coordinates></LinearRing></outerBoundaryIs><innerBoundaryIs><LinearRing><coordinates>121.0002,24.0002 121.0004,24.0002 121.0004,24.0004 121.0002,24.0002</coordinates></LinearRing></innerBoundaryIs></Polygon></Placemark><Placemark><name>點</name><Point><coordinates>121,24</coordinates></Point></Placemark></Document></kml>`);
const geo=file('sample.geojson',JSON.stringify({type:'Feature',properties:{name:'棚'},geometry:{type:'Polygon',coordinates:[[[250010,2655033],[250020,2655033],[250020,2655043],[250010,2655043],[250010,2655033]]]}}));
(async()=>{
 const b=await chromium.launch();
 await Promise.all([['desktop',{viewport:{width:1280,height:900}}],['mobile',{viewport:{width:360,height:740},isMobile:true,hasTouch:true}],['dark',{viewport:{width:390,height:844},colorScheme:'dark'}]].map(async([name,opt])=>{
  const p=await (await b.newContext({...opt,acceptDownloads:true})).newPage();p.setDefaultTimeout(20000);
  const errs=[],reqs=[];let unload=0;p.on('pageerror',e=>errs.push(String(e)));p.on('console',m=>m.type()==='error'&&errs.push(m.text()));
  p.on('dialog',d=>{if(d.type()==='beforeunload')unload++;return d.accept();});
  await p.goto(site+'#/permit/plan');await p.locator('main').getByRole('link',{name:'地籍套繪量測'}).click();
  await p.goto(site+'#/desk');await p.getByRole('link',{name:/地籍套繪量測/}).click();await p.getByRole('heading',{level:1,name:'地籍套繪量測'}).waitFor();
  p.on('request',r=>reqs.push(r.method()+' '+r.url()));
  const id=s=>p.locator(`[id="${s}"]`),btn=(n,o={})=>p.getByRole('button',{name:n,...o});
  const add=async(n,pts)=>{await id('o-name').fill(n);await id('o-points').fill(pts);await btn('完成並加入圖形').click();};
  // 兩個 100 ㎡重疊 20 ㎡
  assert.equal(await id('o-points').count(),0);await id('o-zone').selectOption('local');
  await add('甲','0,0\n10,0\n10,10\n0,10');await add('乙','8,0\n18,0\n18,10\n8,10');
  await p.getByLabel('選取運算').nth(0).check();await p.getByLabel('選取運算').nth(1).check();
  for(const [op,v] of [['union','180'],['intersection','20'],['difference','80']]){await id('o-op').selectOption(op);await btn('計算',{exact:true}).click();await p.locator('.area-tool .area-status').getByText(`面積　${v} 平方公尺`).waitFor();}
  await p.getByText('重疊 20 平方公尺').first().waitFor();
  await add('錯','0,0\n10,10\n10,0\n0,10');await p.getByRole('alert').getByText('交叉').waitFor();await id('o-points').fill('');
  // 圖上點選
  await btn('在圖上點選').click();const map=p.locator('.area-tool .parcel-map');await map.scrollIntoViewIfNeeded();const box=await map.boundingBox();
  for(const [x,y] of [[.2,.2],[.4,.2],[.4,.4]])await map.click({position:{x:box.width*x,y:box.height*y}});
  assert.equal((await id('o-points').inputValue()).split('\n').length,3);await id('o-name').fill('手繪');await btn('完成並加入圖形').click();await id('s.s3.name').waitFor();
  // KML 固定 WGS84，GeoJSON 未標示時須自行選擇
  await btn('清除暫存').click();await id('o-zone').selectOption('121');
  const inp=p.locator('.area-file input');await inp.nth(1).setInputFiles(kml);await p.getByText('讀到 1 個面').waitFor();assert(await id('o-crs').isDisabled());await btn('加入 1 個圖形').click();
  const shown=await p.locator('.overlay-shape strong').first().innerText();const area=Number(shown.replace(/[^\d.]/g,''));assert(area>11000&&area<11300,shown);
  await inp.nth(1).setInputFiles(geo);await p.getByText('沒有標示坐標系').waitFor();assert(await btn('加入 1 個圖形').isDisabled());
  await id('o-role').selectOption('applied');await id('o-crs').selectOption('wgs84');await btn('加入 1 個圖形').click();await p.getByRole('alert').getByText('經緯度範圍').waitFor();
  await id('o-crs').selectOption('twd97-121');await btn('加入 1 個圖形').click();await p.locator('.overlay-shape').nth(1).getByText('圖測 100 平方公尺').waitFor();
  assert.equal(await id('o-source').inputValue(),'','匯入後須清空圖資來源');
  // 底圖預設關閉，開啟後只向國土測繪中心取圖，不帶案件內容
  assert(!reqs.some(r=>r.includes('nlsc')),'未開啟前不應連線');
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
  await p.route('https://wms.nlsc.gov.tw/**',r=>r.request().url().includes('LANDSECT')?r.abort():r.fulfill({contentType:'image/png',body:png}));
  await p.getByLabel('航照圖').check();await p.locator('.area-tool .parcel-map image').first().waitFor();await p.getByText('底圖來源').first().waitFor();
  await p.getByLabel('地段界線').check();await p.getByText('底圖載入失敗').waitFor();
  const base=reqs.filter(r=>r.includes('nlsc'));assert(base.length>0&&base.every(r=>r.startsWith('GET https://wms.nlsc.gov.tw/wms?')&&!decodeURIComponent(r).includes('虛構')));
  await id('o-go').fill('23.7, 120.45');await btn('前往').click();await p.waitForFunction(()=>[...document.querySelectorAll('.area-tool .parcel-map image')].some(i=>decodeURIComponent(i.getAttribute('href')).includes('BBOX=19')));
  await id('o-go').fill('120.45, 23.7');await btn('前往').click();await p.getByRole('alert').getByText('緯度在前').waitFor();
  // 範例、匯出入、帶入試算
  await btn('載入虛構範例').click();const cells=await p.locator('.area-tool .research-head table').innerText();assert(/350/.test(cells)&&/200/.test(cells)&&/150/.test(cells)&&/60/.test(cells));
  await p.getByText('圖測比登記少 5 平方公尺').waitFor();assert.equal(await p.locator('.parcel-map image').count(),0,'本地平面不可疊底圖');
  const dl=async()=>{const [d]=await Promise.all([p.waitForEvent('download'),btn('匯出 JSON').click()]);const q=path.join(S,name+Math.random()+'.json');await d.saveAs(q);return q;};
  const q=await dl();await btn('清除暫存').click();await inp.nth(0).setInputFiles(q);await p.getByText('已匯入 4 個圖形').waitFor();assert.equal(fs.readFileSync(q,'utf8'),fs.readFileSync(await dl(),'utf8'));
  const wide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert(wide<=0,'寬度超出 '+wide);
  await p.screenshot({path:path.join(S,name+'.png'),fullPage:true});if(name==='desktop')await p.pdf({path:path.join(S,'print.pdf'),preferCSSPageSize:true});
  await btn('帶到設施占地比例試算 →').click();await p.getByRole('heading',{level:1,name:'設施占地比例試算'}).waitFor();
  assert.equal(await id('parcels.p2.registered').inputValue(),'1005');assert.equal(await id('parcels.p2.measured').inputValue(),'1000');assert.equal(await id('facilities.f1.allocations.p2').inputValue(),'150');
  await p.reload();assert.equal(unload,1);await p.goto(site+'#/overlay');assert.equal(await p.locator('.overlay-shape').count(),0);
  assert(reqs.every(r=>r.startsWith('GET '+site)||r.includes('blob:')||r.startsWith('GET https://wms.nlsc.gov.tw/wms?')),reqs.join());assert.deepEqual(errs.filter(e=>!e.includes('ERR_FAILED')),[]);console.log(name,'通過');
 }));await b.close();console.log('截圖與列印稿',S);
})().catch(e=>{console.error(e);process.exit(1)});
