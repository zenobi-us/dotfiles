async ({page}, origin, run) => {
  const base='/dotfiles';
  const ternModule=base+'/modules/shells-tern/';
  const ternItem=ternModule+'items/tern-setup/';
  const ternGuide=ternItem+'how-to/';
  const bundle=base+'/bundles/developer/';
  const policyGuide=bundle+'skill/worktree/how-to/';
  const nav=async (href, scope='main', key=false)=>{
    const selector=`${scope} a[href="${href}"]`;
    await page.waitForSelector(selector,{visible:true,timeout:5000});
    if(key){ await page.focus(selector); await page.keyboard.press('Enter'); }
    else await page.click(selector);
    await page.waitForFunction(want=>location.pathname===want,{timeout:5000},href);
    return {path:new URL(page.url()).pathname,input:key?'Enter':'click'};
  };
  const open=async path=>{
    const response=await page.goto(origin+path,{waitUntil:'load',timeout:10000});
    const status=response?.status();
    if(status!==200 && status!==304) throw Error(`${path}: HTTP ${status}`);
    return {path,status};
  };
  const read=async (heading,width)=>{
    await page.waitForSelector('main h1',{visible:true,timeout:5000});
    const view=await page.evaluate(async()=>{
      await document.fonts.ready;
      const h=document.querySelector('main h1'); const r=h.getBoundingClientRect();
      return {heading:h.textContent.trim(),width:innerWidth,scrollWidth:document.documentElement.scrollWidth,
        headingFits:r.x>=0&&r.right<=innerWidth,brokenImages:[...document.images].filter(i=>i.complete&&!i.naturalWidth).map(i=>i.src)};
    });
    if(view.heading!==heading||view.width!==width||view.scrollWidth>width||!view.headingFits||view.brokenImages.length) throw Error(JSON.stringify(view));
    return view;
  };
  await page.setCacheEnabled(false);
  const routes=[]; const results=[];
  for(const width of [1280,390]){
    await page.setViewport({width,height:900});
    routes.push(await open(base+'/modules/'));
    const navigation=[await nav(ternModule),await nav(ternItem),await nav(ternGuide,'article')];
    const tern=await read('Tern configuration and plugin links: how-to',width);
    const recoveryHeading=await page.evaluate(()=>[...document.querySelectorAll('article h2')].find(h=>h.textContent.includes('Roll back the whole setup'))?.id??null);
    if(!recoveryHeading) throw Error('Missing rollback heading');
    const rollback=await page.$eval('article',a=>a.innerText);
    const expected=['record the ID of every plugin','earlier changes remain','tern plugin link "$previous_target"','tern plugin unlink "$plugin_id"','each target matches exactly','links recorded as absent are absent','After the record matches'];
    const positions=expected.map(s=>rollback.indexOf(s));
    if(positions.some((p,i)=>p<0||(i>0&&p<=positions[i-1]))) throw Error('Missing or misordered rollback detail: '+JSON.stringify(positions));
    await page.screenshot({path:`${run}/tern-guide-${width}.png`,fullPage:true});
    navigation.push(await nav(ternItem,'article',width===390));
    await read('Tern configuration and plugin links',width);
    routes.push(await open(base+'/modules/devtools-agent/'));
    navigation.push(await nav(bundle));
    const bundleView=await read('developer',width);
    navigation.push(await nav(policyGuide));
    const guide=await read('Configure and inspect worktree phases',width);
    const policyHref=await page.$eval('main a[href$="/references/configuration.md#sessions-and-entrypoints"]',a=>a.getAttribute('href'));
    const expectedHref='https://github.com/zenobi-us/dotfiles/blob/master/mise/conf.d/devtools-agent/bundles/developer/skills/git/worktree/references/configuration.md#sessions-and-entrypoints';
    if(policyHref!==expectedHref) throw Error(`Wrong policy href: ${policyHref}`);
    await page.screenshot({path:`${run}/phase-guide-${width}.png`,fullPage:true});
    results.push({width,navigation,tern,rollback:{heading:recoveryHeading,orderedText:expected},bundle:bundleView,guide,policyHref});
  }
  return {engine:'managed Chromium',origin,routes,results};
}
