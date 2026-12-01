// homepage-feedback-test-homepage.js
// Test homepage - Review the public Dotfiles homepage in its initial state
// PASS: The requested homepage URL remains loaded and main content is visible, with a full-page image for human feedback.
// FAIL: The requested homepage does not load or main content is not visible.
// Generated from plan.ts. Edit the plan, not this file.
// Run: playwright-cli run-code --filename=<abs path to this file>
async (page) => {
  const BASE = "https://zenobi-us.github.io/dotfiles/";
  const SHOTS = "/tmp/collect-evidence-fpb8tS/report/shots";
  const E = [];
  const CAP = {};
  let CURRENT = "homepage.1";
  let lastCapture = {};
  let nativePrompt = '';
  let captureFailed = false;
  let assertionPassed = false;
  const onDialog = async (dialog) => {
    nativePrompt = 'SAFETY STOP ' + CURRENT + ': native ' + dialog.type() + ' dialog; human handling required';
    await dialog.dismiss().catch(() => {});
  };
  page.on('dialog', onDialog);
  const capture = async (shot, sequence) => {
    if (nativePrompt) throw new Error(nativePrompt);
    try { await page.screenshot({ path: SHOTS + '/' + shot.replace(/^shots\//, ''), fullPage: true }); }
    catch (error) { captureFailed = true; throw error; }
    const capturedAt = new Date().toISOString();
    const viewport = await page.evaluate(() => ({width: innerWidth, height: innerHeight, deviceScaleFactor: devicePixelRatio}));
    return { screenshot: shot, capturedAt, viewport, captureSequence: sequence };
  };
  const resolve = async (L) => { try { return await L.evaluate(e => e.outerHTML.slice(0, 120)); } catch { return String(L); } };
  const until = async (check, ms) => {
    const t0 = Date.now();
    for (;;) {
      try { return await check(); }
      catch (e) { if (Date.now() - t0 > ms) throw e; await new Promise((r) => setTimeout(r, 200)); }
    }
  };
  const settle = async (check, ms, shot) => {
    if (shot) {
      lastCapture = await capture(shot, 1);
      E.push({test:"homepage",step:CURRENT,action:'capture',target:'pre-assertion',resolved:'',url:page.url(),...lastCapture,observed:'Captured before expect.',verdict:'',note:''});
    }
    const value = await until(check, ms);
    assertionPassed = true;
    if (shot) lastCapture = await capture(shot.replace('--capture-001.', '--capture-002.'), 2);
    return value;
  };

  try {
  // homepage.1 Open the public Dotfiles homepage without signing in.
  //     Open https://zenobi-us.github.io/dotfiles/.
  CURRENT = "homepage.1"; lastCapture = {}; captureFailed = false; assertionPassed = false;
  if (nativePrompt) throw new Error(nativePrompt);
  await page.evaluate(() => (function(){
    var origins=["https://zenobi-us.github.io"];
    var visible=function(e){var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
    var inspect=function(root){
      var nodes=Array.from(root.querySelectorAll('input,form,dialog,[role="dialog"],h1,h2,h3,[role="heading"],iframe'));
      if(nodes.some(function(e){
        if(!visible(e))return false;
        if(e.tagName==='IFRAME') { try { return !e.contentDocument||inspect(e.contentDocument); } catch { return true; } }
        if(e.tagName==='INPUT')return e.type==='password'||/^(username|current-password|new-password|one-time-code)$/.test(e.autocomplete);
        return /\b(sign\s*in|log\s*in|username|password|passcode|verification code|two.factor|authenticate|credentials?)\b/i.test(e.innerText||'');
      }))return true;
      return Array.from(root.querySelectorAll('*')).some(function(e){return visible(e)&&e.shadowRoot&&inspect(e.shadowRoot);});
    };
    if(inspect(document))throw new Error("SAFETY STOP homepage.1: credential prompt or uninspectable frame; human handling required");
    if(location.href!=='about:blank'&&!origins.includes(location.origin))throw new Error("SAFETY STOP homepage.1: current origin is not approved");
    if(!origins.includes(new URL("https://zenobi-us.github.io/dotfiles/","https://zenobi-us.github.io/dotfiles/").origin))throw new Error("SAFETY STOP homepage.1: navigation origin is not approved");
    if(!true)throw new Error("SAFETY STOP homepage.1: confirmation step is not explicitly approved");
    return 'safe';
  })());
  await page.goto("https://zenobi-us.github.io/dotfiles/");
  await page.evaluate(() => (function(){
    var origins=["https://zenobi-us.github.io"];
    var visible=function(e){var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
    var inspect=function(root){
      var nodes=Array.from(root.querySelectorAll('input,form,dialog,[role="dialog"],h1,h2,h3,[role="heading"],iframe'));
      if(nodes.some(function(e){
        if(!visible(e))return false;
        if(e.tagName==='IFRAME') { try { return !e.contentDocument||inspect(e.contentDocument); } catch { return true; } }
        if(e.tagName==='INPUT')return e.type==='password'||/^(username|current-password|new-password|one-time-code)$/.test(e.autocomplete);
        return /\b(sign\s*in|log\s*in|username|password|passcode|verification code|two.factor|authenticate|credentials?)\b/i.test(e.innerText||'');
      }))return true;
      return Array.from(root.querySelectorAll('*')).some(function(e){return visible(e)&&e.shadowRoot&&inspect(e.shadowRoot);});
    };
    if(inspect(document))throw new Error("SAFETY STOP homepage.1: credential prompt or uninspectable frame; human handling required");
    if(location.href!=='about:blank'&&!origins.includes(location.origin))throw new Error("SAFETY STOP homepage.1: current origin is not approved");
    
    if(!true)throw new Error("SAFETY STOP homepage.1: confirmation step is not explicitly approved");
    return 'safe';
  })());
  if (nativePrompt) throw new Error(nativePrompt); E.push({ test: "homepage", step: "homepage.1", action: "navigate", target: "https://zenobi-us.github.io/dotfiles/", resolved: "", url: page.url(), screenshot: '', ...lastCapture, observed: "Page loaded.", verdict: "", note: "", assertionPassed: false });
  // homepage.2 Confirm the browser remains on the requested homepage.
  //     Confirm the URL matches ^https://zenobi-us\.github\.io/dotfiles/?$.
  CURRENT = "homepage.2"; lastCapture = {}; captureFailed = false; assertionPassed = false;
  if (nativePrompt) throw new Error(nativePrompt);
  await page.evaluate(() => (function(){
    var origins=["https://zenobi-us.github.io"];
    var visible=function(e){var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
    var inspect=function(root){
      var nodes=Array.from(root.querySelectorAll('input,form,dialog,[role="dialog"],h1,h2,h3,[role="heading"],iframe'));
      if(nodes.some(function(e){
        if(!visible(e))return false;
        if(e.tagName==='IFRAME') { try { return !e.contentDocument||inspect(e.contentDocument); } catch { return true; } }
        if(e.tagName==='INPUT')return e.type==='password'||/^(username|current-password|new-password|one-time-code)$/.test(e.autocomplete);
        return /\b(sign\s*in|log\s*in|username|password|passcode|verification code|two.factor|authenticate|credentials?)\b/i.test(e.innerText||'');
      }))return true;
      return Array.from(root.querySelectorAll('*')).some(function(e){return visible(e)&&e.shadowRoot&&inspect(e.shadowRoot);});
    };
    if(inspect(document))throw new Error("SAFETY STOP homepage.2: credential prompt or uninspectable frame; human handling required");
    if(location.href!=='about:blank'&&!origins.includes(location.origin))throw new Error("SAFETY STOP homepage.2: current origin is not approved");
    
    if(!true)throw new Error("SAFETY STOP homepage.2: confirmation step is not explicitly approved");
    return 'safe';
  })());
  { const U = await settle(async () => { const U = page.url();
    if (!new RegExp("^https://zenobi-us\\.github\\.io/dotfiles/?$").test(U)) throw new Error("ASSERT FAIL homepage.2: expected URL to match ^https://zenobi-us\\.github\\.io/dotfiles/?$, got " + U);
    return U; }, 5000, "");
  if (nativePrompt) throw new Error(nativePrompt); E.push({ test: "homepage", step: "homepage.2", action: "assert", target: "url ~ ^https://zenobi-us\\.github\\.io/dotfiles/?$", resolved: U, url: page.url(), screenshot: '', ...lastCapture, observed: "URL matched: " + U, verdict: "", note: "", assertionPassed: true }); }
  // homepage.3 Confirm the homepage main content is visible.
  //     Confirm main is present.
  CURRENT = "homepage.3"; lastCapture = {}; captureFailed = false; assertionPassed = false;
  if (nativePrompt) throw new Error(nativePrompt);
  await page.evaluate(() => (function(){
    var origins=["https://zenobi-us.github.io"];
    var visible=function(e){var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
    var inspect=function(root){
      var nodes=Array.from(root.querySelectorAll('input,form,dialog,[role="dialog"],h1,h2,h3,[role="heading"],iframe'));
      if(nodes.some(function(e){
        if(!visible(e))return false;
        if(e.tagName==='IFRAME') { try { return !e.contentDocument||inspect(e.contentDocument); } catch { return true; } }
        if(e.tagName==='INPUT')return e.type==='password'||/^(username|current-password|new-password|one-time-code)$/.test(e.autocomplete);
        return /\b(sign\s*in|log\s*in|username|password|passcode|verification code|two.factor|authenticate|credentials?)\b/i.test(e.innerText||'');
      }))return true;
      return Array.from(root.querySelectorAll('*')).some(function(e){return visible(e)&&e.shadowRoot&&inspect(e.shadowRoot);});
    };
    if(inspect(document))throw new Error("SAFETY STOP homepage.3: credential prompt or uninspectable frame; human handling required");
    if(location.href!=='about:blank'&&!origins.includes(location.origin))throw new Error("SAFETY STOP homepage.3: current origin is not approved");
    
    if(!true)throw new Error("SAFETY STOP homepage.3: confirmation step is not explicitly approved");
    return 'safe';
  })());
  { const L = page.locator("main");
    const T = await settle(async () => {
      if (await L.count() === 0) throw new Error("ASSERT FAIL homepage.3: main not found");
      const T = (await L.first().textContent() || '').trim();
      return T; }, 5000, "");
    const R = await resolve(L.first());
  if (nativePrompt) throw new Error(nativePrompt); E.push({ test: "homepage", step: "homepage.3", action: "assert", target: "main", resolved: R, url: page.url(), screenshot: '', ...lastCapture, observed: "Present, as required.", verdict: "", note: "", assertionPassed: true }); }
  // homepage.4 Capture the complete homepage for feedback without activating any controls.
  //     Wait for main to render.
  CURRENT = "homepage.4"; lastCapture = {}; captureFailed = false; assertionPassed = false;
  if (nativePrompt) throw new Error(nativePrompt);
  await page.evaluate(() => (function(){
    var origins=["https://zenobi-us.github.io"];
    var visible=function(e){var r=e.getBoundingClientRect();var s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none';};
    var inspect=function(root){
      var nodes=Array.from(root.querySelectorAll('input,form,dialog,[role="dialog"],h1,h2,h3,[role="heading"],iframe'));
      if(nodes.some(function(e){
        if(!visible(e))return false;
        if(e.tagName==='IFRAME') { try { return !e.contentDocument||inspect(e.contentDocument); } catch { return true; } }
        if(e.tagName==='INPUT')return e.type==='password'||/^(username|current-password|new-password|one-time-code)$/.test(e.autocomplete);
        return /\b(sign\s*in|log\s*in|username|password|passcode|verification code|two.factor|authenticate|credentials?)\b/i.test(e.innerText||'');
      }))return true;
      return Array.from(root.querySelectorAll('*')).some(function(e){return visible(e)&&e.shadowRoot&&inspect(e.shadowRoot);});
    };
    if(inspect(document))throw new Error("SAFETY STOP homepage.4: credential prompt or uninspectable frame; human handling required");
    if(location.href!=='about:blank'&&!origins.includes(location.origin))throw new Error("SAFETY STOP homepage.4: current origin is not approved");
    
    if(!true)throw new Error("SAFETY STOP homepage.4: confirmation step is not explicitly approved");
    return 'safe';
  })());
  { const L = page.locator("main");
    await L.first().waitFor({ state: 'attached', timeout: 30000 });
    const R = await resolve(L.first());
  lastCapture = await capture("shots/step-homepage-004-homepage-initial--capture-001.png", 1);
  if (nativePrompt) throw new Error(nativePrompt); E.push({ test: "homepage", step: "homepage.4", action: "wait", target: "main", resolved: R, url: page.url(), screenshot: '', ...lastCapture, observed: "Rendered.", verdict: "", note: "", assertionPassed: false }); }

    return { records: E };
  } catch (error) {
    const message = nativePrompt || String(error?.message || error);
    return { records: E, failure: { step: CURRENT, message, blocked: message.includes('SAFETY STOP'), captureFailed, assertionPassed } };
  }
  finally { page.off('dialog', onDialog); }
}