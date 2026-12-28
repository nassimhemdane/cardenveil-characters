// Parcours complet de la Forge dans Chrome headless, sur le site construit (web/public).
//   npm run build && node tests/forge-browser.mjs
import { createServer } from 'node:http';
import { readFileSync, existsSync, mkdtempSync, createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const publicRoot = fileURLToPath(new URL('../../public/', import.meta.url));
const shots = fileURLToPath(new URL('../.tmp/', import.meta.url));
const demo = readFileSync(new URL('./fixtures/forge/demo-complet.rpsheet.json', import.meta.url), 'utf8');
const browser = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const types = { '.svg': 'image/svg+xml', '.js': 'application/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp' };

const server = createServer((req, res) => {
  const name = path.resolve(publicRoot, '.' + decodeURIComponent(req.url.split('?')[0]));
  const relative = path.relative(publicRoot, name);
  if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403).end(); return; }
  const target = path.extname(name) ? name : path.join(name, 'index.html');
  if (!existsSync(target)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': types[path.extname(target)] || 'application/octet-stream' });
  createReadStream(target).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const profile = mkdtempSync(path.join(tmpdir(), 'cardenveil-forge-'));
const child = spawn(browser, ['--headless', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore', windowsHide: true });
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let ws;
try {
  const active = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(active); i++) await delay(100);
  const port = readFileSync(active, 'utf8').split('\n')[0];
  const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then(response => response.json());
  ws = new WebSocket(targets.find(target => target.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const waiting = new Map();
  const errors = [];
  ws.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const pending = waiting.get(message.id);
      waiting.delete(message.id);
      message.error ? pending.reject(Error(message.error.message)) : pending.resolve(message.result);
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map(arg => arg.description || arg.value).join(' '));
    } else if (message.method === 'Runtime.exceptionThrown') {
      errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    }
  };
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const current = ++id;
    waiting.set(current, { resolve, reject });
    ws.send(JSON.stringify({ id: current, method, params }));
  });
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) {
      mkdirSync(shots, { recursive: true });
      writeFileSync(path.join(shots, 'last-expression.js'), expression);
      throw Error((result.exceptionDetails.exception?.description || result.exceptionDetails.text) + '\nErreurs navigateur : ' + errors.join('\n'));
    }
    return result.result.value;
  }
  async function screenshot(name, width = 1440, height = 1000) {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    await delay(250);
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    mkdirSync(shots, { recursive: true });
    writeFileSync(path.join(shots, name), Buffer.from(data, 'base64'));
  }
  const helpers = `
    const pause = (ms = 60) => new Promise(r => setTimeout(r, ms));
    async function until(fn, label) { for (let i = 0; i < 250; i++) { const v = fn(); if (v) return v; await pause(); } throw Error('Délai dépassé : ' + label + '\\n' + document.body.innerText.slice(0, 600)); }
    const button = (text, root = document) => [...root.querySelectorAll('button, a.button, label.forge-action')].find(b => b.textContent.trim() === text);
    const click = (text, root) => { const b = button(text, root); if (!b) throw Error('Bouton absent : ' + text); b.click(); };
    const section = id => document.getElementById('section-' + id);
    const field = (root, label) => [...root.querySelectorAll('.forge-field')].find(f => f.querySelector('.forge-field-label')?.firstChild?.textContent.trim() === label)?.querySelector('input, textarea, select');
    const fill = (element, value) => { if (!element) throw Error('Champ absent'); element.value = value; if (element.tagName !== 'SELECT') element.dispatchEvent(new Event('input', { bubbles: true })); element.dispatchEvent(new Event('change', { bubbles: true })); };
    const type = (label, value) => fill(field(section('identite'), label), value);
    const confirm = async label => { await until(() => document.querySelector('dialog.forge-confirm[open]:not(.forge-item-dialog):not(.forge-picto-dialog):not(.forge-race-dialog):not(.forge-import)'), 'dialogue'); click(label, document.querySelector('dialog.forge-confirm[open]:not(.forge-item-dialog):not(.forge-picto-dialog):not(.forge-race-dialog):not(.forge-import)')); await until(() => !document.querySelector('dialog[open].forge-confirm:not(.forge-item-dialog):not(.forge-picto-dialog):not(.forge-race-dialog):not(.forge-import)'), 'fermeture dialogue'); };
    const rows = status => [...document.querySelectorAll('.forge-row[data-status="' + status + '"]')];
    const row = label => [...document.querySelectorAll('.forge-derived-row')].find(r => r.querySelector('.forge-derived-label').textContent === label);
  `;

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: origin + '/forge/' });
  await delay(400);

  // 1. Page vide, navigation, création, tutoriel, modes.
  await evaluate(`(async () => { ${helpers}
    await until(() => document.querySelector('.forge-empty'), 'état vide');
    const nav = document.querySelector('#cv-navigation a[aria-current="page"]');
    if (nav?.getAttribute('href') !== '/forge/') throw Error('Lien Forge non actif dans la navigation');
    click('Nouveau personnage', document.querySelector('.forge-list-head'));
    await until(() => document.querySelector('.forge-editor'), 'éditeur');
    if (document.querySelectorAll('.forge-section').length !== 10) throw Error('10 sections attendues');
    if (!document.querySelector('.forge-steps')) throw Error('Le mode tutoriel doit afficher les étapes');
    const campaign = [...document.querySelectorAll('.forge-modes .chip')].find(b => b.textContent.includes('Campagne'));
    if (!campaign?.disabled) throw Error('Le mode Campagne doit être grisé');
    const toggle = document.querySelector('.forge-tutorial-toggle input');
    toggle.click(); await pause(100);
    if (document.querySelector('.forge-tip') || document.querySelector('.forge-steps')) throw Error('Le tutoriel décoché doit masquer les explications');
    toggle.click(); await pause(100);
    if (!document.querySelector('.forge-steps')) throw Error('Le tutoriel recoché doit réafficher les étapes');
    type('Nom', 'Aldra Venn'); type('Niveau', '2'); type('Yeux', 'Gris');
    click('Choisir…', section('identite'));
    const raceDialog = await until(() => document.querySelector('dialog.forge-race-dialog[open]'), 'choix de race');
    if (raceDialog.querySelectorAll('.forge-race-card').length !== 26) throw Error('26 races attendues');
    if (raceDialog.querySelectorAll('.forge-race-image img').length < 25) throw Error('Illustrations des races absentes');
    [...raceDialog.querySelectorAll('.forge-race-card')].find(c => c.querySelector('.forge-race-name').textContent === 'Demi-Elfe').click();
    await until(() => field(section('identite'), 'Race').value === 'Demi-Elfe', 'race choisie');
    await until(() => document.querySelector('.forge-save')?.textContent === 'Enregistré', 'sauvegarde automatique');
  })()`);
  await screenshot('forge-editor.png', 1440, 1000);
  await evaluate(`(async () => { ${helpers} click('Choisir…', section('identite')); await until(() => document.querySelector('dialog.forge-race-dialog[open]'), 'choix de race'); })()`);
  await screenshot('forge-race-picker.png', 1440, 1000);
  await evaluate(`(async () => { document.querySelector('dialog.forge-race-dialog').close(); })()`);

  // 1 bis. Caractéristiques, statistiques dérivées, synchronisation.
  await evaluate(`(async () => { ${helpers}
    const stat = id => document.querySelector('.forge-stat[data-stat="' + id + '"]');
    const setStat = (id, value) => fill(stat(id).querySelector('input'), value);
    setStat('force', 14); setStat('agilite', 12); setStat('esprit', 14);
    click('+', stat('esprit'));
    await until(() => stat('esprit').querySelector('input').value === '16', 'pas de 2');
    setStat('social', 8);
    await until(() => document.querySelector('.forge-budget-total').textContent.includes('50'), 'budget');
    if (!document.querySelector('#section-caracteristiques .forge-diagnostics').textContent.includes('2 points restants')) throw Error('Diagnostic du budget absent');
    if (stat('force').querySelector('.forge-stat-mod').textContent.trim() !== 'ƒ Mod. +2') throw Error('Modificateur : ' + stat('force').querySelector('.forge-stat-mod').textContent);
    click('+', stat('social'));
    await until(() => !document.querySelector('#section-caracteristiques .forge-diagnostics'), 'répartition conforme');
    if (row('Seuil de miss') || [...document.querySelectorAll('.forge-field-label')].some(l => /inspiration/i.test(l.textContent))) throw Error('Les valeurs de jeu ne doivent plus apparaître');
    fill(row('PV max').querySelector('input'), '120');
    await until(() => row('PV max').dataset.status === 'differs', 'écart signalé');
    const sync = document.querySelector('.forge-sync');
    if (!sync.textContent.startsWith('Synchroniser (')) throw Error('Bouton Synchroniser : ' + sync.textContent);
    sync.click();
    await until(() => row('PV max').querySelector('input').value === '130', 'PV appliqués');
    if (row('Mouvement').querySelector('input').value !== '11' || row("Tokens d'Esprit").querySelector('input').value !== '4') throw Error('Calculs non appliqués');
    if (row('Parade').querySelector('input').value !== '1') throw Error('Parade sans arme : mod. Agilité attendu, reçu ' + row('Parade').querySelector('input').value);
    if (document.querySelector('.forge-sync').textContent !== '✓ Synchronisé') throw Error('Après synchronisation : ' + document.querySelector('.forge-sync').textContent);
    const undo = await until(() => [...document.querySelectorAll('.forge-notice .forge-action')].find(b => b.textContent === 'Annuler'), 'annulation proposée');
    undo.click();
    await until(() => row('PV max').querySelector('input').value === '120', 'annulation');
    click('⚠ Appliquer', row('PV max'));
    await until(() => row('PV max').dataset.status === 'match', 'application unitaire');
    document.getElementById('section-caracteristiques').scrollIntoView();
    await until(() => document.querySelector('.forge-save')?.textContent === 'Enregistré', 'sauvegarde');
  })()`);
  await screenshot('forge-stats.png', 1440, 1100);

  // 1 ter. Compétences, race, totem et capacités, équipement, aspects, synthèse.
  await evaluate(`(async () => { ${helpers}
    const skill = name => [...document.querySelectorAll('.forge-skill')].find(b => b.querySelector('.forge-skill-name').textContent === name);
    const count = () => document.querySelector('.forge-skills-count strong').textContent;
    for (const name of ['Athlétisme', 'Acrobaties', 'Arcanes', 'Perception']) { skill(name).click(); await pause(); }
    await until(() => count() === '4', '4 maîtrises');
    if (skill('Arcanes').querySelector('.forge-skill-mod').textContent !== '+6') throw Error('Mod. maîtrisé : ' + skill('Arcanes').querySelector('.forge-skill-mod').textContent);
    if (skill('Persuasion').dataset.state !== 'inactive') throw Error('Persuasion devrait être disponible (maîtrise raciale)');
    skill('Persuasion').click();
    await until(() => count() === '5', 'maîtrise raciale');
    if (skill('Culture').dataset.state !== 'unavailable') throw Error('Culture devrait être indisponible (budget atteint)');
    skill('Culture').click(); await pause(150);
    if (count() !== '5') throw Error('Une compétence indisponible ne doit pas être maîtrisée');

    // Race : fiche de race illustrée, bonus par bouton.
    if (!section('traits').querySelector('.forge-race-portrait img')) throw Error('Illustration de la race absente');
    click('Changer de race', section('traits'));
    const raceDialog = await until(() => document.querySelector('dialog.forge-race-dialog[open]'), 'choix de race');
    [...raceDialog.querySelectorAll('.forge-race-card')].find(c => c.querySelector('.forge-race-name').textContent === 'Nain').click();
    const applyRacial = await until(() => [...section('traits').querySelectorAll('button')].find(b => b.textContent.startsWith('Appliquer les bonus raciaux')), 'bouton bonus raciaux');
    if (row('PV max').querySelector('input').value !== '130') throw Error('Le bonus racial ne doit pas être appliqué sans clic');
    applyRacial.click();
    await until(() => row('PV max').querySelector('input').value === '158' && row('PV max').dataset.status === 'racial', 'PV du Nain');
    if (!section('competences').querySelector('.forge-diagnostics')?.textContent.includes('plafond de 0')) throw Error('Le dépassement doit être signalé pour un Nain');
    type('Race', 'Demi-Elfe');
    await until(() => !section('competences').querySelector('.forge-diagnostics'), 'retour Demi-Elfe');

    // Totem et capacité manuelle.
    fill(field(section('totem'), 'Nom du Totem'), 'Miroir brisé');
    click('+ Capacité', section('totem'));
    const body = await until(() => section('totem').querySelector('.forge-capacity-body'), 'capacité ouverte');
    fill(field(body, 'Nom'), 'Éclat');
    fill(field(body, 'Couleur'), 'heart');
    fill(field(body, 'Incantation'), 'Esprit');
    fill(field(body, 'Base'), '12');
    await until(() => body.querySelector('.forge-cost-calc'), 'calcul incantation');
    body.querySelector('.forge-cost-calc .forge-action').click();
    await until(() => body.querySelectorAll('.forge-cost-calc').length === 2 && body.querySelectorAll('.forge-cost-calc')[1].textContent.includes('6'), 'total calculé');
    body.querySelectorAll('.forge-cost-calc')[1].querySelector('.forge-action').click();
    await until(() => section('totem').querySelector('.forge-capacity-cost').textContent.replace(/[^\\d-]/g, '') === '6', 'coût total');
    if (section('totem').querySelector('.forge-suit').textContent !== '♥') throw Error('Enseigne de la capacité');

    // Pictogramme : recherche et choix.
    click('Pictogramme…', body);
    const pictoDialog = await until(() => document.querySelector('dialog.forge-picto-dialog[open]'), 'choix de pictogramme');
    fill(pictoDialog.querySelector('input[type=search]'), 'bouclier');
    await until(() => pictoDialog.querySelectorAll('.forge-picto-cell').length > 0 && pictoDialog.querySelectorAll('.forge-picto-cell').length < 240, 'résultats filtrés');
    pictoDialog.querySelector('.forge-picto-cell').click();
    await until(() => !button('Choisir', pictoDialog)?.disabled, 'choix activé');
    click('Choisir', pictoDialog);
    await until(() => !pictoDialog.open && section('totem').querySelector('.forge-capacity-icon img')?.src.startsWith('data:image/svg+xml'), 'pictogramme enregistré');

    // Générateur de modèles.
    click('Générer 8 modèles', section('totem'));
    const generator = await until(() => section('totem').querySelector('.forge-generator'), 'générateur');
    if (field(generator, 'Archétype').value) throw Error('Aucun archétype ne doit être détecté avec 14/12/16/10 (écarts < 4)');
    fill(field(generator, 'Archétype'), 'esprit-force');
    await until(() => generator.textContent.includes('principal'), "description de l'archétype");
    click('Générer', generator);
    await confirm('Générer');
    await until(() => section('totem').querySelectorAll('.forge-capacity').length === 9, '8 modèles ajoutés');
    const icons = [...section('totem').querySelectorAll('.forge-capacity-icon img')];
    if (icons.length !== 9 || !icons.every(img => img.src.startsWith('data:image/svg+xml'))) throw Error('Pictogrammes des modèles : ' + icons.length);
    if (!section('totem').querySelector('.forge-capacity-tip')) throw Error('Conseils des modèles absents en mode tutoriel');

    // Équipement : catalogue → ajouter et équiper.
    async function addFromCatalogue(name, values, equip = true) {
      click('+ Ajouter un objet', section('equipement'));
      const dialog = await until(() => document.querySelector('dialog.forge-item-dialog[open]'), 'catalogue');
      [...dialog.querySelectorAll('.forge-catalogue-item')].find(b => b.querySelector('strong').textContent === name).click();
      await until(() => field(dialog, 'Nom')?.value === name, 'formulaire prérempli');
      for (const [label, value] of Object.entries(values)) fill(field(dialog, label), value);
      click(equip ? 'Ajouter et équiper' : 'Ajouter au sac', dialog);
      await until(() => !dialog.open, 'objet ajouté');
    }
    await addFromCatalogue('Plastron', { Armure: '3', Déflexion: '1' });
    await addFromCatalogue('Bottes', { Vitesse: '2' });
    await addFromCatalogue('Épée longue', {});
    await addFromCatalogue('Dague', {}, false);
    const slotRow = label => [...section('equipement').querySelectorAll('.forge-slot-row')].find(r => r.querySelector('.forge-slot-label').textContent === label);
    if (!slotRow('Plastron').textContent.includes('Plastron') || !slotRow('Main principale').textContent.includes('Épée longue')) throw Error('Équipement non équipé : ' + section('equipement').innerText.slice(0, 300));
    if (section('equipement').querySelectorAll('.forge-bag-item').length !== 1) throw Error('Le sac doit contenir la dague seule');
    click('Main secondaire', section('equipement').querySelector('.forge-bag-item'));
    await until(() => slotRow('Main secondaire').textContent.includes('Dague'), 'dague en main secondaire');
    await until(() => document.querySelector('.forge-sync').textContent.startsWith('Synchroniser ('), 'équipement à synchroniser');
    document.querySelector('.forge-sync').click();
    await until(() => row('Armure').querySelector('input').value === '3', 'armure synchronisée');
    if (row('Mouvement').querySelector('input').value !== '13') throw Error('Vitesse des bottes : ' + row('Mouvement').querySelector('input').value);
    if (row('Garde').querySelector('input').value !== '4') throw Error('Garde : ' + row('Garde').querySelector('input').value);   // épée 4 ; la dague (Lancer) compte comme arme de jet, règle de l'Atelier
    if (row('Parade').querySelector('input').value !== '8') throw Error('Parade : ' + row('Parade').querySelector('input').value);   // déflexion 1 + garde 4 + (Force +2, Agilité +1)

    // Aspects : le 5e est indisponible ; plus de champ Bonds.
    if (field(section('narratif'), 'Bonds')) throw Error('Le champ Bonds doit avoir disparu');
    fill(field(section('narratif'), 'Background'), 'Archiviste itinérante.');
    fill(field(section('narratif'), 'Goal'), 'Retrouver la bibliothèque engloutie.');
    for (const label of ['Cicatrice de vie', 'Instinct', 'Croyances', 'Réputation']) { fill(field(section('narratif'), label), 'Texte ' + label); await pause(); }
    await until(() => section('narratif').querySelector('.forge-count').textContent.trim().startsWith('4 /'), '4 aspects');
    if (!field(section('narratif'), 'Pulsion').disabled) throw Error('Le 5e aspect doit être indisponible');

    // Synthèse.
    await until(() => section('synthese').querySelectorAll('.forge-checklist li[data-done="true"]').length === 9, 'liste complète');
    if (document.querySelector('.forge-toc a[href="#section-competences"]').dataset.progress !== 'done') throw Error('Avancement du sommaire');
    await until(() => document.querySelector('.forge-save')?.textContent === 'Enregistré', 'sauvegarde');
    section('competences').scrollIntoView();
  })()`);
  await screenshot('forge-skills.png', 1440, 1100);
  for (const [name, sectionId] of [['forge-traits.png', 'traits'], ['forge-totem.png', 'totem'], ['forge-equipment.png', 'equipement'], ['forge-narrative.png', 'narratif'], ['forge-summary.png', 'synthese']]) {
    await evaluate(`(async () => { document.getElementById('section-${sectionId}').scrollIntoView(); })()`);
    await screenshot(name, 1440, 1100);
  }
  await evaluate(`(async () => { ${helpers} click('+ Ajouter un objet', section('equipement')); await until(() => document.querySelector('dialog.forge-item-dialog[open]'), 'catalogue'); })()`);
  await screenshot('forge-item-picker.png', 1440, 1000);
  await evaluate(`(async () => { ${helpers} document.querySelector('dialog.forge-item-dialog').close(); if (!section('totem').querySelector('.forge-capacity-body')) section('totem').querySelector('.forge-capacity-summary').click(); await until(() => section('totem').querySelector('.forge-capacity-body'), 'capacité'); click('Pictogramme…', section('totem').querySelector('.forge-capacity-body')); await until(() => document.querySelector('dialog.forge-picto-dialog[open]'), 'pictos'); fill(document.querySelector('dialog.forge-picto-dialog input[type=search]'), 'feu'); await pause(200); })()`);
  await screenshot('forge-picto-picker.png', 1440, 1000);
  await evaluate(`(async () => { document.querySelector('dialog.forge-picto-dialog').close(); })()`);

  // 1 quater. Import d'un JSON dans le personnage, selon les trois priorités, avec annulation.
  const partial = JSON.stringify({ identity: { nom: 'Aldra Importée', cheveux: 'Noirs', race: '' }, stats: { force: 10, agilite: 14, esprit: 16, social: 12 }, narrative: { liens: 'Sœur de Brin.' } });
  await evaluate(`(async () => { ${helpers}
    const name = () => document.querySelector('.forge-band-name').textContent;
    const identity = label => field(section('identite'), label);
    async function importAs(mode) {
      const input = document.querySelector('.forge-band-actions input[type=file]');
      const transfer = new DataTransfer();
      transfer.items.add(new File([${JSON.stringify(partial)}], 'partiel.json', { type: 'application/json' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      const dialog = await until(() => document.querySelector('dialog.forge-import[open]'), "fenêtre d'import");
      dialog.querySelector('input[value="' + mode + '"]').click();
      await pause(80);
      return dialog;
    }
    async function undo() {
      const button = await until(() => [...document.querySelectorAll('.forge-notice')].reverse().find(n => n.textContent.includes('mis à jour'))?.querySelector('.forge-action'), 'annulation');
      button.click();
      await until(() => name() === 'Aldra Venn' && identity('Cheveux').value === '', 'fiche restaurée');
    }
    let dialog = await importAs('existing');
    const preview = [...dialog.querySelectorAll('.forge-import-preview li')].map(li => li.querySelector('.forge-import-path').textContent);
    if (preview.join('|') !== 'Identité › cheveux|Narratif › liens') throw Error("Aperçu priorité à l'existant : " + preview.join('|'));
    click('Importer', dialog);
    await until(() => identity('Cheveux').value === 'Noirs', 'champ vide complété');
    if (name() !== 'Aldra Venn' || identity('Race').value !== 'Demi-Elfe') throw Error("Priorité à l'existant : une valeur existante a été remplacée");
    await undo();
    dialog = await importAs('imported');
    click('Importer', dialog);
    await until(() => name() === 'Aldra Importée', 'priorité au JSON');
    if (identity('Race').value !== 'Demi-Elfe') throw Error('Priorité au JSON : une valeur vide du JSON a effacé la fiche');
    if (document.querySelector('.forge-stat[data-stat="social"] input').value !== '12') throw Error('Priorité au JSON : stats non importées');
    await undo();
    dialog = await importAs('replace');
    const replaceButton = [...dialog.querySelectorAll('button')].find(b => b.textContent.trim() === 'Remplacer la fiche');
    if (!replaceButton) throw Error('Bouton de remplacement absent');
    replaceButton.click();
    await until(() => name() === 'Aldra Importée' && identity('Race').value === '' && !document.querySelectorAll('.forge-capacity').length, 'remplacement complet');
    await undo();
    if (document.querySelectorAll('.forge-capacity').length !== 9) throw Error("L'annulation doit restaurer les capacités");
    await until(() => document.querySelector('.forge-save')?.textContent === 'Enregistré', 'sauvegarde');
  })()`);
  await evaluate(`(async () => {
    const input = document.querySelector('.forge-band-actions input[type=file]');
    const transfer = new DataTransfer();
    transfer.items.add(new File([${JSON.stringify(partial)}], 'partiel.json', { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 50 && !document.querySelector('dialog.forge-import[open]'); i++) await new Promise(r => setTimeout(r, 50));
  })()`);
  await screenshot('forge-import.png', 1440, 1000);
  await evaluate(`(async () => { document.querySelector('dialog.forge-import').close(); })()`);

  // L'export de la fiche construite doit rester chargeable par le core (vérifié côté Python).
  const built = await evaluate(`(async () => {
    const captured = [];
    const original = URL.createObjectURL;
    URL.createObjectURL = blob => { captured.push(blob); return 'blob:forge-test'; };
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (!this.download) nativeClick.call(this); };
    [...document.querySelectorAll('.forge-band-actions button')].find(b => b.textContent === 'Exporter').click();
    for (let i = 0; i < 50 && !captured.length; i++) await new Promise(r => setTimeout(r, 50));
    URL.createObjectURL = original; HTMLAnchorElement.prototype.click = nativeClick;
    return captured[0].text();
  })()`);
  mkdirSync(shots, { recursive: true });
  writeFileSync(path.join(shots, 'forge-built.rpsheet.json'), built);

  // 2. Persistance après rechargement.
  await send('Page.reload');
  await delay(500);
  await evaluate(`(async () => { ${helpers}
    await until(() => document.querySelector('.forge-band-name')?.textContent === 'Aldra Venn', 'nom conservé après rechargement');
    if (document.querySelector('.forge-band-facts').textContent !== 'Demi-Elfe · Niveau 2') throw Error('Résumé du bandeau : ' + document.querySelector('.forge-band-facts').textContent);
    document.querySelector('.forge-back').click();
    await until(() => rows('draft').length === 1, 'liste');
  })()`);

  // 3. Import puis export sans perte.
  const exported = await evaluate(`(async () => { ${helpers}
    const captured = [];
    URL.createObjectURL = blob => { captured.push(blob); return 'blob:forge-test'; };
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (!this.download) nativeClick.call(this); };
    const input = document.querySelector('.forge-list-head input[type=file]');
    const transfer = new DataTransfer();
    transfer.items.add(new File([${JSON.stringify(demo)}], 'demo-complet.rpsheet.json', { type: 'application/json' }));
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await until(() => rows('draft').length === 2, 'import');
    const demoRow = rows('draft').find(r => r.textContent.includes('Démonstration'));
    click('Exporter', demoRow);
    await until(() => captured.length, 'export');
    return captured[0].text();
  })()`);
  if (JSON.stringify(JSON.parse(exported)) !== JSON.stringify(JSON.parse(demo))) throw Error('Export différent de la fiche importée');

  // 4. Validation, lecture seule, duplication, retour en brouillon, suppression.
  await evaluate(`(async () => { ${helpers}
    const aldra = () => [...document.querySelectorAll('.forge-row')].find(r => r.querySelector('.forge-row-name')?.textContent.trim() === 'Aldra Venn');
    click('Valider', aldra());
    await confirm('Valider');
    await until(() => rows('validated').length === 1, 'validé');
    click('Consulter', aldra());
    await until(() => document.querySelector('.forge-banner'), 'bannière lecture seule');
    if (!document.querySelector('.forge-field input').readOnly) throw Error('Un personnage validé doit être en lecture seule');
    document.querySelector('.forge-back').click();
    await until(() => rows('validated').length === 1, 'retour liste');
    click('Dupliquer', aldra());
    await until(() => rows('draft').some(r => r.textContent.includes('Aldra Venn (copie)')), 'copie en brouillon');
    click('Repasser en brouillon', aldra());
    await confirm('Repasser en brouillon');
    await until(() => rows('validated').length === 0 && rows('draft').length === 3, 'retour en brouillon');
    const copy = rows('draft').find(r => r.textContent.includes('(copie)'));
    click('Supprimer', copy);
    await confirm('Supprimer');
    await until(() => rows('draft').length === 2, 'suppression');
    click('Valider', rows('draft').find(r => r.textContent.includes('Démonstration')));
    await confirm('Valider');
    await until(() => rows('validated').length === 1, 'second validé');
  })()`);
  await screenshot('forge-list.png', 1440, 800);
  await screenshot('forge-list-mobile.png', 390, 844);
  await evaluate(`(async () => { ${helpers} rows('draft')[0].querySelector('.forge-row-name').click(); await until(() => document.querySelector('.forge-editor'), 'éditeur mobile'); })()`);
  await screenshot('forge-editor-mobile.png', 390, 844);
  await evaluate(`(async () => { document.getElementById('section-competences').scrollIntoView(); await new Promise(r => setTimeout(r, 200)); })()`);
  await screenshot('forge-skills-mobile.png', 390, 844);

  // 5. Créatures : onglet, création, tier, synchronisation, armes, défenses, modèles, export.
  await evaluate(`(async () => { ${helpers}
    document.querySelector('.forge-back')?.click();
    await until(() => document.querySelector('.forge-kinds'), 'liste');
    document.querySelector('.forge-kinds a[href="#/creatures"]').click();
    await until(() => document.getElementById('forge-title')?.textContent === 'Mes créatures' && document.querySelector('.forge-empty'), 'onglet créatures vide');
    click('Nouvelle créature', document.querySelector('.forge-list-head'));
    await until(() => document.querySelector('.forge-creature'), 'éditeur de créature');
    if (document.querySelectorAll('.forge-section').length !== 10) throw Error('10 sections attendues');
    type('Nom', 'Gargouille de test');
    fill(field(section('identite'), 'Tier'), '3');
    fill(field(section('identite'), 'Type'), 'Construct');
    const stat = id => document.querySelector('.forge-stat[data-stat="' + id + '"] input');
    fill(stat('force'), 18); fill(stat('agilite'), 12); fill(stat('esprit'), 8); fill(stat('social'), 8);
    await until(() => document.querySelector('.forge-sync')?.textContent.startsWith('Synchroniser ('), 'suggestions en attente');
    document.querySelector('.forge-sync').click();
    const profileField = label => [...section('profil').querySelectorAll('.forge-derived-row')].find(r => r.querySelector('.forge-derived-label').textContent === label)?.querySelector('input');
    await until(() => profileField('PV max')?.value === '160' && profileField('Initiative')?.value === '2' && profileField('Actions')?.value === '1', 'profil synchronisé');
    if (profileField('Mouvement (m)').value !== '10') throw Error('Mouvement : ' + profileField('Mouvement (m)').value);   // référence du guide de conversion

    // Armes : catalogue puis arme naturelle.
    fill(section('armes').querySelector('.forge-mini-select'), 'Épée longue');
    await until(() => section('armes').querySelectorAll('.forge-weapon').length === 1, 'arme du catalogue');
    const weapon = section('armes').querySelector('.forge-weapon');
    if (field(weapon, 'Dé').value !== '8' || !weapon.textContent.includes('tranchant')) throw Error('Arme préremplie : ' + weapon.innerText.slice(0, 120));
    click('+ Arme naturelle', section('armes'));
    await until(() => section('armes').querySelectorAll('.forge-weapon').length === 2, 'arme naturelle');
    fill(field(section('armes').querySelectorAll('.forge-weapon')[1], 'Nom'), 'Griffes');
    fill(field(section('armes').querySelectorAll('.forge-weapon')[1], 'Dé'), '6');

    // Défenses : une résistance par saisie, une compétence.
    const resist = [...section('defenses').querySelectorAll('.forge-taglist')].find(t => t.querySelector('.forge-field-label').textContent === 'Résistances majeures').querySelector('input');
    fill(resist, 'feu'); resist.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await until(() => section('defenses').textContent.includes('feu'), 'résistance ajoutée');
    [...section('defenses').querySelectorAll('.forge-skill')].find(b => b.querySelector('.forge-skill-name').textContent === 'Perception').click();
    await pause(100);

    // Capacités : modèles générés avec pictogrammes et codes.
    click('Générer des modèles', section('capacites'));
    const generator = await until(() => section('capacites').querySelector('.forge-generator'), 'générateur');
    if (field(generator, 'Profil').value !== 'force') throw Error('Profil détecté : ' + field(generator, 'Profil').value);
    click('Générer', generator);
    await until(() => section('capacites').querySelectorAll('.forge-capacity').length === 7, '7 modèles');
    const badges = [...section('capacites').querySelectorAll('.forge-capacity-summary .code-badge')].map(b => b.textContent.trim());
    if (badges.join(' ') !== 'AT AT R1 N1 R2 N2 N1') throw Error('Codes : ' + badges.join(' '));
    if (section('capacites').querySelectorAll('.forge-capacity-icon img').length !== 7) throw Error('Pictogrammes des modèles');
    section('capacites').querySelectorAll('.forge-capacity-summary')[4].click();
    const body = await until(() => section('capacites').querySelector('.forge-capacity-body'), 'capacité ouverte');
    if (body.querySelector('input[aria-label="DC"]')?.value !== '18') throw Error('Sauvegarde absente sur la frappe de zone : ' + body.querySelector('input[aria-label="DC"]')?.value);
    // Profil abstrait et équilibrage des capacités.
    // Répartition automatique : totaux par joueur, jauge, valeur fixée puis rendue au calcul.
    const abstractField = label => field(section('abstrait'), label);
    fill(abstractField('Équivalent joueurs'), '3');
    await until(() => abstractField('Budget de vitalité (PV)').value === '600', '600 PV pour 3 joueurs');
    const read = () => ['Dégâts par round (d6)', 'Actions', 'Bonus Actions', 'Réactions'].map(label => abstractField(label).value).join(' ');
    if (read() !== '60 3 2 2') throw Error('Répartition pour 3 joueurs : ' + read());
    if (!section('abstrait').textContent.includes('égal au budget de 60 d6')) throw Error('Somme des budgets : ' + section('abstrait').innerText);
    const gauge = section('abstrait').querySelector('input[aria-label="Résistance ou dégâts"]');
    fill(gauge, '25');
    await until(() => abstractField('Budget de vitalité (PV)').value === '450' && read() === '75 3 2 2', 'jauge vers les dégâts');
    fill(gauge, '0');
    fill(abstractField('Actions'), '4');
    await until(() => section('abstrait').querySelector('button[aria-label="Actions : revenir au calcul"]'), 'valeur fixée');
    fill(abstractField('Équivalent joueurs'), '1');
    await until(() => abstractField('Budget de vitalité (PV)').value === '200', 'recalcul pour 1 joueur');
    if (read() !== '20 4 1 1') throw Error('Valeur fixée perdue : ' + read());
    section('abstrait').querySelector('button[aria-label="Actions : revenir au calcul"]').click();
    await until(() => read() === '20 1 1 1', 'retour au calcul');
    if (!document.querySelector('#section-site .forge-prep-step')) throw Error('Préparation pour le site absente');
    fill(field(section('abstrait'), 'Budget de vitalité (PV)'), '200');
    fill(field(section('abstrait'), 'Régénération / round'), '10');
    fill(field(section('abstrait'), 'Par Action (× 1)'), '13');
    fill(field(section('abstrait'), 'Par Bonus Action (× 1)'), '8');
    fill(field(section('abstrait'), 'Par Réaction (× 1 × ½)'), '12');
    await until(() => section('abstrait').textContent.includes('Budget global 27 d6'), 'budget global');    // 13 + 8 + 0,5 × 12
    if (!section('abstrait').textContent.includes('PV finaux 185')) throw Error('PV finaux : ' + section('abstrait').querySelector('.forge-abstract-result')?.textContent);   // 200 − ½ × 30
    const balanceButton = await until(() => [...section('capacites').querySelectorAll('button')].find(b => b.textContent.startsWith('Équilibrer (')), 'bouton équilibrer');
    balanceButton.click();
    await until(() => [...section('capacites').querySelectorAll('button')].some(b => b.textContent === '✓ Équilibré'), 'capacités équilibrées');
    const zoneRow = section('capacites').querySelectorAll('.forge-capacity-summary')[4];
    if (!zoneRow.textContent.includes('17 VB')) throw Error('Frappe de zone : ' + zoneRow.textContent);   // 13 × 1,3 = 16,9 → 17
    if (!zoneRow.textContent.includes('DC 18')) throw Error('DC attendu = Force 18 : ' + zoneRow.textContent);
    fill(field(section('traits'), 'Comportement'), 'Charge la cible la plus proche.');
    await until(() => section('synthese').querySelectorAll('.forge-checklist li[data-done="true"]').length === 8, 'liste de contrôle complète');
    if (section('synthese').querySelector('.forge-diagnostics li[data-severity="warning"]')) throw Error('Avertissements inattendus : ' + section('synthese').querySelector('.forge-diagnostics').textContent);
    if (!section('synthese').textContent.includes('budget de 52')) throw Error('Le budget de caractéristiques (45 + niveau) doit être signalé');
    await until(() => document.querySelector('.forge-save')?.textContent === 'Enregistré', 'sauvegarde');
    section('capacites').scrollIntoView();
  })()`);
  await screenshot('forge-creature-capacities.png', 1440, 1100);
  await evaluate(`(async () => { document.getElementById('section-identite').scrollIntoView(); })()`);
  await screenshot('forge-creature.png', 1440, 1100);
  await evaluate(`(async () => { document.getElementById('section-armes').scrollIntoView(); })()`);
  await screenshot('forge-creature-weapons.png', 1440, 1100);
  await evaluate(`document.querySelector('#section-abstrait').scrollIntoView({ block: 'start' });`);
  await screenshot('forge-creature-abstract.png', 1440, 1100);
  await screenshot('forge-creature-abstract-mobile.png', 390, 1400);
  await evaluate(`document.querySelector('#section-site').scrollIntoView({ block: 'start' });`);
  await screenshot('forge-creature-site.png', 1440, 1100);
  const creature = await evaluate(`(async () => {
    const captured = [];
    const original = URL.createObjectURL;
    URL.createObjectURL = blob => { captured.push(blob); return 'blob:forge-test'; };
    const nativeClick = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { if (!this.download) nativeClick.call(this); };
    [...document.querySelectorAll('.forge-band-actions button')].find(b => b.textContent === 'Exporter').click();
    for (let i = 0; i < 50 && !captured.length; i++) await new Promise(r => setTimeout(r, 50));
    URL.createObjectURL = original; HTMLAnchorElement.prototype.click = nativeClick;
    return captured[0].text();
  })()`);
  writeFileSync(path.join(shots, 'forge-creature.npc.json'), creature);
  await evaluate(`(async () => { ${helpers}
    document.querySelector('.forge-back').click();
    await until(() => document.getElementById('forge-title')?.textContent === 'Mes créatures' && rows('draft').length === 1, 'liste des créatures');
    if (!rows('draft')[0].textContent.includes('T3 Standard')) throw Error('Résumé de la créature : ' + rows('draft')[0].textContent);
    document.querySelector('.forge-kinds a[href="#/"]').click();
    await until(() => document.getElementById('forge-title')?.textContent === 'Mes personnages', 'retour personnages');
  })()`);
  await screenshot('forge-creature-list.png', 1440, 800);

  if (errors.length) throw Error('Erreurs dans la console :\n' + errors.join('\n'));
  console.log('Forge : parcours navigateur réussi.');
} finally {
  ws?.close();
  child.kill();
  server.close();
}
