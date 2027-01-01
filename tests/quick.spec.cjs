// Browser matrix for the standalone release. No backend or dev server required.
const {test, expect} = require('@playwright/test');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const tools = require('../app/static/quick-tools.js');
const url = pathToFileURL(path.resolve(__dirname,'../docs/NetworkBench.html')).href;
for (const width of [375,1366]) {
  test('offline examples and clear-all at '+width+'px', async ({page,context}) => {
    await page.setViewportSize({width,height:800});
    // WebKit's offline emulation also blocks file: navigation. Deny network
    // requests from the start, then exercise the loaded file in offline mode.
    const requests=[];
    await context.route(/^https?:/, route=>{
      requests.push(route.request().url());
      return route.abort();
    });
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto(url);
    await context.setOffline(true);
    for(const t of tools) {
      await page.getByRole('button',{name:t.name,exact:true}).click();
      await page.locator('#sample').click();
      await expect(page.locator('#summary')).toHaveText(t.run(t.a,t.b).title);
      await expect(page.locator('#results')).toBeVisible();
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
    }
    page.once('dialog',d=>d.accept());
    await page.locator('#reset').click();
    await page.locator('[data-id="route"]').click();
    await expect(page.locator('#a')).toHaveValue('');
    await expect(page.locator('#b')).toHaveValue('');
    expect(errors).toEqual([]);
    expect(requests).toEqual([]);
  });
}
test('local file input, literal rendering, download and stale results',async({page})=>{
  await page.goto(url+'#logs');
  const picker=page.waitForEvent('filechooser');
  await page.locator('[data-read="a"]').click();
  await (await picker).setFiles({name:'events.txt',mimeType:'text/plain',buffer:Buffer.from('peer <b>down</b>\r\nup')});
  await expect(page.locator('#a')).toHaveValue(/peer/);
  await page.locator('#b').fill('down');
  await page.locator('#run').click();
  await expect(page.locator('tbody')).toContainText('peer <b>down</b>');
  await expect(page.locator('tbody b')).toHaveCount(0);
  const event=page.waitForEvent('download');
  await page.locator('#download').click();
  expect((await event).suggestedFilename()).toBe('networkbench-logs.json');
  await page.locator('#b').fill('up');
  await expect(page.locator('#results')).toBeHidden();
});
