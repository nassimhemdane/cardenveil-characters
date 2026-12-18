const { chromium, expect } = require("@playwright/test");
const fs = require("fs"),
  path = require("path");
const root = path.resolve(__dirname, "../../.."),
  origin = process.argv[2] || "http://127.0.0.1:8765";
const artifacts = path.join(root, ".codex-runtime");
fs.mkdirSync(artifacts, { recursive: true });
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 }
    });
    await context.route("**/*", route =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort()
    );
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("requestfailed",request=>{if(new URL(request.url()).origin===origin)console.error("REQUEST_FAILED",request.url(),request.failure()?.errorText);});
    await page.goto(`${origin}/initiative/`, { waitUntil: "networkidle" });
    const panel = page.locator(".c-native-encounter");
    await panel.locator(":scope>details>summary").first().click();
    await panel
      .getByLabel("Importer une fiche JSON")
      .setInputFiles(path.join(root, "plans/imports/choufleur.json"));
    await expect(panel.getByLabel("Nom", { exact: true }).first()).toHaveValue(
      "Choufleur"
    );
    await panel
      .getByRole("button", { name: "Ajouter au combat", exact: true })
      .click();
    await panel.locator(":scope>details>summary").first().click();
    await page
      .locator(".combatant__selection-button")
      .filter({ hasText: "Choufleur" })
      .click();
    await page.waitForFunction(() => window.CardenveilAtelier);
    await expect(
      page.locator(".right-column .cv-stat-tiles button")
    ).toHaveCount(4);
    const engine = await page.evaluate(async () => {
      const api = window.CardenveilAtelier,
        weapon = {
          nom: "Hache de légende",
          de: 12,
          caracteristique: "force",
          bonusDegats: 0
        },
        stats = { force: 22, agilite: 8, esprit: 18, social: 16 };
      let i = 0;
      const neutral = await api.attack(weapon, stats, 2, {
        random: () => [0.99, 0.1, 0.3][i++]
      });
      i = 0;
      const typed = await api.attack(
        { ...weapon, typeArme: "Haches" },
        stats,
        2,
        { random: () => [0.99, 0.1, 0.3][i++] }
      );
      return {
        neutral: neutral.total,
        typed: typed.total,
        neutralHache: neutral.hache,
        typedHache: typed.hache
      };
    });
    expect(engine).toEqual({
      neutral: 20,
      typed: 24,
      neutralHache: false,
      typedHache: true
    });
    const cap = page.locator(".right-column .c-native-capacity").filter({
      has: page.locator("summary").filter({ hasText: "Coup de hache" })
    });
    await cap.locator(":scope>summary").click();
    await expect(cap.getByLabel("Type d’arme pour l’attaque")).toHaveValue("");
    await cap.getByLabel("Avantage / désavantage", { exact: true }).fill("3");
    await expect(cap).toContainText("7 dés");
    await cap.getByLabel("Avantage / désavantage", { exact: true }).fill("0");
    await cap
      .getByRole("button", { name: "Utiliser Coup de hache", exact: true })
      .click();
    await expect(page.locator(".c-central-rolls")).toContainText(
      "Coup de hache"
    );
    const vb = page.locator(".right-column .c-native-capacity").filter({
      has: page.locator("summary").filter({ hasText: "Éruption de ronces" })
    });
    await vb.locator(":scope>summary").click();
    const common = panel.locator(":scope>details").filter({
      has: page.locator("summary").filter({ hasText: "Main commune du MJ" })
    });
    await common.locator(":scope>summary").click();
    await common
      .getByText("Composition du paquet (MJ)", { exact: true })
      .click();
    await common
      .getByLabel("Composition du paquet MJ")
      .fill("rouge 4\nnoir 9\nrouge 7");
    await common
      .getByRole("button", { name: "Définir le paquet", exact: true })
      .click();
    await common
      .getByRole("button", {
        name: "Défausser puis piocher pour le round",
        exact: true
      })
      .click();
    await expect(common.locator(":scope>summary")).toContainText("3 cartes");
    await vb.getByLabel("Rouge 4", { exact: true }).check();
    await vb
      .getByRole("button", { name: "Utiliser Éruption de ronces", exact: true })
      .click();
    await expect(page.locator(".c-central-rolls")).toContainText(
      "Éruption de ronces"
    );
    await expect(common.locator(":scope>summary")).toContainText("2 cartes");
    await common.locator(":scope>summary").click();
    await page.getByRole("button", { name: "Démarrer", exact: true }).click();
    const action = page.locator(".right-column .cv-resource-row>div").first();
    // Start a fresh round, spend, change phase, and only reset at its end.
    await page
      .getByRole("button", { name: "Phase suivante", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Phase suivante", exact: true })
      .click();
    await action.getByRole("button").first().click();
    await expect(action).toContainText("1/2");
    await page
      .getByRole("button", { name: "Phase suivante", exact: true })
      .click();
    await expect(action).toContainText("1/2");
    await page
      .getByRole("button", { name: "Phase suivante", exact: true })
      .click();
    await expect(action).toContainText("2/2");
    async function openGift() {
      const tool = page.locator(".right-column .c-give-item");
      if (!(await tool.evaluate(el => el.open)))
        await tool.locator(":scope>summary").click();
      await tool
        .getByRole("button", {
          name: "Donner un objet ou une arme",
          exact: true
        })
        .click();
      await page
        .getByRole("dialog", { name: "Ajouter un objet ou une arme" })
        .waitFor();
      return page.getByRole("dialog");
    }
    let dialog = await openGift();
    await dialog.getByRole("button", { name: "Arme vierge" }).click();
    await dialog.getByLabel("NOM", { exact: true }).fill("Arme neutre offerte");
    await dialog.getByLabel("DÉ", { exact: true }).fill("1d8");
    await dialog
      .getByRole("button", { name: "＋ Ajouter", exact: true })
      .click();
    await expect(page.locator(".right-column .c-give-item")).toContainText(
      "Arme neutre offerte"
    );
    await cap.locator(":scope>summary").click();
    await expect(
      cap.getByLabel("Arme pour l’attaque", { exact: true }).locator("option")
    ).toHaveCount(2);
    await page.screenshot({
      path: path.join(artifacts, "initiative-refonte-items.png")
    });
    const catalogue = page.locator(".c-atelier-characters");
    await catalogue.locator(":scope>summary").click();
    const all = JSON.parse(
      fs.readFileSync(
        path.join(root, "web/public/data/characters.json"),
        "utf8"
      )
    );
    await expect(catalogue.locator(".c-character-catalogue>div")).toHaveCount(
      all.length
    );
    await catalogue
      .getByRole("button", {
        name: "Importer tous les personnages",
        exact: true
      })
      .click();
    await expect(catalogue.getByRole("status")).toContainText(
      `${all.length} personnage(s) importé(s)`
    );
    await catalogue
      .getByRole("button", {
        name: "Importer tous les personnages",
        exact: true
      })
      .click();
    await expect(catalogue.getByRole("status")).toContainText(
      "0 personnage(s) importé(s)"
    );
    await catalogue
      .locator(".c-character-catalogue>div")
      .first()
      .getByRole("button")
      .click();
    const playerName = all[0].identity.nom;
    await page
      .locator(".combatant__selection-button")
      .filter({ hasText: playerName })
      .click();
    await expect(
      page.locator(".right-column .cv-stat-tiles button")
    ).toHaveCount(4);
    await page.locator(".right-column .c-player-resources>summary").click();
    await expect(page.locator(".right-column")).toContainText(
      "Cartes et tokens"
    );
    await page
      .locator(".right-column .c-action-economy .cv-resource-row>div")
      .first()
      .getByRole("button")
      .first()
      .click();
    dialog = await openGift();
    await dialog.getByRole("button", { name: "Objet vierge" }).click();
    await dialog.getByLabel("NOM", { exact: true }).fill("Potion offerte");
    await dialog
      .getByRole("button", { name: "＋ Ajouter", exact: true })
      .click();
    await expect(page.locator(".right-column .c-give-item")).toContainText(
      "Potion offerte"
    );
    await expect
      .poll(() =>
        page.evaluate(async playerName => {
          const request = indexedDB.open("PersistentCharacters");
          const database = await new Promise((resolve, reject) => {
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
          });
          const values = await new Promise((resolve, reject) => {
            const query = database
              .transaction("keyvaluepairs")
              .objectStore("keyvaluepairs")
              .getAll();
            query.onsuccess = () => resolve(query.result);
            query.onerror = () => reject(query.error);
          });
          database.close();
          const character = values.find(value => value.Name === playerName),
            creature = character?.StatBlock?.Cardenveil;
          return {
            received:
              creature?.sourceCharacter?.inventoryItems?.some(
                item => item.name === "Potion offerte"
              ) ?? false,
            action: creature?.actionEconomy.action
          };
        }, playerName)
      )
      .toEqual({ received: true, action: 1 });
    await page.locator(".right-column").evaluate(el => (el.scrollTop = 0));
    await page.screenshot({
      path: path.join(artifacts, "initiative-refonte-pj.png")
    });
    await page.locator(".right-column .cv-stat-tiles button").first().click();
    await expect(page.locator(".c-central-rolls")).toContainText("Jet de dés");
    await page.locator(".prompt--dice-roll-result .prompt__close").click();
    await page
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
    await expect(page.locator(".right-column")).toHaveCount(0);
    expect(
      (await page.locator(".center-column").boundingBox()).width
    ).toBeGreaterThan(1200);
    await page.reload();
    await page
      .locator(".combatant__selection-button")
      .filter({ hasText: playerName })
      .click();
    await page.locator(".right-column .c-give-item>summary").click();
    await expect(
      page
        .locator(".right-column .c-action-economy .cv-resource-row>div")
        .first()
    ).toContainText("0/1");
    await expect(page.locator(".right-column .c-give-item")).toContainText(
      "Potion offerte"
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator(".right-column").evaluate(el => (el.scrollTop = 0));
    await page.screenshot({
      path: path.join(artifacts, "initiative-refonte-mobile.png")
    });
    const mobile = await page.locator(".right-column").boundingBox();
    expect(mobile.x).toBeGreaterThanOrEqual(0);
    expect(mobile.x + mobile.width).toBeLessThanOrEqual(390);
    await page
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
    expect(errors).toEqual([]);
    console.log(
      JSON.stringify({
        characters: all.length,
        engine,
        errors,
        checks:
          "DB, VB, paiement cartes, round, objets PJ/PNJ, import idempotent, rechargement, mobile"
      })
    );
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
