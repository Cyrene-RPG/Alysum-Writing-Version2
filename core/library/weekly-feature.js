// Deterministic weekly selection among eligible published catalog entries.
export function weeklyFeatureKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
function hash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function selectWeeklyFeature(books, date = new Date()) {
  const eligible = (books || []).filter(b => b?.id && b?.chapters > 0).slice().sort((a,b) => String(a.id).localeCompare(String(b.id)));
  if (!eligible.length) return null;
  const week = weeklyFeatureKey(date);
  return eligible.reduce((best, book) => {
    const score = hash(week + ':' + book.id);
    return !best || score > best.score ? {book, score} : best;
  }, null).book;
}

const pacificClock = new Intl.DateTimeFormat('en-US', {timeZone:'America/Los_Angeles',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',hourCycle:'h23'});
export function spotlightDay(date = new Date()) {
  const p = Object.fromEntries(pacificClock.formatToParts(date).map(({type,value})=>[type,Number(value)]));
  return Math.floor(Date.UTC(p.year,p.month-1,p.day)/86400000) - (p.hour < 2 ? 1 : 0);
}

export function dailyGenreSpotlights(books, date = new Date()) {
  const groups = new Map();
  for (const book of books) {
    if (!book.id || !(book.chapters > 0)) continue;
    for (const genre of new Set(book.genres || [])) {
      if (!groups.has(genre)) groups.set(genre, []);
      groups.get(genre).push(book);
    }
  }
  const genres = [...groups.keys()].sort();
  const day = spotlightDay(date);
  return genres.map(genre => {
    const pool = groups.get(genre);
    pool.sort((a,b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
    const index = (day + hash(genre)) % pool.length;
    return {genre, book: pool[index]};
  });
}
