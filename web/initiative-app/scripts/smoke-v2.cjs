const { chromium, expect } = require("@playwright/test");
const fs = require("fs"),
  path = require("path");
const root = path.resolve(__dirname, "../../..");
const origin = process.argv[2] || "http://127.0.0.1:8765";
const artifacts = path.join(root, ".codex-runtime");
fs.mkdirSync(artifacts, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 }
    });
    await context.route("**/*", route =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort()
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${origin}/initiative/`, { waitUntil: "networkidle" });
    const library = page.locator(".v2-library"),
      sheet = page.locator(".right-column");
    const controls = page.locator(".v2-combat-controls"),
      dice = page.locator(".v2-dice-area"),
      journal = page.locator(".v2-journal");
    async function openLibrary() {
      if (!(await library.isVisible()))
        await page
          .getByRole("button", { name: "Ajouter des combattants", exact: true })
          .click();
    }
    async function closeLibrary() {
      if (await library.isVisible())
        await library
          .getByRole("button", { name: "Fermer la gestion" })
          .click();
    }
    async function importNpc(npc) {
      await openLibrary();
      await library
        .getByRole("button", { name: "PNJs", exact: true })
        .first()
        .click();
      if (npc === chou) {
        await library.getByLabel("Coller une fiche JSON").fill(JSON.stringify(npc));
        await library.getByRole("button", { name: "Importer le JSON", exact: true }).click();
      } else await library.getByLabel("Importer une fiche JSON").setInputFiles({
        name: "npc.json",
        mimeType: "application/json",
        buffer: Buffer.from(JSON.stringify(npc))
      });
      await library
        .getByRole("button", { name: "Ajouter au combat", exact: true })
        .click();
    }
    async function select(name) {
      await page
        .locator(".combatant__selection-button")
        .filter({ hasText: name })
        .first()
        .click();
      await expect(sheet.locator(".c-sheet-name")).toContainText(name);
    }
    async function health(value, action) {
      await sheet.getByRole("button", { name: /Modifier les PV/ }).click();
      const dialog=page.locator('.initiative-hp-prompt');
      const input=dialog.getByLabel('Valeur des PV');
      await expect(input).toBeVisible();
      if(action==='PV temporaires'){await dialog.locator('summary').click();await dialog.getByLabel('PV temporaires').check();}
      await input.focus();
      await input.press('Control+a');
      await input.pressSequentially(String(action==='Soigner'?-value:value));
      await expect(input).toHaveValue(String(action==='Soigner'?-value:value));
      if(action==='Soigner')await dialog.locator('button[type=submit]').click();
      else await input.press('Enter');
      await expect(dialog).toHaveCount(0);
    }
    await openLibrary();
    await library.getByRole("button", { name: "PJs", exact: true }).click();
    await expect(library.locator(".v2-library-rows>div")).toHaveCount(69);
    await expect(library.locator(".initiative-thumb").first()).toBeVisible();
    const firstPj = await library
      .locator(".v2-library-rows>div b")
      .first()
      .innerText();
    const chou = JSON.parse(
      fs.readFileSync(path.join(root, "plans/imports/choufleur.json"), "utf8")
    );
    await importNpc(chou);
    await closeLibrary();
    await select("Choufleur");
    await page.locator(".v2-mark-toggle").first().click();
    const palette = page.locator(".v2-mark-palette button");
    await expect(palette).toHaveCount(19);
    await expect(palette.first()).toHaveCSS("background-color", "rgb(176, 75, 88)");
    await palette.last().click();
    await expect(page.locator(".v2-banner").last()).toHaveCSS("color", "rgb(255, 255, 255)");
    await page.locator(".v2-banner").first().click();
    await page.keyboard.press("g");
    const tagInput = page.locator(".add-tag input").first();
    await tagInput.fill("Braise");
    await tagInput.press("Enter");
    const swatch = page.getByLabel("Couleur du tag Braise");
    await swatch.click();
    await palette.first().click();
    await expect(swatch).toHaveCSS("background-color","rgb(176, 75, 88)");
    await swatch.click();
    await page.getByLabel("Retirer la couleur").click();
    await page.getByLabel("Remove Braise").click();
    await page.waitForFunction(() => window.CardenveilAtelier);
    await expect(sheet.locator(".cv-stat-tiles button")).toHaveCount(4);
    await expect(sheet.locator(".v2-draw")).toContainText("3");
    await expect(sheet.locator(".c-sheet-directive")).toContainText("Rancune");
    await expect(sheet.locator(".v2-defenses>div")).toHaveCount(0);
    const stats = await sheet
      .locator(".cv-stat-tiles button")
      .evaluateAll(nodes =>
        nodes.map(node => node.getBoundingClientRect().top)
      );
    expect(new Set(stats).size).toBe(1);
    await expect(sheet).not.toContainText("bonusDegats");
    await expect(sheet).not.toContainText("Déflexion");
    for (const size of [
      { width: 1280, height: 720 },
      { width: 1366, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 }
    ]) {
      await page.setViewportSize(size);
      const before = await page.locator(".center-column").boundingBox(),
        right = await sheet.boundingBox();
      await openLibrary();
      const after = await page.locator(".center-column").boundingBox(),
        left = await page.locator(".left-column").boundingBox(),
        rightAfter = await sheet.boundingBox();
      expect(after.width).toBeLessThan(before.width - 200);
      expect(left.x + left.width).toBeLessThanOrEqual(after.x + 1);
      expect(rightAfter.width).toBeCloseTo(right.width, 0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth
        )
      ).toBe(false);
      await closeLibrary();
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.screenshot({
      path: path.join(artifacts, "initiative-v2-main.png")
    });
    // Every resource remains reversible, and none gates an execution.
    const pips = sheet.locator(".cv-pips button");
    await expect(pips).toHaveCount(9);
    for (const pip of await pips.all()) await pip.click();
    await expect(
      sheet.locator(".cv-pips button[aria-pressed=true]")
    ).toHaveCount(0);
    await pips.first().click();
    await expect(pips.first()).toHaveAttribute("aria-pressed", "true");
    await pips.first().click();
    const vb = sheet.locator(".v2-capacity").filter({
      has: page.getByRole("button", {
        name: "Utiliser Éruption de ronces",
        exact: true
      })
    });
    await vb
      .getByRole("button", { name: "Paramètres Éruption de ronces" })
      .click();
    await expect(
      vb.getByLabel("Avantage / désavantage", { exact: true })
    ).toBeVisible();
    await expect(vb.getByLabel("Engagement", { exact: true })).toHaveCount(0);
    const db = sheet.locator(".v2-capacity").filter({
      has: page.getByRole("button", {
        name: "Utiliser Coup de hache",
        exact: true
      })
    });
    await db.getByRole("button", { name: "Paramètres Coup de hache" }).click();
    await expect(db.locator(".c-weapon-picker")).toHaveCount(0);
    const base=sheet.locator(".c-basic-attack");
    await expect(base.locator(".db-formula")).toHaveText("1d12 + 6");
    await base.getByLabel("Modifier les dégâts de base").click();
    await expect(base.getByLabel("Type d’arme pour l’attaque")).toHaveValue("");
    await expect(sheet.locator(".combatant-details__header")).toHaveCount(0);
    await expect(sheet.locator(".c-sheet-secondary .cv-zone")).toContainText("Contrôle");
    await expect(vb.locator(".cv-cost")).toContainText("Assaut 1");
    await expect(vb.locator(".cv-cost strong")).toHaveText("4");
    await expect(sheet.locator(".cv-cost").filter({hasText:"Manœuvre 3"}).first()).toBeVisible();
    await expect(sheet.getByText("Lancer avec ces paramètres")).toHaveCount(0);
    const weapon=base.getByLabel("Arme pour l’attaque",{exact:true});
    await weapon.selectOption({label:"Dague · 1d4"});
    await base.getByLabel("Bonus de base").fill("11");
    await expect(base.locator(".db-formula")).toHaveText("1d4 + 11");
    await base.locator(".db-formula").click();
    await expect(dice).toContainText("1d4 + 11");
    await page.evaluate(() => {
      const api = window.CardenveilAtelier;
      window.dbEdges = [];
      window.CardenveilAtelier = { ...api, attack(...args) {
        window.dbEdges.push(args[3].advantage);
        return api.attack(...args);
      }};
    });
    const edge = db.getByLabel("Avantage / désavantage", { exact: true });
    await edge.press("ArrowRight");
    await db.locator(".cv-roll-grid button").first().click();
    await expect.poll(() => page.evaluate(() => window.dbEdges)).toEqual([1,1,1]);
    await edge.press("ArrowLeft");
    await expect(dice).toContainText("2.5 DB · Dague · 1d4 + 11");
    await weapon.selectOption("hache");
    await base.getByLabel("Modifier les dégâts de base").click();
    await sheet.screenshot({path:path.join(artifacts,"compact-sheet.png")});
    await expect(db.getByLabel("Engagement", { exact: true })).toBeVisible();
    await vb
      .getByRole("button", { name: "Utiliser Éruption de ronces", exact: true })
      .click();
    await expect(dice).toContainText("Éruption de ronces");
    await expect(journal).toContainText("Éruption de ronces");
    await expect(page.locator(".cv-roll-result")).toHaveCount(1);
    await expect(dice.locator(".cv-result-dice.animate")).toHaveCount(1);
    await expect(page.locator(".prompt--dice-roll-result,.dice-overlay,.v2-dice-area iframe")).toHaveCount(0);
    await page.screenshot({
      path: path.join(artifacts, "initiative-v2-roll.png")
    });
    // A formula parsed from prose used to open a second result prompt.
    await sheet.locator(".rollable").filter({hasText: "13d6"}).first().click();
    const reroll = dice.getByRole("button", {name: "Relancer", exact: true});
    await expect(reroll).toBeVisible();
    await expect(dice.locator(".cv-result-dice span")).toHaveCount(13);
    await reroll.click();
    await expect(page.locator(".cv-roll-result")).toHaveCount(1);
    await expect(page.locator(".prompt--dice-roll-result,.dice-overlay,.v2-dice-area iframe")).toHaveCount(0);
    await expect(dice.locator(".cv-result-dice span")).toHaveCount(13);
    await dice.getByRole("button", { name: /Animation/ }).click();
    await expect(dice.locator("iframe")).toHaveCount(0);
    await db
      .getByRole("button", { name: "Utiliser Coup de hache", exact: true })
      .click();
    await expect(dice).toContainText("Coup de hache");
    await expect(
      sheet.locator(".cv-pips button[aria-pressed=true]")
    ).toHaveCount(0);
    await expect(db.locator(".v2-description button")).toContainText("2,5 DB");
    const latest=await dice.locator('.cv-result-total strong').innerText();
    await sheet.locator('.cv-stat-tiles button').first().click();
    await sheet.locator('.v2-health-trigger').click();
    await expect(page.getByLabel('Valeur des PV')).toHaveValue(latest);
    await expect(page.getByLabel('Valeur des PV')).toHaveAttribute('step', 'any');
    await page.getByLabel('Valeur des PV').press('Escape');
    await expect(page.locator('.initiative-hp-prompt')).toHaveCount(0);
    await health(6, "Appliquer");
    await expect(sheet.locator(".c-sheet-health")).toContainText("367/370");
    await health(20, "Appliquer");
    await expect(sheet.locator(".c-sheet-health")).toContainText("351/370");

    await expect(sheet.locator(".c-sheet-health")).toContainText("351/370");
    await health(5, "PV temporaires");
    await health(3, "PV temporaires");
    await expect(sheet.locator(".v2-temp-hp")).toContainText("5");
    await health(6, "Appliquer");
    await expect(sheet.locator(".c-sheet-health")).toContainText("351");
    await expect(sheet.locator(".v2-temp-hp")).toContainText("2");
    await health(999, "Soigner");
    await expect(sheet.locator(".c-sheet-health")).toContainText("370");
    await sheet.getByRole("button", { name: "Notes", exact: true }).click();
    await sheet
      .getByLabel("Notes du combattant")
      .fill("Notes de cette instance V2.");
    await page.reload({ waitUntil: "networkidle" });
    await select("Choufleur");
    await sheet.getByRole("button", { name: "Notes", exact: true }).click();
    await expect(sheet.getByLabel("Notes du combattant")).toHaveValue(
      "Notes de cette instance V2."
    );
    await sheet.getByRole("button", { name: "Notes", exact: true }).click();
    await dice.getByRole("button", { name: "Fermer l’aire de dés" }).click();
    await expect(dice).toHaveCount(0);
    await expect(journal).toBeVisible();
    await sheet
      .getByRole("button", { name: "Utiliser Éruption de ronces", exact: true })
      .click();
    await expect(journal).toContainText("Éruption de ronces");
    await expect(dice).toContainText("Éruption de ronces");
    await journal.getByRole("button",{name:"Fermer le journal"}).click();
    await expect(dice).toBeVisible();
    await expect(journal).toHaveCount(0);
    await dice.getByLabel("Nombre de dés").fill("3");
    await dice.getByLabel("Addition fixe").fill("2");
    await dice.getByRole("button", { name: "Lancer", exact: true }).click();
    await expect(dice).toContainText("3d6+2");
    await controls
      .getByRole("button", { name: "Journal", exact: true })
      .click();
    await expect(journal).toContainText("Jet libre");
    const grip = journal.getByRole("separator");
    await grip.focus();
    await page.keyboard.press("ArrowUp");
    expect(
      await journal.locator("ol").evaluate(node => node.style.maxHeight)
    ).toBe("126px");
    const row = page.locator("tr.combatant").filter({ hasText: "Choufleur" });
    for (const color of ["#b04b58", "#637fae"]) {
      await row.getByRole("button", { name: /Repères de/ }).click();
      await row
        .getByRole("button", {
          name: `Ajouter le repère ${color}`,
          exact: true
        })
        .click();
    }
    await expect(row.locator(".v2-banner")).toHaveCount(2);
    await row.locator(".v2-banner").first().click();
    await expect(row.locator(".v2-banner")).toHaveCount(1);

    const cards = page.frameLocator(
      'iframe[title="Main de cartes de l’atelier"]'
    );
    await expect(cards.locator(".plugin-draw")).toBeVisible({ timeout: 20000 });
    await cards.locator('.plugin-bar-left button').first().click();
    const draw=cards.locator('.plugin-draw');
    await expect(draw).toContainText('/6');
    for(let i=0;i<6;i++)await draw.click();
    await expect(draw).toContainText("6/6");
    await expect(draw).toBeDisabled();
    await cards.locator('.plugin-bar-left button').first().click();
    await openLibrary();
    await library
      .getByRole("button", { name: "Combattants", exact: true })
      .click();
    await library.getByRole("button", { name: "PJs", exact: true }).click();
    await library
      .getByRole("button", { name: `Ajouter ${firstPj}`, exact: true })
      .click();
    await closeLibrary();
    await select(firstPj);
    await expect.poll(() => page.locator(".v2-portrait img").first().evaluate(img => img.naturalWidth)).toBeGreaterThan(0);
    await expect(sheet.locator(".cv-stat-tiles button")).toHaveCount(4);
    await expect(sheet.locator(".c-v2-player")).toBeVisible();
    await sheet.locator(".c-give-item>summary").click();
    await sheet
      .getByRole("button", { name: "Donner un objet ou une arme" })
      .click();
    const item = page.locator(".item-add-dialog");
    await item.getByRole("button", { name: /Arme vierge/ }).click();
    await item.getByLabel("NOM", { exact: true }).fill("Lame de test V2");
    await item.getByLabel("DÉ", { exact: true }).fill("1d8");
    await item.getByRole("button", { name: "＋ Ajouter", exact: true }).click();
    await expect(sheet.locator(".c-give-item [role=status]")).toContainText(
      "Lame de test V2"
    );
    await sheet.getByLabel("Modifier les dégâts de base").click();
    await sheet.getByRole("button", { name: "Attaquer", exact: true }).click();
    await expect(dice).toContainText("Attaque de base");
    await expect(
      sheet.getByLabel("Arme pour l’attaque", { exact: true })
    ).toContainText("Lame de test V2");
    await page.screenshot({
      path: path.join(artifacts, "initiative-v2-pj.png")
    });
    await sheet
      .locator(".v2-item")
      .filter({ hasText: "Lame de test V2" })
      .getByRole("button", { name: "Détails", exact: true })
      .click();
    const details = page.locator(".item-add-dialog");
    await expect(details.getByLabel("NOM", { exact: true })).toBeDisabled();
    await details
      .getByRole("button", { name: "Fermer", exact: true })
      .last()
      .click();
    await openLibrary();
    await library
      .getByRole("button", { name: "Combattants", exact: true })
      .click();
    await library.getByRole("button", { name: "PJs", exact: true }).click();
    await library
      .getByRole("button", { name: `Ajouter ${firstPj}`, exact: true })
      .click();
    await closeLibrary();
    await page
      .locator(".combatant__selection-button")
      .filter({ hasText: firstPj })
      .last()
      .click();
    await expect(
      sheet.getByText("Lame de test V2", { exact: true })
    ).toHaveCount(0);
    // Import one model three times: individual HP and exact grouped mean.
    const minion = {
      ...chou,
      id: "v2-minion",
      identity: { nom: "Sbire V2", tier: 1 },
      derived: { ...chou.derived, pvMax: 10, initiative: 10 },
      resources: { actions: 1, bonusActions: 1, reactions: 1 }
    };
    for (let i = 0; i < 3; i++) await importNpc(minion);
    await closeLibrary();
    await expect(page.locator(".v2-minion-group")).toHaveCount(1);
    await expect(
      page.locator(".v2-minion-group .v2-health-trigger")
    ).toHaveCount(3);
    await page
      .locator(".v2-minion-group")
      .getByRole("button", { name: /Sélectionner/ })
      .first()
      .click();
    await health(6, "Appliquer");
    await expect(page.locator(".v2-minion-group")).toContainText("7/10");
    await expect(page.locator(".v2-minion-group")).toContainText("10/10");
    await page.locator(".c-button--settings").click();
    await page.getByRole("button", { name: "Options", exact: true }).click();
    const options = page.locator(".v2-options");
    const independent = options.getByLabel("Un jet par DB", {exact:true});
    await expect(independent).toBeChecked();
    await independent.uncheck();
    await expect.poll(() => page.evaluate(() =>
      JSON.parse(localStorage.getItem("cardenveil-initiative-v2-ui")).independentDb
    )).toBe(false);
    await expect(
      options.getByLabel("Regrouper les Minions", { exact: true })
    ).toBeChecked();
    await options
      .getByLabel("Regrouper les Minions", { exact: true })
      .uncheck();
    await options.getByLabel("Armure automatique", { exact: true }).uncheck();
    await page.screenshot({
      path: path.join(artifacts, "initiative-v2-options.png")
    });
    await page.locator(".settings .save-and-close").click();
    await expect(page.locator(".v2-minion-group")).toHaveCount(0);
    const full = JSON.parse(
      fs.readFileSync(
        path.join(
          root,
          "web/initiative-app/public/examples/cardenveil-npc-tests.json"
        ),
        "utf8"
      )
    )[2];
    full.id = "v2-regent";
    full.identity.nom = "Régent V2";
    full.legendaryBreaks.nombre = 5;
    full.totem = null;
    full.capacities.push({
      name: "Composite V2",
      usage: "Action",
      damage: [
        { mode: "DB", value: 1, weaponId: "lame", damageType: "tranchant" },
        { mode: "VB", value: 3, damageType: "feu" },
        { mode: "FIXED", value: 5, damageType: "froid" }
      ]
    });
    await importNpc(full);
    await closeLibrary();
    await select("Régent V2");
    await expect(sheet.locator(".v2-defenses")).toContainText("poison");
    await expect(sheet.locator(".cv-pips button.shield")).toHaveCount(5);
    await expect(sheet.getByText("TOTEM", { exact: true })).toHaveCount(0);
    await sheet
      .getByRole("button", { name: "Utiliser Composite V2", exact: true })
      .click();
    await expect(dice.locator(".cv-result-components>p")).toHaveCount(3);
    await expect(dice).toContainText("froid");
    const fixed = sheet.locator(".v2-capacity").filter({
      has: page.getByRole("button", {
        name: "Utiliser Riposte fixe",
        exact: true
      })
    });
    await expect(fixed.getByRole("button", { name: /Paramètres/ })).toHaveCount(
      0
    );
    await fixed
      .getByRole("button", { name: "Utiliser Riposte fixe", exact: true })
      .click();
    await expect(dice.locator(".cv-result-total strong")).toHaveText("15");
    const protection = sheet.locator(".v2-capacity").filter({
      has: page.getByRole("button", {
        name: "Utiliser Garde de cire",
        exact: true
      })
    });
    await protection.getByRole("button", { name: /Paramètres/ }).click();
    await expect(protection.locator(".cv-roll-grid button")).toHaveText("2d6");
    await protection
      .getByRole("button", { name: "Utiliser Garde de cire", exact: true })
      .click();
    await expect(dice).toContainText("Garde de cire");
    await health(6, "Appliquer");
    await expect(sheet.locator(".c-sheet-health")).toContainText("174/180");
    await page.setViewportSize({width:390,height:844});
    await sheet.getByRole("button", {name:"Utiliser Composite V2",exact:true}).click();
    await expect(sheet).not.toBeVisible();
    await dice.getByRole("button",{name:"Retour à la fiche"}).click();
    await expect(sheet).toBeVisible();
    await page.setViewportSize({width:1366,height:768});
    await page.emulateMedia({ reducedMotion: "reduce" });
    await dice.getByRole("button", { name: /Animation/ }).click();
    await sheet
      .getByRole("button", { name: "Utiliser Composite V2", exact: true })
      .click();
    await expect(dice.locator("iframe")).toHaveCount(0);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await dice.getByRole("button", { name: /Animation/ }).click();
    const oldCenter = await page.locator(".center-column").boundingBox();
    await sheet
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
    await expect(sheet).toHaveCount(0);
    expect(
      (await page.locator(".center-column").boundingBox()).width
    ).toBeGreaterThan(oldCenter.width + 300);
    await select("Régent V2");
    for (const size of [
      { width: 1093, height: 614 },
      { width: 390, height: 844 }
    ]) {
      await page.setViewportSize(size);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth > innerWidth
        )
      ).toBe(false);
    }
    await page.setViewportSize({ width: 1366, height: 768 });
    await openLibrary();
    await page.screenshot({
      path: path.join(artifacts, "initiative-v2-library.png")
    });
    const atelier = await context.newPage();
    atelier.on("pageerror", error => errors.push(error.message));
    await atelier.goto(`${origin}/atelier/`, { waitUntil: "networkidle" });
    await atelier
      .getByRole("button", { name: "Afficher Initiative", exact: true })
      .click();
    const player = atelier.frameLocator(
      'iframe[title="Vue joueurs Initiative"]'
    );
    await expect(player.locator("body")).toContainText("Choufleur", {
      timeout: 15000
    });
    await expect(player.locator("body")).not.toContainText(
      "Notes de cette instance V2."
    );
    await atelier.close();
    expect(errors).toEqual([]);
    console.log(
      "PASS Initiative V2: bibliothèque 69 PJ, layout 6 tailles, capacités libres DB/VB, dés intégrés, PV/soins/temp, notes, journal, cartes et minions."
    );
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
