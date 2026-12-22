import test from "node:test";
import assert from "node:assert/strict";
import { buildRadioQueue } from "./radio.js";

const tracks = [
  { id: "seed", title: "A Seed", artist: "Mira", genre: "indie, folk" },
  { id: "artist", title: "Same Artist", artist: "Mira", genre: "pop" },
  { id: "genre", title: "Same Genre", artist: "Other", genre: "folk, acoustic" },
  { id: "unrelated", title: "Unrelated", artist: "Elsewhere", genre: "metal" },
  { id: "disliked", title: "Disliked", artist: "Mira", genre: "folk" }
];

test("radio prioritizes artist and genre matches and excludes disliked tracks", () => {
  const queue = buildRadioQueue("seed", tracks, { disliked: "dislike" });

  assert.deepEqual(queue.map((track) => track.id), ["artist", "genre", "unrelated"]);
});

test("radio penalizes recently played tracks and safely handles a missing seed", () => {
  const queue = buildRadioQueue("seed", tracks, { disliked: "dislike" }, ["artist", "artist", "artist", "genre"]);

  assert.equal(queue[0].id, "genre");
  assert.deepEqual(buildRadioQueue("missing", tracks), []);
});
