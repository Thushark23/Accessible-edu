// Match punctuation and spacing variants while keeping names like C++ and C#.
const normalize = (text) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}+#]+/gu, " ")
    .trim();

const filler =
  /^(?:a|an|and|are|as|at|be|but|by|each|for|from|how|if|in|is|it|its|of|on|or|our|that|the|their|these|this|those|to|we|what|when|where|which|who|why|with|you|your|abstract|acknowledgements?|chapter|conclusions?|contents|examples?|figure|fig|introduction|module|overview|page|references|section|slide|summary|table|unit)(?: \d+)?$/i;

function singular(key, keys) {
  // Only fold an English plural if the singular also occurs in this glossary.
  if (/[a-z]{3,}s$/.test(key) && !key.endsWith("ss")) {
    for (const base of [
      key.replace(/ies$/, "y"),
      key.replace(/(?:ches|shes|sses|xes)$/, (s) => s.slice(0, -2)),
      key.slice(0, -1),
    ]) {
      if (base !== key && keys.has(base)) return base;
    }
  }
  return key;
}

export function glossaryIndex({ terms, pages, concepts, vocabulary }) {
  const vocab = new Map(vocabulary.map((v) => [v.term, v.info]));
  const keys = new Set(terms.map((term) => normalize(term.word)));
  const groups = new Map();
  for (const term of terms) {
    const alias = normalize(term.word);
    if (!alias) continue;
    const key = singular(alias, keys);
    const info = vocab.get(term.id) || {};
    const group = groups.get(key) || { key, aliases: new Set(), priority: -1 };
    group.aliases.add(alias);
    // Retain the student's existing flashcard when a term occurs on many pages.
    const priority =
      4 * Number(!!info.Saved) +
      4 * Number(!!info.Mastered) +
      Number(!!info.views) +
      Number(alias === key);
    if (priority > group.priority) {
      Object.assign(group, {
        ...term,
        word: term.word.trim().replace(/\s+/g, " "),
        info,
        priority,
      });
    }
    groups.set(key, group);
  }

  // Count document-wide usage once, independent of what the student types.
  const counts = new Map();
  for (const page of pages) {
    for (const token of normalize(page.body).split(" ")) {
      counts.set(token, (counts.get(token) || 0) + 1);
    }
  }
  const titles = concepts.map((t) => " " + normalize(t.title) + " ").join("\n");
  const all = [...groups.values()];
  for (const entry of all) {
    const words = entry.key.split(" ");
    const hits = Math.min(...words.map((word) => counts.get(word) || 0));
    entry.score =
      Math.log2(1 + hits) +
      (titles.includes(" " + entry.key + " ") ? 4 : 0) +
      (/^[A-Z][A-Z0-9]{1,8}$/.test(entry.word) ? 3 : 0) +
      (words.length > 1 && words.length <= 5 ? 2 : 0);
  }
  const important = all
    .filter((entry) => !filler.test(entry.key) && /\p{L}/u.test(entry.key))
    .sort((a, b) => b.score - a.score || a.word.localeCompare(b.word))
    .slice(0, 8);
  return { all, important };
}

export function findTerms(index, query, filter) {
  const q = normalize(query);
  if (!q && filter === "All") return index.important;
  return index.all
    .filter(
      ({ aliases, info }) =>
        (!q || [...aliases].some((word) => word.includes(q))) &&
        (filter === "All" ||
          (filter === "Weak"
            ? info.views >= 2 && !info.Mastered
            : info[filter])),
    )
    .sort(
      (a, b) =>
        Number(b.aliases.has(q)) - Number(a.aliases.has(q)) ||
        Number(b.key.startsWith(q)) - Number(a.key.startsWith(q)) ||
        a.word.localeCompare(b.word),
    );
}
