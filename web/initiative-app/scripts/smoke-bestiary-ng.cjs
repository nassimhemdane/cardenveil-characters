const {chromium,expect}=require('@playwright/test');
const origin=process.argv[2]||'http://127.0.0.1:8766';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/bestiaire/?collection=ng');
  const filter=page.getByLabel("Collection",{exact:true});
  const cards=page.locator('.bestiaire-item');
  await expect(cards).toHaveCount(238);
  await filter.selectOption('solo');
  await expect(cards).toHaveCount(225);
  await filter.selectOption('parts');
  await expect(cards).toHaveCount(13);
  await page.goto(origin+'/bestiaire/abyss-watcher/');
  const portrait=page.locator('img.hero-portrait');
  expect(await portrait.evaluate(i=>i.naturalWidth)).toBeGreaterThan(0);
  await page.getByText('Fiche PDF',{exact:true}).click();
  await expect(page.locator('.creature-print img')).toBeVisible();
  await page.goto(origin+'/initiative/?pnj=abyss-watcher');
  await expect(page.locator('tr.combatant').first()).toContainText('Abyss Watcher',{timeout:15000});
  await expect(page.locator('tr.combatant img[src*="black-knight-helm"]').first()).toBeVisible();
  await page.getByRole('button',{name:'Ajouter des combattants',exact:true}).click();
  const lib=page.locator('.v2-library');
  await lib.getByLabel('Rechercher un combattant').fill('Cardenveil NG');
  await expect(lib.locator('.v2-library-rows>div')).toHaveCount(238);
  await expect(lib.locator('.initiative-thumb')).toHaveCount(238);
  await lib.getByLabel('Rechercher un combattant').fill('Tortue protectrice');
  await lib.getByRole('button',{name:/Ajouter Tortue protectrice/i}).first().click();
  await expect(page.locator('tr.combatant')).toHaveCount(2);
  expect(errors).toEqual([]);
  console.log('OK 238 fiches, 225 autonomes, 13 modules, portraits, PDF et combat.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;});
