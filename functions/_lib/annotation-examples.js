// Recherche des capacités déjà annotées les plus proches (BM25 sur racines de mots), pour les montrer en exemple
// à Gemini. Aucun modèle, aucun appel réseau : l'index est construit une fois, au chargement du module.
const STOP = new Set(('les des une aux dans par pour sur avec sans vous votre vos est sont que qui son ses leur leurs elle elles '
  + 'ils cette ces peut pouvez etre plus chaque lors the and').split(' '));

/** Racines des mots : sans accents, six premières lettres (« enflammée » et « enflammer » se rejoignent). */
export function wordStems(value) {
  const plain = String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/œ/gi, 'oe').toLowerCase();
  return (plain.match(/[a-z]{3,}/g) ?? []).filter(word => !STOP.has(word)).map(word => word.slice(0, 6));
}

// Le nom compte double : il dit souvent à lui seul ce qu'on verrait.
const document = item => [...wordStems(item.name), ...wordStems(item.name), ...wordStems(item.description)];

export function createExampleIndex(examples) {
  const postings = new Map(), lengths = [];
  examples.forEach((example, index) => {
    const words = document(example), counts = new Map();
    for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
    lengths.push(words.length);
    for (const [word, count] of counts) {
      if (!postings.has(word)) postings.set(word, []);
      postings.get(word).push([index, count]);
    }
  });
  return { examples, postings, lengths, average: lengths.reduce((sum, value) => sum + value, 0) / (lengths.length || 1) };
}

/** Les `count` exemples les plus proches d'une capacité ; `keep` écarte des exemples (évaluation). */
export function similarExamples(index, item, count, keep = () => true) {
  const { examples, postings, lengths, average } = index, scores = new Map();
  for (const word of new Set(document(item))) {
    const list = postings.get(word);
    if (!list) continue;
    const weight = Math.log(1 + (examples.length - list.length + 0.5) / (list.length + 0.5));
    for (const [position, frequency] of list) {
      const gain = weight * frequency * 2.2 / (frequency + 1.2 * (0.25 + 0.75 * lengths[position] / average));
      scores.set(position, (scores.get(position) ?? 0) + gain);
    }
  }
  const seen = new Set();
  return [...scores].filter(([position]) => keep(examples[position]))
    .sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([position]) => examples[position])
    // Une même capacité existe parfois chez deux personnages : un seul exemplaire.
    .filter(({ name, description }) => !seen.has(name + description) && seen.add(name + description)).slice(0, count);
}

/** Exemples pour toute une fiche, sans doublon, les plus proches de chaque capacité. */
export function examplesFor(index, items, perItem, keep) {
  return [...new Set(items.flatMap(item => similarExamples(index, item, perItem, keep)))];
}
