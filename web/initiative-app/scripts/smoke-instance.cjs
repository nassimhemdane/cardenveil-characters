const { chromium, expect } = require("@playwright/test");
const origin = process.argv[2] || "http://127.0.0.1:8765";
(async () => {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 1366, height: 768 }
    });
    const errors = [];
    page.on("pageerror", err => {
      errors.push(err.message);
      console.error(err.message);
    });
    page.setDefaultTimeout(7500);
    await page.goto(origin + "/initiative/?pnj=choufleur", {
      waitUntil: "networkidle"
    });
    const sheet = page.locator(".right-column"),
      rows = page.locator("tr.combatant");
    const edit = sheet.getByLabel("Modifier cette instance", { exact: true });
    const field = name =>
      sheet.locator(".cv-instance").getByLabel(name, { exact: true });
    const done = sheet.getByText("Terminé", { exact: true });
    const select = async i =>
      rows.nth(i).locator(".combatant__selection-button").click();
    await select(0);
    await edit.click();
    await expect(field("PV actuels")).toBeVisible();
    await sheet.screenshot({ path: "../../.codex-runtime/instance.png" });
    // Identité de l'instance : nom, initiative, rôle et visibilité.
    await field("Nom").fill("Choufleur l'Ancien");
    await field("Nom").press("Enter");
    await expect(rows.first()).toContainText("Choufleur l'Ancien");
    await field("Initiative").fill("23");
    await field("Initiative").press("Enter");
    await expect(rows.first()).toContainText("23");
    await field("Rôle").selectOption("allie");
    await expect(field("Rôle")).toHaveValue("allie");
    await sheet.locator(".cv-instance").getByText("Masqué aux joueurs").click();
    await expect(
      sheet.locator(".cv-instance .cv-instance-check input")
    ).toBeChecked();
    await sheet.locator(".cv-instance").getByText("Masqué aux joueurs").click();
    await field("Rôle").selectOption("ennemi");
    await field("PV actuels").fill("117");
    await expect(rows.first()).toContainText("117/");
    await field("PV max").fill("222");
    await field("PV max").press("Enter");
    await expect(rows.first()).toContainText("117/222");
    await field("PV temp.").fill("7");
    await field("Armure").fill("12");
    await field("Force").fill("25");
    await expect(rows.first().locator(".combatant__ac")).toContainText("12");
    await done.click();
    await expect(sheet.locator(".cv-stat-tiles")).toContainText("25");
    await expect(sheet.locator(".c-sheet-secondary")).toContainText("12");
    await page.keyboard.press("e");
    await expect(field("PV temp.")).toHaveValue("7");
    await expect(field("Force")).toHaveValue("25");
    await sheet.getByText("Fiche complète", { exact: true }).click();
    await expect(sheet.locator(".c-native-editor")).toBeVisible();
    await sheet.screenshot({
      path: "../../.codex-runtime/advanced-instance.png"
    });
    await sheet.getByLabel("Enregistrer la fiche").first().click();
    await expect(field("PV actuels")).toHaveValue("117");
    await done.click();
    const lib = page.locator(".v2-library");
    await page
      .getByRole("button", { name: "Ajouter des combattants", exact: true })
      .click();
    await lib.getByRole("button", { name: "PJs", exact: true }).click();
    const pj = lib.locator(".v2-library-rows>div").first();
    const name = await pj.locator("b").innerText();
    await pj
      .getByRole("button", { name: "Ajouter " + name, exact: true })
      .click();
    await lib.getByRole("button", { name: "Fermer la gestion" }).click();
    const player = rows.filter({ hasText: name }).first();
    await player.locator(".combatant__selection-button").click();
    await edit.click();
    await field("Agilité").fill("21");
    await field("Armure").fill("9");
    await field("Parade").fill("14");
    await done.click();
    await expect(sheet.locator(".cv-stat-tiles")).toContainText("21");
    await expect(sheet.locator(".c-sheet-secondary")).toContainText("14");
    await expect(player.locator(".combatant__ac")).toContainText("9");
    await rows
      .filter({ hasText: "Choufleur" })
      .first()
      .locator(".combatant__selection-button")
      .click();
    await edit.click();
    await expect(field("Armure")).toHaveValue("12");
    await done.click();
    await page.reload({ waitUntil: "networkidle" });
    await expect(rows).toHaveCount(2);
    await expect(player.locator(".combatant__ac")).toContainText("9");
    await expect(rows.filter({ hasText: "Choufleur" }).first()).toContainText(
      "117+7/222"
    );
    await player.locator(".combatant__selection-button").click();
    await page.keyboard.press("Shift+e");
    await expect(field("Agilité")).toHaveValue("21");
    await expect(field("Parade")).toHaveValue("14");
    await done.click();
    await page
      .getByRole("button", { name: "Ajouter des combattants", exact: true })
      .click();
    await lib
      .getByRole("button", { name: "PNJs", exact: true })
      .first()
      .click();
    await lib.getByLabel("Rechercher un combattant").fill("Choufleur");
    await lib
      .getByRole("button", { name: /Ajouter Choufleur/ })
      .first()
      .click();
    await lib.getByRole("button", { name: "Fermer la gestion" }).click();
    const copies = rows.filter({ hasText: "Choufleur" });
    await expect(copies).toHaveCount(2);
    await expect(copies.filter({ hasText: "370/370" })).toHaveCount(1);
    await expect(copies.filter({ hasText: "117+7/222" })).toHaveCount(1);
    // Fiche complète d'un PJ : sa fiche rpsheet, enregistrée sans perdre les PV entamés.
    await player.locator(".combatant__selection-button").click();
    await edit.click();
    await field("PV actuels").fill("40");
    await field("PV actuels").press("Enter");
    await sheet.getByText("Fiche complète", { exact: true }).click();
    const full = sheet.locator(".c-native-editor");
    await full.getByText("Identité", { exact: true }).first().click();
    await full.getByLabel("Nom", { exact: true }).first().fill("PJ renommé");
    await full.getByText("Caractéristiques", { exact: true }).first().click();
    await full.getByLabel("Esprit", { exact: true }).first().fill("19");
    await sheet.getByLabel("Enregistrer la fiche").first().click();
    const renamed = rows.filter({ hasText: "PJ renommé" });
    await expect(renamed).toHaveCount(1);
    await expect(renamed).toContainText("40/");
    await expect(field("Esprit")).toHaveValue("19");
    await expect(field("Agilité")).toHaveValue("21");
    await done.click();
    expect(errors).toEqual([]);
    console.log(
      "OK édition en combat PJ / PNJ, PV, armure, stats, raccourci et fiche complète"
    );
  } catch (err) {
    console.error(err);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
