// Explicit, reviewable scenario rulings. See docs/combat/decisions.md.
export const MAP = Object.freeze({pixelWidth:4620,pixelHeight:6440,width:48,height:48*6440/4620});
export const CONFIG = Object.freeze({version:1, metersPerCell:1.5, pixelsPerMeter:32,
  bounds:{left:-MAP.width/2,right:MAP.width/2,top:-MAP.height/2,bottom:MAP.height/2}, analysisThresholds:[9,14,19],
  monsterControl:3, monsterSave:22, roarSave:18, potionHealing:30, maxDecisions:16});
export const SUITS={diamond:'♦',heart:'♥',club:'♣',spade:'♠'};
export const WEAPONS = [
  {id:'sword',name:'Épée courte',sides:6,stat:'agilite',agile:true,range:1.5,type:'tranchant',parry:7},
  {id:'dagger',name:'Dague',sides:4,stat:'agilite',agile:true,range:1.5,type:'perçant',parry:6},
  {id:'focus',name:'Focus de corbeaux',sides:4,stat:'esprit',brute:true,range:20,type:'arcanique',parry:4,catalyst:true}
];
export const CAMILLE_ABILITIES=[
  {id:'passage',name:"Raven’s Passage",action:'action',cost:10,color:'diamond',range:10,shape:'line',target:'point',base:2.5,save:'acrobaties',stat:'agilite'},
  {id:'waltz',name:'Murderous Waltz',action:'bonus',cost:12,color:'diamond',range:1.5,base:1,stat:'agilite'},
  {id:'talons',name:'Crimson Talons',action:'bonus',cost:10,color:'heart',target:'self',stat:'esprit'},
  {id:'fate',name:'Twisted Fate',action:'reaction',cost:11,color:'heart',range:1.5,stat:'agilite'},
  {id:'blackout',name:'Blackout',action:'bonus',cost:12,color:'club',target:'self',stat:'esprit'},
  {id:'grasp',name:'Raven’s Grasp',action:'action',cost:11,color:'club',range:20,save:'athletisme',stat:'esprit'},
  {id:'omen',name:'Death Omen',action:'bonus',cost:6,color:'spade',range:20,stat:'agilite'},
  {id:'echoes',name:'Shadow Echoes',action:'bonus',cost:10,color:'spade',target:'point',range:0,stat:'esprit'},
  {id:'feather',name:'Featherstep',action:'bonus',cost:9,color:'spade',range:18,target:'point',stat:'esprit'}
];
export const UNIVERSAL=[
  {id:'attack',name:'Attaque principale',action:'action',range:1.5,base:1},
  {id:'secondary',name:'Attaque secondaire',action:'bonus',range:1.5,base:1},
  {id:'dodge',name:'Esquiver',action:'action',target:'self',description:'Désavantage aux attaques reçues, avantage aux sauvegardes et protection contre les opportunités jusqu’au prochain round.'},
  {id:'dash',name:'Ruée',action:'bonus',target:'self',description:'Ajoute la moitié du mouvement maximal et autorise un troisième segment.'},
  {id:'push',name:'Poussée',action:'bonus',range:1.5,description:'Athlétisme opposé, repousse de 5 m.'},
  {id:'grapple',name:'Saisie',action:'action',range:1.5,description:'Athlétisme opposé ; la cible est agrippée. Une action bonus permet de tenter de se libérer.'},
  {id:'escape',name:'Se libérer',action:'bonus',target:'self'},
  {id:'stand',name:'Se relever',action:'bonus',target:'self',description:'Consomme la moitié du mouvement maximal et une action bonus.'},
  {id:'analysis',name:'Analyse',action:'bonus',range:20,description:'Investigation contre 10 + Mod. Agilité adverse. Révèle progressivement les informations.'},
  {id:'taunt',name:'Provocation',action:'bonus',range:20},
  {id:'hide',name:'Planque',action:'bonus',target:'self'},
  {id:'channel',name:'Canalisation',action:'bonus',target:'self'},
  {id:'swap',name:'Échange d’équipement',action:'bonus',target:'self'},
  {id:'potion',name:'Consommable : potion',action:'bonus',target:'self'},
  {id:'disengage',name:'Désengagement : Esquiver',action:'action',target:'self',description:'La protection contre les opportunités est fournie par l’action Esquiver dans les règles publiées.'},
  ...['stabilize','support','bastion','flattery','coordination','social','imbue','alter','harmonize'].map((id,i)=>({id,name:['Stabilisation','Soutien','Bastion','Flatterie','Coordination','Attaque alliée','Imprégnation','Altération','Harmonisation'][i],action:['support','bastion','coordination','social','alter','harmonize'].includes(id)?'reaction':'bonus',unavailable:['Aucun allié dans ce duel.','Aucun allié dans ce duel.','Aucun allié ou objet à protéger.','Aucun allié dans ce duel.','Mod. Persuasion négatif et aucun allié.','Aucun allié dans ce duel.','Aucune source élémentaire ni consommable compatible.','Aucune variante de capacité définie pour cette scène.','Aucune capacité adverse utilisant l’Esprit.'][i]}))
];
export const MONSTER_ABILITIES=[
  {id:'smash',name:'Attaque de base',action:'action',dice:16,range:3,tier:0},
  {id:'throw',name:'T1 : Projection',action:'action',dice:16,range:3,tier:1,force:15,save:'athletisme'},
  {id:'crush',name:'T1 : Écrasement',action:'action',dice:16,range:3,tier:1,shape:'circle',save:'acrobaties'},
  {id:'rubble',name:'T2 : Lancer de gravats',action:'action',dice:16,range:15,tier:2,shape:'line',save:'acrobaties',ranged:true},
  {id:'tackle',name:'T2 : Plaquage',action:'action',dice:16,range:3,tier:2,condition:'prone',save:'athletisme'},
  {id:'shatter',name:'T3 : Fracassement',action:'action',dice:16,range:5,tier:3,shape:'circle',save:'acrobaties'},
  {id:'jab',name:'Attaque secondaire',action:'bonus',dice:6,range:3,tier:0},
  {id:'roar',name:'T1 : Rugissement',action:'bonus',dice:2,range:5,tier:1,shape:'cone',save:'perspicacite',condition:'fear',type:'psychique'},
  {id:'shoulder',name:'T2 : Coup d’épaule',action:'bonus',dice:6,range:3,tier:2,force:5,save:'athletisme'},
  {id:'sweep',name:'T3 : Balayage',action:'bonus',dice:6,range:5,tier:3,shape:'cone',save:'acrobaties'},
  {id:'parry',name:'Parade 8',action:'reaction',parry:8},
  {id:'colossal',name:'Bras colossal',action:'reaction',dice:6,range:3},
  {id:'break',name:'Rupture légendaire',action:'reaction'}
];
export const CONDITIONS={prone:'À terre',blind:'Aveuglé',fear:'Apeuré',levitate:'Lévitation',grapple:'Agrippé',exposed:'Exposé',dodge:'Esquive',marked:'Marqué',targeted:'Ciblé',hidden:'Caché',taunted:'Provoqué'};
export const SENTINEL_ABILITIES=[
 {id:'sentinelStrike',name:'Frappe de sentinelle',action:'action',dice:4,range:1.5,tier:0,type:'tranchant'},
 {id:'sentinelShot',name:'Carreau de garde',action:'bonus',dice:3,range:12,tier:0,ranged:true,type:'perçant'}
];
export const BASIC_REACTIONS=[
 ['parry','Parade','Une attaque est annoncée contre vous.'],
 ['dissuade','Dissuasion','Une attaque est annoncée dans votre zone de contrôle.'],
 ['target','Ciblage','Une menace adverse permet de préparer votre prochain tir.'],
 ['opportunity','Attaque d’opportunité','Un ennemi quitte votre contrôle ou attaque à distance.'],
 ['intervene','Intervention','Jet d’initiative avant la menace. Aucune carte pour le jet.'],
 ['precipitate','Précipitation','Réaction et initiative pour agir pendant la menace.'],
 ['crowDodge','Esquive du totem','Forme corbeaux ; carte libre et prochaine Action engagée.'],
 ['feather','Featherstep réactif','Forme corbeaux, Réaction et paiement de Featherstep.']
].map(([reactionId,name,description])=>({id:`react-${reactionId}`,reactionId,name,description,action:'reaction'}));
export const ability=id=>[...CAMILLE_ABILITIES,...UNIVERSAL,...MONSTER_ABILITIES,...SENTINEL_ABILITIES,...BASIC_REACTIONS].find(a=>a.id===id);
