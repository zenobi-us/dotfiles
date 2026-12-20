(() => {
  const article = document.querySelector('main');
  const heading = article.querySelector('h1');
  const rollback = [...article.querySelectorAll('h2')].find(h => h.textContent.trim() === 'Roll back the whole setup');
  const code = [...article.querySelectorAll('pre')];
  const text = article.innerText;
  const notes = ['Back up the', 'byte for byte', 'If the target or manifest is missing, or the ID differs, stop.', 'It does not restore the packages or reload Tern.'];
  const index = notes.map(note => text.indexOf(note));
  return {
    path: location.pathname,
    title: heading.textContent.trim(),
    h1Count: article.querySelectorAll('h1').length,
    width: innerWidth,
    pageWidth: document.documentElement.scrollWidth,
    rollbackId: rollback.id,
    rollbackOrdered: index.every((pos, i) => pos >= 0 && (i === 0 || pos > index[i - 1])),
    scripts: code.map(pre => pre.textContent.trimEnd()),
    codeLayout: code.map(pre => ({
      width: pre.clientWidth,
      scrollWidth: pre.scrollWidth,
      whiteSpace: getComputedStyle(pre).whiteSpace,
      fitsViewport: pre.getBoundingClientRect().right <= innerWidth,
    })),
    brokenImages: [...article.querySelectorAll('img')].filter(img => img.complete && !img.naturalWidth).map(img => img.src),
  };
})()
