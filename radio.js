const normalize = (value = "") => value.trim().toLocaleLowerCase();

export function buildRadioQueue(seedId, tracks, feedback = {}, recentIds = []) {
  const seed = tracks.find((track) => track.id === seedId);
  if (!seed) return [];

  const seedArtist = normalize(seed.artist);
  const seedGenres = new Set((seed.genre || "").split(",").map(normalize).filter(Boolean));
  const recentCounts = new Map();
  for (const id of recentIds) recentCounts.set(id, (recentCounts.get(id) || 0) + 1);

  return tracks
    .filter((track) => track.id !== seedId && feedback[track.id] !== "dislike")
    .map((track) => {
      const artistMatch = seedArtist && normalize(track.artist) === seedArtist;
      const trackGenres = (track.genre || "").split(",").map(normalize).filter(Boolean);
      const genreMatches = trackGenres.filter((genre) => seedGenres.has(genre)).length;
      const recentPenalty = Math.min(recentCounts.get(track.id) || 0, 3) * 1.5;
      const score = (artistMatch ? 5 : 0) + genreMatches * 3
        + (feedback[track.id] === "like" ? 2 : 0) - recentPenalty;
      return { track, score };
    })
    .sort((left, right) => right.score - left.score
      || left.track.title.localeCompare(right.track.title))
    .map(({ track }) => track);
}
