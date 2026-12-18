const { chromium, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

(async () => {
  const base = process.argv[2] || "http://127.0.0.1:8765/initiative/";
  const file =
    process.argv[3] ||
    path.join(__dirname, "../public/examples/cardenveil-npc-tests.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  const source = Array.isArray(data) ? data[data.length - 1] : data;
  const name = source.identity.nom;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1500, height: 1100 }
    });
    const origin = new URL(base).origin;
    await context.route("**/*", route =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort()
    );
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(base, { waitUntil: "networkidle" });
    await page.locator(".libraries button.new").click();
    console.log("Éditeur de création ouvert.");
    const editor = page.locator("form.c-statblock-editor");
    await editor.locator(".c-statblock-editor__json-button").click();
    await editor
      .locator('textarea[name="StatBlockJSON"]')
      .fill(JSON.stringify(source));
    await editor.locator('button[type="submit"]').first().click();
    await expect(editor).toHaveCount(0);
    console.log("Définition native enregistrée.");
    const row = () =>
      page.locator(".libraries .c-listing").filter({ hasText: name });
    await row().locator(".c-listing-add").click();
    const combatants = page.locator(
      ".center-column .combatant__selection-button"
    );
    await combatants.filter({ hasText: name }).first().click();
    await expect(page.locator(".right-column .c-native-capacity")).toHaveCount(
      source.capacities.length
    );

    // Edit the library definition through the same original editor.
    await row().locator(".c-listing-edit").first().click();
    console.log("Éditeur de bibliothèque ouvert.");
    await editor.locator(".c-statblock-editor__json-button").click();
    const raw = JSON.parse(
      await editor.locator('textarea[name="StatBlockJSON"]').inputValue()
    );
    if (
      raw.templateId !== "cardenveil-npc" ||
      raw.capacities.length !== source.capacities.length
    )
      throw new Error("Native JSON lost on reopening");
    const changed = {
      ...raw,
      identity: { ...raw.identity, nom: `${name} modifié` },
      derived: { ...raw.derived, pvMax: 410 }
    };
    await editor
      .locator('textarea[name="StatBlockJSON"]')
      .fill(JSON.stringify(changed));
    await editor
      .locator(".c-statblock-editor__mode-toggle button")
      .first()
      .click();
    await expect(editor.getByLabel("Définition PNJ JSON")).toHaveValue(
      JSON.stringify(changed)
    );
    await editor.locator('button[type="submit"]').first().click();
    await expect(editor).toHaveCount(0);
    const changedRow = page
      .locator(".libraries .c-listing")
      .filter({ hasText: changed.identity.nom });
    await changedRow.locator(".c-listing-add").click();
    await combatants.filter({ hasText: changed.identity.nom }).first().click();

    // Edit the combatant itself rather than the library model.
    await page.keyboard.press("Shift+E");
    console.log("Édition de l'instance demandée.");
    await editor.locator(".c-statblock-editor__json-button").click();
    const individual = {
      ...changed,
      identity: { ...changed.identity, nom: `${name} instance` }
    };
    await editor
      .locator('textarea[name="StatBlockJSON"]')
      .fill(JSON.stringify(individual));
    await editor.locator('button[type="submit"]').first().click();
    await expect(editor).toHaveCount(0);
    await expect(
      combatants.filter({ hasText: individual.identity.nom })
    ).toHaveCount(1);
    await expect(changedRow).toHaveCount(1);
    await page.reload({ waitUntil: "networkidle" });
    await expect(
      combatants.filter({ hasText: individual.identity.nom })
    ).toHaveCount(1);
    if (errors.length) throw new Error(errors.join(" | "));
    console.log(
      `Création via Add Combatants, édition bibliothèque et édition de l'instance vérifiées : ${name}, ${source.capacities.length} capacités.`
    );
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
