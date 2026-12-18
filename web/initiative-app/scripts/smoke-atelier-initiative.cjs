const { chromium } = require("@playwright/test");

(async () => {
  const origin = new URL(process.argv[2] || "http://127.0.0.1:8765").origin;
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 }
    });
    await context.route("**/*", route =>
      route.request().url().startsWith(origin)
        ? route.continue()
        : route.abort()
    );
    const errors = [];
    context.on("page", page =>
      page.on("pageerror", error => errors.push(error.message))
    );
    const tracker = await context.newPage();
    await tracker.goto(`${origin}/initiative/`);
    await tracker.getByRole("button",{name:"Ajouter des combattants",exact:true}).click();
    const library = tracker.locator(".libraries");
    await library.getByText("Templates Cardenveil", { exact: true }).click();
    for (const [name, armor, expression] of [
      ["Sentinelle prismatique", "4", "1d20 + 4"],
      ["Tisseuse des brumes", "2", "1d20 + 6"],
      ["Hydre des éclats", "6", "1d20 + 6"]
    ]) {
      if(!await library.isVisible())await tracker.getByRole('button',{name:'Ajouter des combattants',exact:true}).click();
      if(!await library.getByText(name,{exact:true}).isVisible())await library.getByText('Templates Cardenveil',{exact:true}).click();
      await library.getByText(name, { exact: true }).click();
      const row = tracker
        .locator(".center-column tr.combatant")
        .filter({ hasText: name });
      await row.locator(".combatant__selection-button").click();
      if ((await row.locator(".combatant__ac").innerText()).trim() !== armor)
        throw new Error(`Wrong armor for ${name}`);
      const detail = tracker.locator(".right-column");
      await detail.locator('.cv-stat-tiles button').filter({hasText:'Force'}).click();
      await tracker
        .locator(".c-central-rolls .cv-result-total")
        .waitFor();
      if (await tracker.locator(".prompt--dice-roll-result select").count())
        throw new Error("Dice setting is still in the roll.");
      await tracker.locator(".prompt--dice-roll-result .prompt__close").click();
      if (
        await detail.getByText("Réactions légendaires", { exact: true }).count()
      )
        throw new Error("Legendary reactions still appear.");
      const height = await detail
        .locator(".cv-resource-row")
        .evaluate(element => element.getBoundingClientRect().height);
      if (height > 50)
        throw new Error(`Action counters are too tall (${height}px).`);
    }
    const reserves = tracker.locator(
      ".right-column .c-action-economy__legendary"
    );
    await reserves
      .getByRole("button", { name: "Action légendaire 3/3", exact: true })
      .click();
    await reserves
      .getByRole("button", { name: "Action légendaire 2/3", exact: true })
      .waitFor();
    await reserves
      .getByRole("button", { name: "Rupture légendaire 2/2", exact: true })
      .click();
    await reserves
      .getByRole("button", { name: "Rupture légendaire 1/2", exact: true })
      .waitFor();
    const hydra = tracker
      .locator(".center-column tr.combatant")
      .filter({ hasText: "Hydre des éclats" });
    await hydra.locator(".combatant__command-button.fa-eye").click();

    const atelier = await context.newPage();
    await atelier.goto(`${origin}/atelier/`);
    const openInitiative = () => atelier.getByRole("button", { name: "Afficher Initiative", exact: true }).click();
    await openInitiative();
    const panel = atelier.locator(".initiative-overlay");
    await panel.waitFor();
    const panelBounds = await panel.boundingBox();
    if (!panelBounds || panelBounds.x > 100) throw new Error("Initiative should open on the left.");
    const view = atelier.frameLocator('iframe[title="Vue joueurs Initiative"]');
    await view.getByText("Sentinelle prismatique", { exact: true }).waitFor();
    await view.getByText("Tisseuse des brumes", { exact: true }).waitFor();
    if (await view.getByText("Hydre des éclats", { exact: true }).count())
      throw new Error("Hidden creature leaked into player overlay.");
    if (await view.getByText("Voile caché", { exact: true }).count())
      throw new Error("Private effect leaked into player overlay.");
    if (await view.locator(".cardenveil-site-header").isVisible())
      throw new Error("Embedded player navigation is still visible.");
    if(!await library.isVisible())await tracker.getByRole("button",{name:"Ajouter des combattants",exact:true}).click();
    if(!await library.getByText('Garde de fer',{exact:true}).isVisible())await library.getByText('Templates Cardenveil',{exact:true}).click();
    await library.getByText("Garde de fer", { exact: true }).click();
    await view.getByText("Garde de fer", { exact: true }).waitFor();
    await atelier.reload();
    await atelier.locator('iframe[title="Vue joueurs Initiative"]').waitFor();
    await atelier
      .getByRole("button", { name: "Réduire Initiative", exact: true })
      .click();
    if (
      (await atelier
        .locator(".initiative-overlay > div")
        .evaluate(element => element.getBoundingClientRect().height)) !== 0
    )
      throw new Error("Overlay did not fold.");
    await atelier
      .getByRole("button", { name: "Déplier Initiative", exact: true })
      .click();
    await atelier.screenshot({
      path: require("path").resolve(
        __dirname,
        "../../../.codex-runtime/atelier-initiative-overlay.png"
      )
    });
    await atelier
      .getByRole("button", { name: "Fermer Initiative", exact: true })
      .click();
    await atelier.reload();
    if (await atelier.locator('iframe[title="Vue joueurs Initiative"]').count())
      throw new Error("Closed overlay reopened after reload.");
    await openInitiative();
    await atelier.getByRole("button", { name: "Masquer Initiative", exact: true }).click();
    await panel.waitFor({ state: "detached" });
    await atelier.setViewportSize({ width: 390, height: 844 });
    await openInitiative();
    await view.getByText("Sentinelle prismatique", { exact: true }).waitFor();
    const mobileBounds = await panel.boundingBox();
    const headerBounds = await atelier.locator(".sandbox-header").boundingBox();
    if (!mobileBounds || mobileBounds.x < 0 || mobileBounds.x + mobileBounds.width > 390 || mobileBounds.y < headerBounds.y + headerBounds.height)
      throw new Error("Mobile Initiative panel overlaps the navigation or leaves the viewport.");
    await atelier.screenshot({path:require("path").resolve(__dirname,"../../../.codex-runtime/atelier-initiative-mobile.png")});
    await atelier.getByRole("button", { name: "Fermer Initiative", exact: true }).click();
    if (errors.length) throw new Error(errors.join(" | "));
    console.log(
      "Three fixtures, description dice parsing, compact counters, legendary reserves and live Atelier player overlay verified."
    );
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
