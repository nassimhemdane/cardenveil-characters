const { chromium, expect } = require("@playwright/test");
const fs = require("fs");
const path = require("path");

(async () => {
  const base = process.argv[2] || "http://127.0.0.1:8765/initiative/";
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
    const panel = page.locator(".c-native-encounter");
    await panel
      .getByText("PNJ natifs · Importer, créer et enregistrer", { exact: true })
      .click();
    const examples = JSON.parse(
      fs.readFileSync(
        path.join(__dirname, "../public/examples/cardenveil-npc-tests.json"),
        "utf8"
      )
    );
    const add = async source => {
      await panel.getByLabel("Nouveau PNJ JSON").fill(JSON.stringify(source));
      await panel
        .getByRole("button", { name: "Ajouter au combat", exact: true })
        .click();
      await expect(panel.getByRole("status")).toContainText("instance ajoutée");
    };
    await add(examples[0]);
    await add(examples[1]);
    await add(examples[1]);
    await add(examples[2]);
    await add({ identity: { nom: "PV inconnus", tier: 3 } });
    const select = name =>
      page
        .locator(".center-column .combatant__selection-button")
        .filter({ hasText: name })
        .first()
        .click();
    await select("PV inconnus");
    await expect(page.locator(".right-column .c-native-npc")).toBeVisible();
    await panel.getByRole("button", { name: "Démarrer", exact: true }).click();
    await select("Régent de cire");
    const native = page.locator(".right-column .c-native-npc");
    await expect(
      native.getByText("Résistances mineures", { exact: true })
    ).toBeVisible();
    await native
      .getByRole("button", { name: "Utiliser Frappe du cœur", exact: true })
      .isDisabled()
      .then(disabled => {
        if (!disabled) throw new Error("Phase lock missing");
      });
    await panel
      .locator("summary")
      .filter({ hasText: "Main commune du MJ" })
      .click();
    await panel.getByLabel("Nombre de joueurs").fill("1");
    await panel
      .getByText("Composition du paquet (MJ)", { exact: true })
      .click();
    await panel
      .getByLabel("Composition du paquet MJ")
      .fill("rouge 4\nnoir 9\nrouge 7\nrouge 7");
    await panel
      .getByRole("button", { name: "Définir le paquet", exact: true })
      .click();
    await panel.getByLabel("Pioche manuelle (MJ, facultative)").fill("2");
    await panel
      .getByRole("button", {
        name: "Défausser puis piocher pour le round",
        exact: true
      })
      .click();
    const double = native
      .locator(".c-native-capacity")
      .filter({
        has: page.getByRole("button", {
          name: "Utiliser Double frappe indépendante",
          exact: true
        })
      });
    await double.getByLabel("Rouge 4", { exact: true }).check();
    await double
      .getByRole("button", {
        name: "Utiliser Double frappe indépendante",
        exact: true
      })
      .click();
    await expect(double.locator("output")).toContainText("DB");
    const economy = page.locator(".right-column .c-action-economy");
    await expect(
      economy.getByRole("button", { name: "Bonus · 0", exact: true })
    ).toBeDisabled();
    const furnace = native
      .locator(".c-native-capacity")
      .filter({
        has: page.getByRole("button", {
          name: "Utiliser Fournaise VB",
          exact: true
        })
      });
    await furnace.getByLabel("Noire 9", { exact: true }).check();
    await furnace.getByLabel("Avantages four", { exact: true }).fill("2");
    await furnace
      .getByRole("button", { name: "Utiliser Fournaise VB", exact: true })
      .click();
    await expect(furnace.locator("output")).toContainText("10d6 VB");
    await expect(
      economy.getByRole("button", { name: "Action · 0", exact: true })
    ).toBeDisabled();
    await economy.getByLabel(/Sacrifice supplémentaire effectué/).check();
    await economy
      .getByRole("button", { name: "Rupture + Réaction", exact: true })
      .click();
    await expect(economy).toContainText("Ruptures : 2 / 3");
    await native.getByLabel("Phase active (validation MJ)").check();
    await expect(
      native.getByRole("button", {
        name: "Utiliser Frappe du cœur",
        exact: true
      })
    ).toBeEnabled();
    await panel
      .getByRole("button", { name: "Phase suivante", exact: true })
      .click();
    await expect(panel).toContainText("Phase Joueurs");
    await expect(
      economy.getByRole("button", { name: "Action · 0", exact: true })
    ).toBeDisabled();
    await panel
      .getByRole("button", { name: "Phase suivante", exact: true })
      .click();
    await expect(panel).toContainText("Round 2");
    await expect(
      economy.getByRole("button", { name: "Action · 2", exact: true })
    ).toBeEnabled();
    await select("Sbire de cire");
    await page
      .locator(".right-column")
      .getByRole("button", { name: "Utiliser Griffer", exact: true })
      .click();
    await expect(
      page.locator(".right-column .c-native-capacity output")
    ).toContainText("DB");
    const members = page
      .locator(".center-column .combatant__selection-button")
      .filter({ hasText: "Sbire de cire" });
    await members.nth(1).click();
    await expect(
      page
        .locator(".right-column .c-action-economy")
        .getByRole("button", { name: "Action · 0", exact: true })
    ).toBeDisabled();
    await page.reload({ waitUntil: "networkidle" });
    await expect(panel).toContainText("Round 2");
    await select("Régent de cire");
    await expect(page.locator(".right-column .c-action-economy")).toContainText(
      "Ruptures : 2 / 3"
    );
    if (errors.length) throw new Error(errors.join(" | "));
    console.log(
      "PNJ natifs : import, instances, cartes, DB/VB, ruptures, phases, essaim et rechargement validés dans Chrome."
    );
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
