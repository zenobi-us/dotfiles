async (page) => {
  const origin = new URL(page.url()).origin;
  const overview = '/dotfiles/modules/shells-tern/items/tern-setup/';
  const howto = `${overview}how-to/`;
  const routeErrors = [];
  page.on('pageerror', error => routeErrors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && message.location().url !== `${origin}/favicon.ico`) {
      routeErrors.push({ message: message.text(), url: message.location().url });
    }
  });
  const check = (ok, reason) => { if (!ok) throw new Error(reason); };
  const read = async (heading) => {
    const h = page.locator('main h1').first();
    await h.waitFor({ state: 'visible', timeout: 5000 });
    const result = await h.evaluate(async (el) => {
      await document.fonts.ready;
      const rect = el.getBoundingClientRect();
      return {
        heading: el.textContent?.trim(), title: document.title, width: innerWidth,
        fits: rect.left >= 0 && rect.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth,
        broken: Array.from(document.images).filter(i => i.complete && !i.naturalWidth).map(i => i.src),
      };
    });
    check(result.heading === heading, `Expected ${heading}; got ${result.heading} at ${page.url()}`);
    return result;
  };
  const open = async (path) => {
    const response = await page.goto(origin + path);
    check(response?.status() === 200, `GET ${path}: ${response?.status()}`);
  };
  const follow = async (link, path) => {
    const href = await link.getAttribute('href');
    check(href === path, `Expected ${path}, got ${href}`);
    const response = page.waitForResponse(r => r.request().isNavigationRequest() && r.url() === origin + path);
    await link.click();
    const status = (await response).status();
    await page.waitForURL(origin + path, { waitUntil: 'load', timeout: 5000 });
    check(status === 200 && page.url() === origin + path, `Click ${href}: ${status} ${page.url()}`);
    return { href, status };
  };
  const results = [];
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await open('/dotfiles/modules/');
    const modulePath = '/dotfiles/modules/shells-tern/';
    const moduleLink = await follow(page.locator(`main a[href="${modulePath}"]`), modulePath);
    const itemLink = await follow(page.getByRole('link', { name: /^Tern configuration and plugin links\b/ }), overview);
    const toGuide = await follow(page.locator('article').getByRole('link', { name: 'Link and verify the local Tern plugins', exact: true }), howto);
    const tern = await read('Tern configuration and plugin links: how-to');
    await page.screenshot({ path: `tern-guide-${width}.png`, fullPage: true });
    const toOverview = await follow(page.locator('article').getByRole('link', { name: 'Tern configuration and plugin links', exact: true }), overview);
    await read('Tern configuration and plugin links');

    const ideaPath = '/dotfiles/bundles/matt-pocock/skill/capturing-ideas/how-to/';
    await open(ideaPath);
    const idea = await read('Capture an idea');
    await page.screenshot({ path: `capture-an-idea-${width}.png`, fullPage: true });

    await open('/dotfiles/modules/devtools-agent/');
    const bundlePath = '/dotfiles/bundles/developer/';
    await follow(page.locator(`main a[href="${bundlePath}"]`).first(), bundlePath);
    const phasePath = '/dotfiles/bundles/developer/skill/worktree/how-to/';
    await follow(page.locator(`main a[href="${phasePath}"]`).first(), phasePath);
    const phase = await read('Configure and inspect worktree phases');
    await page.screenshot({ path: `phase-guide-${width}.png`, fullPage: true });
    for (const report of [tern, idea, phase]) {
      check(report.width === width && report.fits && !report.broken.length, JSON.stringify(report));
    }
    results.push({ width, moduleLink, itemLink, toGuide, tern, toOverview, idea, phase });
  }
  check(!routeErrors.length, JSON.stringify(routeErrors));
  return { results, routeErrors };
}
