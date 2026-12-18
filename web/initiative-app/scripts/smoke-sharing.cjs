// Exercise the real Pages function with a temporary SQLite database and isolated storage.
const {chromium,expect}=require("@playwright/test");
const fs=require("node:fs");
const path=require("node:path");
const origin=process.argv[2]||"http://127.0.0.1:8765";
const root=path.resolve(__dirname,"../../..");
(async()=>{
  const {onRequest}=await import("../../../functions/api/initiative.js");
  const browser=await chromium.launch({channel:"chrome"});
  const {DatabaseSync}=require("node:sqlite");
  const db=new DatabaseSync(":memory:");
  const env={INITIATIVE:{prepare(sql){
    const query=db.prepare(sql);
    let params=[];
    return {bind(...values){params=values;return this},first:()=>query.get(...params),run:()=>query.run(...params)};
  }}};
  const rows=()=>db.prepare("SELECT payload FROM initiative_views").all();
  async function isolated(){
    const ctx=await browser.newContext({viewport:{width:1366,height:768}});
    await ctx.route("**/*",async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin)return route.abort();
      if(u.pathname!=="/api/initiative")return route.continue();
      const request=new Request(req.url(),{method:req.method(),headers:req.headers(),body:req.postData()||undefined});
      const result=await onRequest({request,env});
      return route.fulfill({status:result.status,contentType:"application/json",body:await result.text()});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(7500);
    page.on("pageerror",error=>console.error(error));
    return page;
  }
  try{
    const gm=await isolated(),viewer=await isolated();
    await gm.goto(origin+"/initiative/",{waitUntil:"networkidle"});
    await gm.getByRole("button",{name:"Ajouter des combattants",exact:true}).click();
    const lib=gm.locator(".v2-library");
    await lib.getByRole("button",{name:"PNJs",exact:true}).first().click();
    const npc=JSON.parse(fs.readFileSync(path.join(root,"plans/imports/choufleur.json"),"utf8"));
    await lib.getByLabel("Coller une fiche JSON").fill(JSON.stringify(npc));
    await lib.getByRole("button",{name:"Importer le JSON"}).click();
    await lib.getByRole("button",{name:"Ajouter au combat",exact:true}).click();
    await lib.getByRole("button",{name:"Fermer la gestion"}).click();
    await gm.locator(".combatant__selection-button").first().click();
    const sheet=gm.locator(".right-column");
    await sheet.getByRole("button",{name:"Notes",exact:true}).click();
    await sheet.getByLabel("Notes du combattant").fill("SECRET-MJ");
    await sheet.getByRole("button",{name:"Notes",exact:true}).click();
    await sheet.getByRole("button",{name:"Modifier cette instance"}).click();
    const editor=gm.locator(".c-native-editor");
    await expect(editor).toContainText("Modifier cette instance");
    await editor.locator("summary").filter({hasText:"Identité"}).first().click();
    await editor.getByLabel("Nom",{exact:true}).first().fill("Choufleur test");
    await gm.getByRole("button",{name:"Enregistrer la fiche"}).first().click();
    await expect(sheet.locator(".c-sheet-name")).toContainText("Choufleur test");
    await gm.getByRole("button",{name:"Démarrer",exact:true}).first().click();
    await expect(gm.locator("tr.combatant.active")).toHaveCount(1);
    await gm.screenshot({path:path.join(root,".codex-runtime/initiative-active.png")});
    await gm.locator(".fa-users").first().click();
    await gm.getByRole("button",{name:"Partager à distance"}).click();
    const input=gm.getByLabel("Lien joueur");
    const link=await input.inputValue();
    expect(link).toMatch(/#live=[a-f0-9]{64}$/);
    expect(JSON.stringify(rows())).not.toContain("SECRET-MJ");
    await viewer.goto(link);
    await expect(viewer.locator("body")).toContainText("Choufleur");
    await sheet.locator(".v2-health-trigger").click();
    await gm.getByLabel("Valeur des PV").fill("104");
    await gm.getByLabel("Valeur des PV").press("Enter");
    await expect(sheet.locator(".c-sheet-health")).toContainText("270/370");
    await expect(viewer.locator("body")).toContainText("Wounded");
    await gm.locator(".v2-journal").getByRole("button",{name:"Précédent"}).click();
    await expect(viewer.locator("body")).toContainText("Healthy");
    await gm.getByRole("button",{name:"Arrêter le partage"}).click();
    await expect(viewer.locator("#playerview__container")).toHaveAttribute("data-offline",/reconnexion/);
    await expect.poll(()=>rows().length).toBe(0);
    console.log("PASS partage isolé, confidentialité, PV, annulation et révocation");
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
