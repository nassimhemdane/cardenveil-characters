// Parcours de démo : bestiaire → panier de rencontre → Initiative, avec un PJ réel et des PNJ indépendants.
// Usage : node scripts/smoke-bestiaire.cjs [http://127.0.0.1:8765] [dossier-captures]
const { chromium, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

const origin = process.argv[2] || "http://127.0.0.1:8765";
const shots = path.resolve(process.argv[3] || path.join(__dirname, "../../../.codex-runtime/bestiaire"));
fs.mkdirSync(shots, { recursive: true });

(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    // Démo hors ligne : toute requête externe (illustrations distantes comprises) est bloquée.
    await context.route("**/*", route =>
      new URL(route.request().url()).origin === origin ? route.continue() : route.abort()
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));

    // 1. Bestiaire : toutes les fiches publiées (48 éditoriales + collection NG), portraits de secours hors ligne, panier.
    const total = (await (await page.request.get(`${origin}/data/bestiaire/index.json`)).json()).length;
    await page.goto(`${origin}/bestiaire/`, { waitUntil: "networkidle" });
    await expect(page.locator(".bestiaire-item")).toHaveCount(total);
    // Portraits paresseux : faire défiler pour que chacun tente son chargement puis bascule sur le secours.
    for (let y = 0; y < 400; y++) {
      await page.mouse.wheel(0, 900);
      await page.waitForTimeout(40);
      if (await page.evaluate(() => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2)) break;
    }
    await page.waitForTimeout(500);
    // Chaque fiche montre un portrait chargé ou son portrait de secours (initiale + type).
    const blank = await page.locator(".bestiaire-item").evaluateAll(items => items.filter(item => {
      const img = item.querySelector("img");
      const fallback = item.querySelector(".bestiaire-fallback");
      const imgOk = img && img.complete && img.naturalWidth > 0 && img.offsetParent !== null;
      const fallbackOk = fallback && fallback.offsetParent !== null;
      return !imgOk && !fallbackOk;
    }).length);
    expect(blank).toBe(0);
    await page.evaluate(() => window.scrollTo(0, 0));
    for (const [id, times] of [["gobelin", 2], ["troll", 1], ["dragon-bleu-adulte", 1]])
      for (let index = 0; index < times; index++)
        await page.locator(`.bestiaire-add[data-add="${id}"]`).click();
    const bar = page.locator(".encounter-bar");
    await expect(bar).toContainText("4 créatures");
    await page.screenshot({ path: path.join(shots, "1-bestiaire.png") });
    await page.goto(`${origin}/bestiaire/dragon-bleu-adulte/`, { waitUntil: "networkidle" });
    await expect(page.locator("h1")).toHaveText("Dragon bleu adulte");
    await expect(page.locator(".code-badge.code-r", { hasText: "Assaut 3" })).toBeVisible();
    await page.screenshot({ path: path.join(shots, "2-fiche-dragon.png"), fullPage: true });

    // 2. Ouverture dans Initiative : une instance par exemplaire.
    await bar.getByRole("link", { name: "Ouvrir dans Initiative" }).click();
    await page.waitForURL(/\/initiative\/$/);
    const rows = page.locator(".center-column .combatant__selection-button");
    // Les Sbires d'un même modèle sont regroupés (« Minions · 2 ») avec un bouton par instance.
    const minions = page.locator(".center-column .v2-minion-group button[aria-label^='Sélectionner Gobelin']");
    await expect(minions).toHaveCount(2, { timeout: 20000 });
    await expect(page.locator(".v2-minion-group")).toContainText("Minions · 2");
    await expect(rows.filter({ hasText: "Troll" })).toHaveCount(1);
    await expect(rows.filter({ hasText: "Dragon bleu adulte" })).toHaveCount(1);

    // 3. Ajout d'un PJ réel depuis la bibliothèque existante.
    const library = page.locator(".v2-library");
    // La bibliothèque peut s'ouvrir seule au premier chargement : ne pas la refermer par un clic de trop.
    await page.waitForLoadState("networkidle");
    if (!(await library.isVisible()))
      await page.getByRole("button", { name: "Ajouter des combattants", exact: true }).click();
    await expect(library).toBeVisible();
    const filters = library.locator(".v2-filters");
    await filters.getByRole("button", { name: "PJ", exact: true }).click();
    await library.getByLabel("Rechercher un combattant").fill("Mimyr");
    await library.getByRole("button", { name: "Ajouter Mimyr", exact: true }).click();
    await filters.getByRole("button", { name: "PNJ", exact: true }).click();
    await library.getByLabel("Rechercher un combattant").fill("Sbire");
    await expect(library.locator(".v2-library-rows")).toContainText("Bestiaire · Sbire");
    await library.getByRole("button", { name: "Fermer la gestion" }).click();
    await expect(rows.filter({ hasText: "Mimyr" })).toHaveCount(1);

    // 4. Fiche PNJ et état de combat indépendant.
    const sheet = page.locator(".right-column");
    const select = async name => {
      await rows.filter({ hasText: name }).first().click();
      await expect(sheet.locator(".c-sheet-name")).toContainText(name);
    };
    const selectMinion = async index => {
      await minions.nth(index).click();
      await expect(sheet.locator(".c-sheet-name")).toContainText("Gobelin");
    };
    await select("Dragon bleu adulte");
    await expect(sheet.locator(".c-native-npc")).toContainText("Souffle de foudre");
    await page.screenshot({ path: path.join(shots, "3-initiative-dragon.png") });
    await selectMinion(0);
    await sheet.getByRole("button", { name: /Modifier les PV/ }).click();
    // L'invite de dégâts s'affiche dans la file des invites (pas de rôle dialog) : cibler ses champs directement.
    await page.getByLabel("Valeur des PV").fill("30");
    await page.getByLabel("Valeur des PV").press("Enter");
    await expect(sheet.locator(".c-sheet-health")).toContainText("/42");
    const damaged = await sheet.locator(".c-sheet-health").innerText();
    if (damaged.includes("42/42")) throw new Error("Les dégâts n'ont pas été appliqués au premier gobelin.");
    await selectMinion(1);
    await expect(sheet.locator(".c-sheet-health")).toContainText("/42", { timeout: 10000 });
    if ((await sheet.locator(".c-sheet-health").innerText()) === damaged) throw new Error("Le second gobelin partage les PV du premier.");
    await select("Mimyr");
    await expect(sheet.locator(".c-sheet-name")).toContainText("Mimyr");

    // 5. La fiche de référence n'est pas modifiée par le combat.
    const reference = await (await context.request.get(`${origin}/initiative/data/bestiaire/gobelin.json`)).json();
    if (reference.derived.pvMax !== 42) throw new Error("La fiche de référence a changé.");

    // 6. Sauvegarde locale : le combat survit au rechargement.
    await page.reload({ waitUntil: "networkidle" });
    await expect(minions).toHaveCount(2, { timeout: 20000 });
    await expect(rows.filter({ hasText: "Mimyr" })).toHaveCount(1);
    // Les boutons du groupe n'affichent plus les PV : vérifier via la fiche de chaque gobelin.
    await selectMinion(0);
    await expect(sheet.locator(".c-sheet-health")).toContainText("/42", { timeout: 10000 });
    if ((await sheet.locator(".c-sheet-health").innerText()).includes("42/42")) throw new Error("Les dégâts du premier gobelin n'ont pas survécu au rechargement.");
    await selectMinion(1);
    await expect(sheet.locator(".c-sheet-health")).toContainText("42/42", { timeout: 10000 });
    await page.screenshot({ path: path.join(shots, "4-initiative-rencontre.png") });

    if (errors.length) throw new Error(errors.join(" | "));
    console.log(`Parcours bestiaire → Initiative validé. Captures : ${shots}`);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
