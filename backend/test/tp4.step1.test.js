import test, { mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { Track } from "../src/models/Track.js";
import { User } from "../src/models/User.js";
import { Friendship } from "../src/models/Friendship.js";
import { Activity } from "../src/models/Activity.js";
import { escapeRegex, parsePagination } from "../src/routes/tp4.js";

const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

function makeToken(userId, email = "user@example.com") {
  return jwt.sign({ sub: String(userId), email }, SECRET, { expiresIn: "1h" });
}

function mockFindChain(items) {
  return {
    sort() {
      return this;
    },
    skip() {
      return this;
    },
    limit() {
      return this;
    },
    select() {
      return this;
    },
    async lean() {
      return items;
    },
  };
}

let server;
let base;

test.before(async () => {
  server = createApp().listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

test.after(() => server.close());
test.afterEach(() => mock.restoreAll());

test("Modèles TP4 : Track rétro-compatible et collections isolées", () => {
  const ownerId = new mongoose.Types.ObjectId();
  const track = new Track({
    ownerId,
    title: "Jazz Loop",
    originalName: "jazz.mp3",
    storedName: "uuid.mp3",
    mimeType: "audio/mpeg",
    size: 1024,
  });

  assert.equal(track.visibility, "private");
  assert.deepEqual(track.toPublic().sharedWith, []);
  assert.equal(track.toPublic().visibility, "private");

  track.visibility = "invalid";
  const err = track.validateSync();
  assert.ok(err?.errors?.visibility);

  assert.equal(Friendship.collection.name, "tp4_friendships");
  assert.equal(Activity.collection.name, "tp4_activities");

  const friendship = new Friendship({
    requester: ownerId,
    recipient: new mongoose.Types.ObjectId(),
  });
  assert.equal(friendship.status, "pending");

  const activity = new Activity({
    actorId: ownerId,
    type: "upload_public",
    summary: "A publié Jazz Loop",
  });
  assert.equal(activity.validateSync(), undefined);
});

test("Helpers TP4 : escapeRegex et parsePagination", () => {
  assert.equal(escapeRegex("rock+(live)?"), "rock\\+\\(live\\)\\?");
  assert.deepEqual(parsePagination({ page: "0", limit: "99" }), {
    page: 1,
    limit: 20,
  });
  assert.deepEqual(parsePagination({}), { page: 1, limit: 5 });
});

test("Routes TP4 : authentification requise sur /api/tracks/public", async () => {
  const res = await fetch(`${base}/api/tracks/public`);
  assert.equal(res.status, 401);
});

test("GET /api/tracks/public retourne les pistes publiques récentes", async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const trackId = new mongoose.Types.ObjectId();
  const fakeTrack = {
    _id: trackId,
    ownerId,
    title: "Public Riff",
    originalName: "riff.mp3",
    mimeType: "audio/mpeg",
    size: 512,
    visibility: "public",
    sharedWith: [],
    createdAt: new Date().toISOString(),
  };

  mock.method(Track, "find", () => mockFindChain([fakeTrack]));
  mock.method(Track, "countDocuments", async () => 1);

  const res = await fetch(`${base}/api/tracks/public?page=1&limit=5`, {
    headers: { Authorization: `Bearer ${makeToken(ownerId)}` },
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.total, 1);
  assert.equal(body.items[0].id, String(trackId));
  assert.equal(body.items[0].visibility, "public");
});

test("GET /api/tracks/search et /api/tracks/shared retournent les résultats filtrés", async () => {
  const userId = new mongoose.Types.ObjectId();
  const trackId = new mongoose.Types.ObjectId();
  const sharedTrack = {
    _id: trackId,
    ownerId: new mongoose.Types.ObjectId(),
    title: "Blues Solo",
    originalName: "blues.wav",
    mimeType: "audio/wav",
    size: 2048,
    visibility: "private",
    sharedWith: [userId],
    createdAt: new Date().toISOString(),
  };

  mock.method(Track, "find", () => mockFindChain([sharedTrack]));
  mock.method(Track, "countDocuments", async () => 1);

  const searchRes = await fetch(`${base}/api/tracks/search?q=blues`, {
    headers: { Authorization: `Bearer ${makeToken(userId)}` },
  });
  assert.equal(searchRes.status, 200);
  const searchBody = await searchRes.json();
  assert.equal(searchBody.items[0].title, "Blues Solo");

  const sharedRes = await fetch(`${base}/api/tracks/shared`, {
    headers: { Authorization: `Bearer ${makeToken(userId)}` },
  });
  assert.equal(sharedRes.status, 200);
  const sharedBody = await sharedRes.json();
  assert.equal(sharedBody.items[0].id, String(trackId));
});

test("PATCH /api/tracks/:id/visibility valide et met à jour la visibilité", async () => {
  const userId = new mongoose.Types.ObjectId();
  const trackId = new mongoose.Types.ObjectId();
  const token = makeToken(userId);

  const badRes = await fetch(`${base}/api/tracks/${trackId}/visibility`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ visibility: "hidden" }),
  });
  assert.equal(badRes.status, 400);

  const updatedDoc = new Track({
    _id: trackId,
    ownerId: userId,
    title: "Riff",
    originalName: "riff.mp3",
    storedName: "s.mp3",
    mimeType: "audio/mpeg",
    size: 100,
    visibility: "public",
  });
  mock.method(Track, "findOneAndUpdate", async () => updatedDoc);
  mock.method(Activity, "create", async () => ({}));

  const okRes = await fetch(`${base}/api/tracks/${trackId}/visibility`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ visibility: "public" }),
  });
  assert.equal(okRes.status, 200);
  const body = await okRes.json();
  assert.equal(body.visibility, "public");
});

