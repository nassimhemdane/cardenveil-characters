const { chromium, firefox } = require("@playwright/test");

(async () => {
  const browserName = process.argv[2] || "chrome";
  const baseUrl = (
    process.argv[3] || "http://127.0.0.1:8765/initiative/"
  ).replace(/\/$/, "");
  const browser =
    browserName === "firefox"
      ? await firefox.launch({
          ...(process.env.FIREFOX_PATH
            ? { executablePath: process.env.FIREFOX_PATH }
            : {}),
          headless: true
        })
      : await chromium.launch({ channel: "chrome", headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 }
  });
  try {
    const origin = new URL(baseUrl).origin;
    await context.route("**/*", route =>
      new URL(route.request().url()).origin === origin
        ? route.continue()
        : route.abort()
    );
    await context.addInitScript(() => {
      localStorage.setItem("ImprovedInitiative.User.Settings", "{invalid-json");
    });
    const pageErrors = [];
    const failedUrls = [];
    const tracker = await context.newPage();
    tracker.on("pageerror", error => pageErrors.push(error.message));
    tracker.on("response", response => {
      if (response.status() >= 400)
        failedUrls.push(`${response.status()} ${response.url()}`);
    });
    await tracker.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await tracker.locator("#app__container").waitFor({ state: "visible" });
    await tracker.waitForFunction(
      () => document.querySelector("#app__container")?.children.length > 0
    );
    await tracker
      .locator(".cardenveil-site-header")
      .waitFor({ state: "visible" });
    await tracker.locator(".encounter-view").waitFor();
    await tracker.getByRole('button',{name:'Ajouter des combattants',exact:true}).click();
    const layout = await tracker.evaluate(() => {
      const selectors = [".left-column", ".center-column"];
      return selectors.map(selector => {
        const element = document.querySelector(selector);
        const rect = element?.getBoundingClientRect();
        return { selector, width: rect?.width || 0, height: rect?.height || 0 };
      });
    });
    if (layout.some(column => column.width < 250 || column.height < 500)) {
      throw new Error(
        `Mise en page Improved Initiative vide ou écrasée : ${JSON.stringify(
          layout
        )}`
      );
    }
    const libraries = tracker.locator(".libraries");
    await libraries.getByText("Templates Cardenveil", { exact: true }).click();
    await libraries.getByText("Garde de fer", { exact: true }).waitFor();
    await libraries.getByText("Garde de fer", { exact: true }).click();
    const testCreatureRow = tracker
      .locator(".center-column .combatant__selection-button")
      .filter({ hasText: "Garde de fer" });
    await testCreatureRow.waitFor();
    await testCreatureRow.click();
    await tracker.getByText("Philosophie de combat", { exact: true }).waitFor();
    const economy = tracker.locator(".right-column .c-action-economy");
    if (await economy.locator("details, summary").count())
      throw new Error("Action counters should always be visible.");
    await economy.locator('.cv-resource-row').waitFor();
    if(await economy.locator('.cv-resource-row>div').count()!==4)throw new Error('Expected four action counters.');
    for(let i=0;i<4;i++){await economy.locator('.cv-resource-row>div').nth(i).getByRole('button').first().click();await tracker.locator('.encounter-view').waitFor();}
    if(await economy.locator('.cv-resource-row>div').first().getByRole('button').first().isEnabled())throw new Error('Spent action remains enabled');
    await tracker.locator(".c-button--start-encounter").click();
    await tracker.locator(".roll-initiative button[type=submit]").click();
    await tracker.locator(".encounter-view").waitFor();
    if (
      (await tracker
        .getByText("Position narrative", { exact: true })
        .count()) ||
      (await tracker
        .getByText("Visible pour les joueurs", { exact: true })
        .count())
    )
      throw new Error(
        "Legacy role or player-visibility controls are still visible in the selected combatant panel."
      );
    const statLayout = await tracker
      .locator(".right-column .cv-stat-tiles")
      .evaluate(element => getComputedStyle(element).display);
    if (statLayout !== "grid")
      throw new Error(`Expected a horizontal stat grid (${statLayout}).`);
    const statButtons = tracker.locator(
      ".right-column .cv-stat-tiles button"
    );
    const rows = await statButtons.evaluateAll(elements =>
      elements.map(element => Math.round(element.getBoundingClientRect().top))
    );
    if (rows.length !== 4 || new Set(rows).size !== 1)
      throw new Error("The four stats must occupy the same row.");
    await statButtons.first().click();
    const dicePrompt = tracker.locator(".prompt--dice-roll-result").last();
    await tracker.locator('.c-central-rolls .cv-result-total strong').waitFor();
    const simpleTotal = await tracker
      .locator(".c-central-rolls .cv-result-total strong")
      .innerText();
    if (await dicePrompt.locator("select").count())
      throw new Error("Dice choice must only appear in settings.");
    await dicePrompt.locator(".prompt__close").click();
    const setDiceDisplay = async mode => {
      await tracker.locator(".c-button--settings").click();
      await tracker
        .getByRole("button", { name: "Options", exact: true })
        .click();
      await tracker
        .locator('select[name="Cardenveil.DiceDisplay"]')
        .selectOption(mode);
      if (await tracker.locator('select[name="Cardenveil.AcMode"]').count())
        throw new Error("AC settings should not be exposed.");
      await tracker.locator(".settings .save-and-close").click();
    };
    await setDiceDisplay("atelier");
    await statButtons.first().click();
    const currentTotal = await tracker
      .locator(".c-central-rolls .cv-result-total strong")
      .innerText();
    const diceFrame=tracker.locator('iframe[title="Dés 3D Cardenveil"]');await diceFrame.waitFor();
    const animatedTotal=new URL(await diceFrame.getAttribute('src'),baseUrl).searchParams.get('total');
    if(currentTotal!==animatedTotal)throw new Error('Animated dice changed the result');
    await tracker.locator('.dice-overlay-header span').filter({hasText:'Résultat du lancer'}).waitFor({timeout:60000});
    if(await tracker.locator('.dice-overlay [role=alert]').count())throw new Error('Animation 3D en erreur');
    await tracker.getByRole('button',{name:'Fermer les dés',exact:true}).click({timeout:60000});
    await dicePrompt.locator(".prompt__close").click();
    await setDiceDisplay("simple");
    const colorButton = tracker.getByRole("button", {
      name: "Couleur de Garde de fer",
      exact: true
    });
    await colorButton.click();
    const hexInput = tracker.locator(".sketch-picker input").first();
    await hexInput.fill("ff0066");
    await hexInput.press("Tab");
    await tracker.waitForFunction(
      () =>
        document.querySelector(".combatant__color")?.style.color ===
        "rgb(255, 0, 102)"
    );
    await tracker.locator(".combatant--header").click();
    const armor = await tracker
      .locator(".center-column tr.combatant .combatant__ac")
      .first()
      .innerText();
    if (armor.trim() !== "3")
      throw new Error(`Expected Garde de fer's armor (3), got ${armor}.`);
    const selectedWidth = await tracker
      .locator(".center-column")
      .evaluate(element => element.getBoundingClientRect().width);
    await tracker
      .getByRole("button", { name: "Fermer la fiche", exact: true })
      .click();
    await tracker.locator(".right-column").waitFor({ state: "detached" });
    const closedWidth = await tracker
      .locator(".center-column")
      .evaluate(element => element.getBoundingClientRect().width);
    if (closedWidth <= selectedWidth)
      throw new Error("Closing the statblock did not release its space.");
    await testCreatureRow.click();
    await tracker.keyboard.press("h");
    if (await tracker.locator(".modal-blur").count())
      throw new Error(
        "A beige modal overlay blocked the tracker after toggling player visibility."
      );
    await tracker.locator(".c-button--open-library").click();
    await libraries.getByText("Personnages", { exact: true }).click();
    await libraries.getByText("Cardenveil", { exact: true }).click();
    await libraries.getByText("Afreaux Shaufeois", { exact: true }).waitFor();
    await tracker.locator("button.new").first().click();
    await tracker
      .getByRole("heading", { name: "Fiche de créature Cardenveil" })
      .waitFor();
    await tracker
      .getByRole("button", { name: "Ajouter une capacité", exact: true })
      .click();
    await tracker.getByText("Nouvelle capacité", { exact: true }).waitFor();
    await tracker
      .getByRole("button", { name: "Ajouter un effet", exact: true })
      .click();
    const license = await context.request.get(`${baseUrl}/LICENSE.txt`);
    if (
      !license.ok() ||
      !(await license.text()).includes("Copyright (c) 2015 Evan Bailey")
    )
      throw new Error("MIT license attribution missing from static build");
    const characters = await context.request.get(
      `${baseUrl}/data/cardenveil-characters/index.json`
    );
    if (!characters.ok() || (await characters.json()).length < 1)
      throw new Error("Cardenveil characters were not generated.");
    const templates = await context.request.get(
      `${baseUrl}/data/enemy-templates/index.json`
    );
    if (!templates.ok() || (await templates.json()).length !== 8)
      throw new Error(
        "The three interface test creatures and five original templates were not generated."
      );
    const bestiary = await context.request.get(
      `${baseUrl}/data/bestiaire/index.json`
    );
    if (!bestiary.ok() || (await bestiary.json()).length !== 48)
      throw new Error("The 48 bestiary creatures were not generated.");

    const player = await context.newPage();
    player.on("pageerror", error => pageErrors.push(error.message));
    player.on("response", response => {
      if (response.status() >= 400)
        failedUrls.push(`${response.status()} ${response.url()}`);
    });
    await player.goto(`${baseUrl}/player.html?encounter=local`, {
      waitUntil: "networkidle"
    });
    await player
      .locator("#playerview__container")
      .waitFor({ state: "attached" });
    await player.evaluate(() =>
      localStorage.setItem(
        "cardenveil.improved-initiative.player-view.local",
        JSON.stringify({
          encounterState: {
            ActiveCombatantId: "smoke-combatant",
            RoundCounter: 1,
            ElapsedSeconds: 0,
            SaveEncounterDefaults: null,
            Combatants: [
              {
                Name: "JSON Smoke Combatant",
                HPDisplay: "12 / 12",
                HPColor: "green",
                HealthState: "healthy",
                Initiative: 17,
                Id: "smoke-combatant",
                Tags: [],
                IsPlayerCharacter: false,
                ImageURL: ""
              }
            ]
          }
        })
      )
    );
    await player.reload({ waitUntil: "networkidle" });
    await player.getByText("JSON Smoke Combatant").waitFor();
    if (pageErrors.length)
      throw new Error(
        `Browser errors: ${pageErrors.join(" | ")}; requests: ${failedUrls.join(
          " | "
        )}`
      );
    console.log(
      `Static tracker and player view rendered in ${browserName} without browser errors.`
    );
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
