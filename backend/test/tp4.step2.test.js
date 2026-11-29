import test, { mock } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { createApp } from "../src/app.js";
import { User } from "../src/models/User.js";
import { Track } from "../src/models/Track.js";
import { Friendship } from "../src/models/Friendship.js";
import { Activity } from "../src/models/Activity.js";

const SECRET = process.env.JWT_SECRET || "tp1-development-secret";

function makeToken(userId, email = "user@example.com") {
  return jwt.sign({ sub: String(userId), email }, SECRET, { expiresIn: "1h" });
}

function mockPopulateChain(items) {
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
    populate() {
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

test("GET /api/friends exige une authentification et classe amis/invitations", async () => {
  const unauth = await fetch(`${base}/api/friends`);
  assert.equal(unauth.status, 401);

  const meId = new mongoose.Types.ObjectId();
  const aliceId = new mongoose.Types.ObjectId();
  const bobId = new mongoose.Types.ObjectId();
  const carolId = new mongoose.Types.ObjectId();

  const rows = [
    {
      _id: new mongoose.Types.ObjectId(),
      requester: { _id: meId, name: "Moi", email: "me@example.com" },
      recipient: { _id: aliceId, name: "Alice", email: "alice@example.com" },
      status: "accepted",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    {
      _id: new mongoose.Types.ObjectId(),
      requester: { _id: bobId, name: "Bob", email: "bob@example.com" },
      recipient: { _id: meId, name: "Moi", email: "me@example.com" },
      status: "pending",
      createdAt: new Date().toISOString(),
    },
    {
      _id: new mongoose.Types.ObjectId(),
      requester: { _id: meId, name: "Moi", email: "me@example.com" },
      recipient: { _id: carolId, name: "Carol", email: "carol@example.com" },
      status: "pending",
      createdAt: new Date().toISOString(),
    },
  ];

  mock.method(Friendship, "find", () => mockPopulateChain(rows));

  const res = await fetch(`${base}/api/friends`, {
    headers: { Authorization: `Bearer ${makeToken(meId)}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.friends.length, 1);
  assert.equal(body.friends[0].user.name, "Alice");
  assert.equal(body.incoming.length, 1);
  assert.equal(body.incoming[0].from.name, "Bob");
  assert.equal(body.outgoing.length, 1);
  assert.equal(body.outgoing[0].to.name, "Carol");
});

test("POST /api/friends/request valide, bloque les doublons et crée l'invitation", async () => {
  const meId = new mongoose.Types.ObjectId();
  const targetId = new mongoose.Types.ObjectId();
  const token = makeToken(meId);

  const missingRes = await fetch(`${base}/api/friends/request`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({}),
  });
  assert.equal(missingRes.status, 400);

  // Auto-invitation refusée
  mock.method(User, "findOne", async () => ({ _id: meId, name: "Moi" }));
  const selfRes = await fetch(`${base}/api/friends/request`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: "me@example.com" }),
  });
  assert.equal(selfRes.status, 400);

  // Déjà amis -> 409
  mock.restoreAll();
  mock.method(User, "findOne", async () => ({ _id: targetId, name: "Alice" }));
  mock.method(Friendship, "findOne", async () => ({ status: "accepted" }));
  const dupRes = await fetch(`${base}/api/friends/request`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: "alice@example.com" }),
  });
  assert.equal(dupRes.status, 409);

  // Création valide -> 201
  mock.restoreAll();
  mock.method(User, "findOne", async () => ({ _id: targetId, name: "Alice" }));
  mock.method(Friendship, "findOne", async () => null);
  mock.method(Friendship, "create", async () =>
    new Friendship({
      requester: meId,
      recipient: targetId,
      status: "pending",
    }),
  );

  const okRes = await fetch(`${base}/api/friends/request`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: "alice@example.com" }),
  });
  assert.equal(okRes.status, 201);
  const okBody = await okRes.json();
  assert.equal(okBody.status, "pending");
  assert.equal(okBody.recipient, String(targetId));
});

test("POST /api/friends/:id/accept et DELETE /api/friends/:id", async () => {
  const meId = new mongoose.Types.ObjectId();
  const otherId = new mongoose.Types.ObjectId();
  const friendshipId = new mongoose.Types.ObjectId();
  const token = makeToken(meId);

  const badAccept = await fetch(`${base}/api/friends/bad-id/accept`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(badAccept.status, 400);

  mock.method(Friendship, "findOneAndUpdate", async () =>
    new Friendship({
      _id: friendshipId,
      requester: otherId,
      recipient: meId,
      status: "accepted",
    }),
  );
  mock.method(Activity, "create", async () => ({}));

  const okAccept = await fetch(`${base}/api/friends/${friendshipId}/accept`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(okAccept.status, 200);
  assert.equal((await okAccept.json()).status, "accepted");

  mock.restoreAll();
  const badDelete = await fetch(`${base}/api/friends/bad-id`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(badDelete.status, 400);

  mock.method(Friendship, "findOneAndDelete", async () => ({ _id: friendshipId }));
  const okDelete = await fetch(`${base}/api/friends/${friendshipId}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(okDelete.status, 204);
});

test("GET /api/friends/activity retourne le fil d'activité des amis", async () => {
  const meId = new mongoose.Types.ObjectId();
  const friendId = new mongoose.Types.ObjectId();
  const token = makeToken(meId);

  // Aucun ami
  mock.method(Friendship, "find", () => ({
    async lean() {
      return [];
    },
  }));
  const emptyRes = await fetch(`${base}/api/friends/activity`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(emptyRes.status, 200);
  const emptyBody = await emptyRes.json();
  assert.equal(emptyBody.total, 0);
  assert.deepEqual(emptyBody.items, []);

  // Avec un ami et une activité
  mock.restoreAll();
  mock.method(Friendship, "find", () => ({
    async lean() {
      return [{ requester: meId, recipient: friendId, status: "accepted" }];
    },
  }));
  mock.method(Activity, "find", () =>
    mockPopulateChain([
      {
        _id: new mongoose.Types.ObjectId(),
        actorId: { _id: friendId, name: "Alice", email: "alice@example.com" },
        type: "upload_public",
        summary: 'A publié "Funk Groove"',
        createdAt: new Date().toISOString(),
      },
    ]),
  );
  mock.method(Activity, "countDocuments", async () => 1);

  const res = await fetch(`${base}/api/friends/activity`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.total, 1);
  assert.equal(body.items[0].actorName, "Alice");
  assert.equal(body.items[0].summary, 'A publié "Funk Groove"');
});

test("DELETE /api/users/me supprime le compte et nettoie les ressources", async () => {
  const unauth = await fetch(`${base}/api/users/me`, { method: "DELETE" });
  assert.equal(unauth.status, 401);

  const meId = new mongoose.Types.ObjectId();
  mock.method(User, "findById", () => ({
    select: async () => ({ _id: meId, avatarStoredName: "" }),
  }));
  mock.method(Track, "find", () => ({
    select: async () => [],
  }));
  mock.method(Track, "deleteMany", async () => ({ deletedCount: 0 }));
  mock.method(Track, "updateMany", async () => ({ modifiedCount: 0 }));
  mock.method(Friendship, "deleteMany", async () => ({ deletedCount: 0 }));
  mock.method(Activity, "deleteMany", async () => ({ deletedCount: 0 }));
  mock.method(User, "findByIdAndDelete", async () => ({ _id: meId }));

  const res = await fetch(`${base}/api/users/me`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${makeToken(meId)}` },
  });
  assert.equal(res.status, 204);
});
