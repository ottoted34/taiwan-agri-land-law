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
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
  let broken=false;
  await p.route('https://wms.nlsc.gov.tw/**',r=>broken?r.abort():r.fulfill({contentType:'image/png',body:png}));
  await p.route('https://api.nlsc.gov.tw/**',r=>r.fulfill({contentType:'text/xml',headers:{'access-control-allow-origin':'*'},body:r.request().url().includes('ListTown')?'<townItems><townItem><towncode>B01</towncode><townname>虛構區</townname></townItem></townItems>':'<sectItems><sectItem><sectcode>2013</sectcode><sectstr>虛構段</sectstr></sectItem></sectItems>'}));
  // 地段地號搜尋：開官方圖臺，再貼回經緯度
  assert(!reqs.some(r=>r.includes('nlsc')),'未操作前不應連線');
  await id('l-county').selectOption('B');await id('l-town').selectOption('B01');await id('l-section').selectOption('2013');
  await id('l-no').fill('12345');await p.getByText('地號請填').waitFor();await id('l-no').fill('342');
  assert.equal(await p.getByRole('link',{name:'在官方地圖標出這筆土地'}).getAttribute('href'),'https://maps.nlsc.gov.tw/goland/B/201303420000/PHOTO2_B/DMAPS');
  assert.equal(await id('o-zone').inputValue(),'121');assert(!reqs.some(r=>r.includes('0342')),'地號不應自動送出');
  await id('o-go').fill('虛構');await btn('到這個位置並開啟航照').click();await p.getByRole('alert').getByText('請貼上經緯度').waitFor();
  await id('o-go').fill('經緯度WGS84:120.634131,24.153282 (度)');await btn('到這個位置並開啟航照').click();
  const map=p.locator('.area-tool .parcel-map');await p.waitForFunction(()=>decodeURIComponent(document.querySelector('.area-tool .parcel-map image')?.getAttribute('href')||'').includes('BBOX=212'));
  assert(await p.getByLabel('航照圖').isChecked());
  const tap=async(...pts)=>{for(const [x,y] of pts){await map.scrollIntoViewIfNeeded();const b=await map.boundingBox();await map.click({position:{x:b.width*x,y:b.height*y}});}};
  await btn('量長度（畫線段）').click();await tap([.3,.6],[.5,.6]);await p.getByText('目前長度').waitFor();await btn('完成線段').click();await p.getByText('已記錄線段').waitFor();
  await btn('量面積（畫圖形）').click();await tap([.3,.6],[.5,.6],[.5,.8]);await p.getByText('目前面積').waitFor();
  // 拖曳只移動地圖，不會多點一個點
  const box=await map.boundingBox();const before=await p.locator('.area-tool .parcel-map image').first().getAttribute('href');
  await p.mouse.move(box.x+box.width*.6,box.y+box.height*.5);await p.mouse.down();await p.mouse.move(box.x+box.width*.5,box.y+box.height*.45,{steps:4});await p.mouse.up();
  await p.waitForFunction(h=>document.querySelector('.area-tool .parcel-map image').getAttribute('href')!==h,before);assert.equal(await p.locator('.area-tool .draft-point').count(),3,'拖曳不應加點');
  await btn('完成圖形').click();await id('s.s1.name').waitFor();assert.equal(await id('s.s1.source').inputValue(),'依國土測繪中心航照圖點選');
  assert.equal(await p.locator('.line-list li').count(),1);await btn('清除暫存').click();
  // 搜尋過的地籍帶入試算
  await id('l-no').fill('342-1');await btn('量面積（畫圖形）').click();assert.equal(await id('o-name').inputValue(),'虛構段 342-1');await p.getByText('改用輸入坐標').click();await id('o-points').fill('212800,2672000\n212850,2672000\n212850,2672060');await btn('完成圖形').click();
  await btn('帶到設施占地比例試算 →').click();assert.equal(await id('parcels.p1.section').inputValue(),'虛構段');assert.equal(await id('parcels.p1.child').inputValue(),'0001');await btn('清除暫存').click();await p.goto(site+'#/overlay');await btn('清除暫存').click();
  const add=async(n,pts)=>{if(await btn('量面積（畫圖形）').getAttribute('aria-pressed')!=='true')await btn('量面積（畫圖形）').click();await id('o-name').fill(n);if(!await id('o-points').isVisible())await p.getByText('改用輸入坐標').click();await id('o-points').fill(pts);await btn('完成圖形').click();};
  // 兩個 100 ㎡重疊 20 ㎡
  await id('o-zone').selectOption('local');
  await add('甲','0,0\n10,0\n10,10\n0,10');await add('乙','8,0\n18,0\n18,10\n8,10');
  await p.getByLabel('選取運算').nth(0).check();await p.getByLabel('選取運算').nth(1).check();
  for(const [op,v] of [['union','180'],['intersection','20'],['difference','80']]){await id('o-op').selectOption(op);await btn('計算',{exact:true}).click();await p.locator('.area-tool .area-status').getByText(`面積　${v} 平方公尺`).waitFor();}
  await p.getByText('重疊 20 平方公尺').first().waitFor();
  await add('錯','0,0\n10,10\n10,0\n0,10');await p.getByRole('alert').getByText('交叉').waitFor();await btn('取消',{exact:true}).click();
  // KML 固定 WGS84，GeoJSON 未標示時須自行選擇
  await btn('清除暫存').click();await id('o-zone').selectOption('121');
  const inp=p.locator('.area-file input');await inp.nth(1).setInputFiles(kml);await p.getByText('讀到 1 個面').waitFor();assert(await id('o-crs').isDisabled());await btn('加入 1 個圖形').click();
  const shown=await p.locator('.overlay-shape strong').first().innerText();const area=Number(shown.replace(/[^\d.]/g,''));assert(area>11000&&area<11300,shown);
  await inp.nth(1).setInputFiles(geo);await p.getByText('沒有標示坐標系').waitFor();assert(await btn('加入 1 個圖形').isDisabled());
  await id('o-frole').selectOption('applied');await id('o-crs').selectOption('wgs84');await btn('加入 1 個圖形').click();await p.getByRole('alert').getByText('經緯度範圍').waitFor();
  await id('o-crs').selectOption('twd97-121');await btn('加入 1 個圖形').click();await p.locator('.overlay-shape').nth(1).getByText('圖測 100 平方公尺').waitFor();
  await btn('量面積（畫圖形）').click();await add('手填','250100,2655033\n250110,2655033\n250110,2655043');assert.equal(await id('s.s3.source').inputValue(),'自行繪製或輸入坐標');
  // 底圖預設關閉，只帶畫面範圍。載入失敗時仍可量測
  assert.equal(await p.locator('.parcel-map image').count(),0);broken=true;await p.getByLabel('地段界線').check();await p.getByText('底圖載入失敗').waitFor();
  assert(reqs.filter(r=>r.includes('nlsc')).every(r=>/^GET https:\/\/(wms\.nlsc\.gov\.tw\/wms\?|api\.nlsc\.gov\.tw\/other\/List)/.test(r)&&!decodeURIComponent(r).includes('虛構')));
  // 範例、匯出入、帶入試算
  await btn('載入虛構範例').click();await p.locator('.line-list').getByText('50 公尺').waitFor();const cells=await p.locator('.area-tool .research-head table').innerText();assert(/350/.test(cells)&&/200/.test(cells)&&/150/.test(cells)&&/60/.test(cells));
  await p.getByText('圖測比登記少 5 平方公尺').waitFor();assert.equal(await p.locator('.parcel-map image').count(),0,'本地平面不可疊底圖');
  const dl=async()=>{const [d]=await Promise.all([p.waitForEvent('download'),btn('匯出 JSON').click()]);const q=path.join(S,name+Math.random()+'.json');await d.saveAs(q);return q;};
  const q=await dl();await btn('清除暫存').click();await inp.nth(0).setInputFiles(q);await p.getByText('已匯入 4 個圖形').waitFor();assert.equal(fs.readFileSync(q,'utf8'),fs.readFileSync(await dl(),'utf8'));
  const wide=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);assert(wide<=0,'寬度超出 '+wide);
  await p.screenshot({path:path.join(S,name+'.png'),fullPage:true});if(name==='desktop')await p.pdf({path:path.join(S,'print.pdf'),preferCSSPageSize:true});
  await btn('帶到設施占地比例試算 →').click();await p.getByRole('heading',{level:1,name:'設施占地比例試算'}).waitFor();
  assert.equal(await id('parcels.p2.registered').inputValue(),'1005');assert.equal(await id('parcels.p2.measured').inputValue(),'1000');assert.equal(await id('facilities.f1.allocations.p2').inputValue(),'150');
  await p.reload();assert.equal(unload,1);await p.goto(site+'#/overlay');assert.equal(await p.locator('.overlay-shape').count(),0);
  assert(reqs.every(r=>r.startsWith('GET '+site)||r.includes('blob:')||r.includes('nlsc.gov.tw/')),reqs.join());assert.deepEqual(errs.filter(e=>!e.includes('ERR_FAILED')),[]);console.log(name,'通過');
 }));await b.close();console.log('截圖與列印稿',S);
})().catch(e=>{console.error(e);process.exit(1)});
