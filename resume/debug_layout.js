const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: "new" });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });
  
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });
  
  // Click "Start Fresh" to initialize empty state
  await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll('button'));
    const startBtn = buttons.find(b => b.textContent && b.textContent.includes('Start Fresh'));
    if (startBtn) startBtn.click();
  });
  
  await page.waitForNavigation({ waitUntil: 'networkidle0' }).catch(e => console.log('Navigation wait timeout'));
  await new Promise(r => setTimeout(r, 2000)); // give it a sec to settle
  
  const layout = await page.evaluate(() => {
    const getRect = (id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { width: r.width, height: r.height, flex: el.style.flex, flexGrow: el.style.flexGrow, flexBasis: el.style.flexBasis };
    };
    const panes = {
        left: getRect('left-pane'),
        center: getRect('center-pane'),
        right: getRect('right-pane'),
    }
    
    // Check if right pane has content
    const rightPaneEl = document.getElementById('right-pane');
    const content = rightPaneEl ? rightPaneEl.innerText.substring(0, 100) : null;
    
    return { panes, content };
  });
  
  console.log(JSON.stringify(layout, null, 2));
  
  await browser.close();
})();