test("POST /api/tracks/:id/share et DELETE /api/tracks/:id/share/:userId", async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const friendId = new mongoose.Types.ObjectId();
  const trackId = new mongoose.Types.ObjectId();
  const token = makeToken(ownerId);

  // Partage avec soi-même refusé
  mock.method(User, "findById", async () => ({ _id: ownerId, name: "Moi" }));
  const selfRes = await fetch(`${base}/api/tracks/${trackId}/share`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ userId: String(ownerId) }),
  });
  assert.equal(selfRes.status, 400);

  // Partage valide avec un ami
  mock.restoreAll();
  mock.method(User, "findById", async () => ({ _id: friendId, name: "Alice" }));
  mock.method(Track, "findOneAndUpdate", async () =>
    new Track({
      _id: trackId,
      ownerId,
      title: "Private Jam",
      originalName: "jam.mp3",
      storedName: "j.mp3",
      mimeType: "audio/mpeg",
      size: 300,
      visibility: "private",
      sharedWith: [friendId],
    }),
  );
  mock.method(Activity, "create", async () => ({}));

  const shareRes = await fetch(`${base}/api/tracks/${trackId}/share`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ userId: String(friendId) }),
  });
  assert.equal(shareRes.status, 200);
  const shareBody = await shareRes.json();
  assert.deepEqual(shareBody.sharedWith, [String(friendId)]);

  // Révocation du partage
  mock.restoreAll();
  const badRevoke = await fetch(`${base}/api/tracks/${trackId}/share/not-an-id`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(badRevoke.status, 400);

  mock.method(Track, "findOneAndUpdate", async () =>
    new Track({
      _id: trackId,
      ownerId,
      title: "Private Jam",
      originalName: "jam.mp3",
      storedName: "j.mp3",
      mimeType: "audio/mpeg",
      size: 300,
      visibility: "private",
      sharedWith: [],
    }),
  );

  const revokeRes = await fetch(`${base}/api/tracks/${trackId}/share/${friendId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(revokeRes.status, 200);
  const revokeBody = await revokeRes.json();
  assert.deepEqual(revokeBody.sharedWith, []);
});

test("PATCH /api/tracks/:id/title valide et renomme une piste", async () => {
  const ownerId = new mongoose.Types.ObjectId();
  const trackId = new mongoose.Types.ObjectId();
  const token = makeToken(ownerId);

  const emptyRes = await fetch(`${base}/api/tracks/${trackId}/title`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title: "   " }),
  });
  assert.equal(emptyRes.status, 400);

  mock.method(Track, "findOneAndUpdate", async () =>
    new Track({
      _id: trackId,
      ownerId,
      title: "Nouveau Titre",
      originalName: "jam.mp3",
      storedName: "j.mp3",
      mimeType: "audio/mpeg",
      size: 300,
    }),
  );

  const okRes = await fetch(`${base}/api/tracks/${trackId}/title`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title: "Nouveau Titre" }),
  });
  assert.equal(okRes.status, 200);
  const body = await okRes.json();
  assert.equal(body.title, "Nouveau Titre");
});
