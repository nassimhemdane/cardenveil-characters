const {chromium,expect}=require('@playwright/test');
const path=require('path');
const origin=process.argv[2]||'http://127.0.0.1:8766';
const artifact=name=>path.resolve(__dirname,'../../../.codex-runtime',name);
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const page=await browser.newPage({viewport:{width:1250,height:890}});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/bestiaire/');
    await expect(page.locator('.npc-mark img').first()).toBeVisible();
    await page.goto(origin+'/bestiaire/choufleur/');
    const icon=page.locator('.capacity .npc-icon').first();
    await expect(icon).toBeVisible();
    await icon.scrollIntoViewIfNeeded();
    await page.locator('.capacity').first().screenshot({path:artifact('npc-card.png')});
    await page.getByText('Fiche PDF',{exact:true}).click();
    await expect(page.locator('body')).toHaveAttribute('data-ready','true');
    await expect(page.locator('.creature-print img')).toBeVisible();
    await page.screenshot({path:artifact('npc-preview.png')});
    await page.pdf({path:artifact('npc-chrome.pdf'),preferCSSPageSize:true,printBackground:true});
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('.npc-download').click()]);
    expect(download.suggestedFilename()).toBe('choufleur.pdf');
    await page.locator('#blank-button').click();
    await expect(page.locator('.unfilled')).toBeVisible();
    await expect(page.locator('.npc-download')).toBeHidden();
    await page.locator('#blank-button').click();
    await expect(page.locator('.creature-print img')).toBeVisible();
    await page.selectOption('#print-view','cards');
    await expect(page.locator('.card-front img').first()).toBeVisible();
    await page.selectOption('#print-view','sheet');
    await expect(page.locator('.creature-print img')).toBeVisible();
    await page.goto(origin+'/print.html?creature=tiamat');
    await expect(page.locator('.creature-print img')).toBeVisible();
    for(const url of ['/print.html?character=choufleur','/en/print.html?creature=choufleur','/print.html?creature=choufleur']){
      await page.goto(origin+url);
      await expect(page.locator('.creature-print img')).toBeVisible();
      await expect(page.locator('.npc-download')).toHaveAttribute('href','/pdfs/bestiaire/choufleur.pdf');
    }
    await page.goto(origin+'/print.html?character=agaric');
    await expect(page.locator('body')).toHaveAttribute('data-ready','true');
    await expect(page.locator('.a4').first()).toBeVisible();
    expect(errors).toEqual([]);
    console.log("OK catalogue, fiche, aperçu, impression, téléchargement, vierge, cartes, Tiamat et PJ");
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
