import express from "express";
import fsPromises from "node:fs/promises";
import path from "node:path";
import mongoose from "mongoose";
import { Track } from "../models/Track.js";
import { User } from "../models/User.js";
import { Friendship } from "../models/Friendship.js";
import { Activity } from "../models/Activity.js";

/** Échappe les caractères spéciaux regex pour une recherche sûre. */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Normalise la pagination (page >= 1, 1 <= limit <= 20). */
export function parsePagination(query) {
  const page = Math.max(1, Number(query?.page) || 1);
  const limit = Math.min(20, Math.max(1, Number(query?.limit) || 5));
  return { page, limit };
}

/** Peuple `sharedWith` uniquement si MongoDB est connecté (sans gêner les tests mockés). */
async function populateShared(track) {
  if (track && mongoose.connection.readyState === 1 && typeof track.populate === "function") {
    await track.populate("sharedWith", "name email");
  }
  return track;
}

/** Convertit un document lean Track en objet JSON public. */
function toPublicLean(track) {
  return {
    id: String(track._id),
    ownerId: String(track.ownerId),
    title: track.title,
    originalName: track.originalName,
    mimeType: track.mimeType,
    size: track.size,
    visibility: track.visibility || "private",
    sharedWith: Array.isArray(track.sharedWith)
      ? track.sharedWith.map((u) => String(u?._id || u))
      : [],
    sharedUsers: Array.isArray(track.sharedWith)
      ? track.sharedWith
          .filter((u) => u && typeof u === "object" && u.email)
          .map((u) => ({
            id: String(u._id || u.id),
            name: u.name,
            email: u.email,
          }))
      : [],
    createdAt: track.createdAt,
  };
}

/** Enregistre une activité sans bloquer le flux principal en cas d'erreur. */
export async function recordActivity(payload) {
  try {
    await Activity.create(payload);
  } catch (error) {
    console.warn("[tp4-activity] Impossible d'enregistrer l'activité", error);
  }
}

/**
 * Construit le routeur TP4 (visibilité publique, recherche, partage privé et révocation).
 * Monté avant les routes paramétrées `/api/tracks/:id` pour éviter toute collision.
 */
export function createTp4Router(auth) {
  const router = express.Router();

  /** Liste paginée des fichiers publics récemment ajoutés. */
  router.get("/tracks/public", auth, async (req, res, next) => {
    try {
      const { page, limit } = parsePagination(req.query);
      const filter = { visibility: "public" };

      const [items, total] = await Promise.all([
        Track.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .select("-storedName")
          .lean(),
        Track.countDocuments(filter),
      ]);

      res.json({
        items: items.map(toPublicLean),
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      next(error);
    }
  });

  /** Liste paginée des fichiers privés partagés avec l'utilisateur connecté. */
  router.get("/tracks/shared", auth, async (req, res, next) => {
    try {
      const { page, limit } = parsePagination(req.query);
      const filter = {
        visibility: "private",
        sharedWith: req.auth.sub,
      };

      const [items, total] = await Promise.all([
        Track.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .select("-storedName")
          .lean(),
        Track.countDocuments(filter),
      ]);

      res.json({
        items: items.map(toPublicLean),
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      next(error);
    }
  });

  /**
   * Barre de recherche ("search files") sur les fichiers accessibles :
   * propres pistes, pistes publiques et pistes privées partagées avec l'utilisateur.
   */
  router.get("/tracks/search", auth, async (req, res, next) => {
    try {
      const q = String(req.query.q || "").trim();
      const { page, limit } = parsePagination(req.query);
      const accessFilter = {
        $or: [
          { ownerId: req.auth.sub },
          { visibility: "public" },
          { sharedWith: req.auth.sub },
        ],
      };

      const filter = q
        ? {
            $and: [
              accessFilter,
              {
                $or: [
                  { title: { $regex: escapeRegex(q), $options: "i" } },
                  { originalName: { $regex: escapeRegex(q), $options: "i" } },
                ],
              },
            ],
          }
        : accessFilter;

      const [items, total] = await Promise.all([
        Track.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .select("-storedName")
          .lean(),
        Track.countDocuments(filter),
      ]);

      res.json({
        items: items.map(toPublicLean),
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      next(error);
    }
  });

  /** Change la visibilité d'une piste appartenant à l'utilisateur connecté. */
  router.patch("/tracks/:id/visibility", auth, async (req, res, next) => {
    try {
      const visibility = req.body?.visibility;
      if (visibility !== "public" && visibility !== "private") {
        return res
          .status(400)
          .json({ message: "Visibilité invalide (public ou private requis)" });
      }

      const track = await Track.findOneAndUpdate(
        { _id: req.params.id, ownerId: req.auth.sub },
        { $set: { visibility } },
        { new: true, runValidators: true },
      );

      if (!track) {
        return res.status(404).json({ message: "Piste inconnue" });
      }

      if (visibility === "public") {
        await recordActivity({
          actorId: req.auth.sub,
          type: "upload_public",
          trackId: track._id,
          summary: `A rendu public "${track.title}"`,
        });
      }

      res.json(track.toPublic());
    } catch (error) {
      next(error);
    }
  });

  /** Renomme le titre d'une piste appartenant à l'utilisateur connecté. */
  router.patch("/tracks/:id/title", auth, async (req, res, next) => {
    try {
      const title = String(req.body?.title || "").trim();
      if (!title) {
        return res.status(400).json({ message: "Titre requis" });
      }

      const track = await Track.findOneAndUpdate(
        { _id: req.params.id, ownerId: req.auth.sub },
        { $set: { title } },
        { new: true, runValidators: true },
      );

      if (!track) {
        return res.status(404).json({ message: "Piste inconnue" });
      }

      await populateShared(track);
      res.json(track.toPublic());
    } catch (error) {
      next(error);
    }
  });

  /** Partage une piste appartenant au propriétaire avec un utilisateur (userId ou email). */
  router.post("/tracks/:id/share", auth, async (req, res, next) => {
    try {
      const { userId, email } = req.body || {};
      if (!userId && !email) {
        return res
          .status(400)
          .json({ message: "Identifiant ou email du destinataire requis" });
      }

      const targetUser = userId
        ? await User.findById(userId)
        : await User.findOne({ email: String(email).toLowerCase().trim() });

      if (!targetUser) {
        return res.status(404).json({ message: "Destinataire introuvable" });
      }

      if (String(targetUser._id) === String(req.auth.sub)) {
        return res
          .status(400)
          .json({ message: "Impossible de partager une piste avec soi-même" });
      }

      const track = await Track.findOneAndUpdate(
        { _id: req.params.id, ownerId: req.auth.sub },
        { $addToSet: { sharedWith: targetUser._id } },
        { new: true },
      );

      if (!track) {
        return res.status(404).json({ message: "Piste inconnue" });
      }

      await populateShared(track);
      await recordActivity({
        actorId: req.auth.sub,
        type: "share_track",
        trackId: track._id,
        targetUserId: targetUser._id,
        summary: `A partagé "${track.title}" avec ${targetUser.name}`,
      });

      res.json(track.toPublic());
    } catch (error) {
      next(error);
    }
  });

  /** Révoque/stoppe le partage d'une piste pour un utilisateur donné. */
  router.delete("/tracks/:id/share/:userId", auth, async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.userId)) {
        return res.status(400).json({ message: "Identifiant utilisateur invalide" });
      }

      const track = await Track.findOneAndUpdate(
        { _id: req.params.id, ownerId: req.auth.sub },
        { $pull: { sharedWith: req.params.userId } },
        { new: true },
      );

      if (!track) {
        return res.status(404).json({ message: "Piste inconnue" });
      }

      await populateShared(track);
      res.json(track.toPublic());
    } catch (error) {
      next(error);
    }
  });

  // --- Étape 2 : Gestion des amis & activité récente ---

  /** Normalise un utilisateur peuplé ou un ObjectId brut pour les réponses amis. */
  function toFriendUser(userOrId) {
    if (userOrId && typeof userOrId === "object" && userOrId.email) {
      return {
        id: String(userOrId._id || userOrId.id),
        name: userOrId.name,
        email: userOrId.email,
        avatarUrl: userOrId.avatarUrl || "",
      };
    }
    return { id: String(userOrId) };
  }

  /** Récupère la liste des identifiants d'amis acceptés de l'utilisateur. */
  async function getAcceptedFriendIds(userId) {
    const friendships = await Friendship.find({
      status: "accepted",
      $or: [{ requester: userId }, { recipient: userId }],
    }).lean();

    const me = String(userId);
    return friendships.map((f) =>
      String(f.requester) === me ? String(f.recipient) : String(f.requester),
    );
  }

  /** Liste les amis acceptés ainsi que les invitations reçues et envoyées. */
  router.get("/friends", auth, async (req, res, next) => {
    try {
      const me = String(req.auth.sub);
      const rows = await Friendship.find({
        $or: [{ requester: me }, { recipient: me }],
      })
        .sort({ updatedAt: -1 })
        .populate("requester", "name email avatarUrl")
        .populate("recipient", "name email avatarUrl")
        .lean();

      const friends = [];
      const incoming = [];
      const outgoing = [];

      for (const row of rows) {
        const reqUser = toFriendUser(row.requester);
        const recUser = toFriendUser(row.recipient);
        const isRequester = reqUser.id === me;

        if (row.status === "accepted") {
          friends.push({
            friendshipId: String(row._id),
            user: isRequester ? recUser : reqUser,
            since: row.updatedAt || row.createdAt,
          });
        } else if (isRequester) {
          outgoing.push({
            friendshipId: String(row._id),
            to: recUser,
            createdAt: row.createdAt,
          });
        } else {
          incoming.push({
            friendshipId: String(row._id),
            from: reqUser,
            createdAt: row.createdAt,
          });
        }
      }

      res.json({ friends, incoming, outgoing });
    } catch (error) {
      next(error);
    }
  });

  /** Envoie une invitation d'ami par email ou userId. */
  router.post("/friends/request", auth, async (req, res, next) => {
    try {
      const { email, userId } = req.body || {};
      if (!email && !userId) {
        return res
          .status(400)
          .json({ message: "Email ou identifiant du destinataire requis" });
      }

      const target = userId
        ? await User.findById(userId)
        : await User.findOne({ email: String(email).toLowerCase().trim() });

      if (!target) {
        return res.status(404).json({ message: "Utilisateur introuvable" });
      }

      if (String(target._id) === String(req.auth.sub)) {
        return res
          .status(400)
          .json({ message: "Impossible de vous inviter vous-même" });
      }

      const existing = await Friendship.findOne({
        $or: [
          { requester: req.auth.sub, recipient: target._id },
          { requester: target._id, recipient: req.auth.sub },
        ],
      });

      if (existing) {
        if (existing.status === "accepted") {
          return res.status(409).json({ message: "Vous êtes déjà amis" });
        }
        if (String(existing.requester) === String(req.auth.sub)) {
          return res.status(409).json({ message: "Invitation déjà envoyée" });
        }

        // L'autre utilisateur avait déjà envoyé une invitation : on accepte directement.
        existing.status = "accepted";
        await existing.save();
        await recordActivity({
          actorId: req.auth.sub,
          type: "friend_added",
          targetUserId: target._id,
          summary: `Est désormais ami avec ${target.name}`,
        });
        return res.json({ ...existing.toPublic(), autoAccepted: true });
      }

      const friendship = await Friendship.create({
        requester: req.auth.sub,
        recipient: target._id,
        status: "pending",
      });

      res.status(201).json(friendship.toPublic());
    } catch (error) {
      next(error);
    }
  });

  /** Accepte une invitation d'ami reçue. */
  router.post("/friends/:id/accept", auth, async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Identifiant d'invitation invalide" });
      }

      const friendship = await Friendship.findOneAndUpdate(
        {
          _id: req.params.id,
          recipient: req.auth.sub,
          status: "pending",
        },
        { $set: { status: "accepted" } },
        { new: true },
      );

      if (!friendship) {
        return res.status(404).json({ message: "Invitation introuvable" });
      }

      await recordActivity({
        actorId: req.auth.sub,
        type: "friend_added",
        targetUserId: friendship.requester,
        summary: "A accepté une demande d'ami",
      });

      res.json(friendship.toPublic());
    } catch (error) {
      next(error);
    }
  });

  /** Supprime un ami ou annule/refuse une invitation en attente. */
  router.delete("/friends/:id", auth, async (req, res, next) => {
    try {
      if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
        return res.status(400).json({ message: "Identifiant d'amitié invalide" });
      }

      const deleted = await Friendship.findOneAndDelete({
        _id: req.params.id,
        $or: [{ requester: req.auth.sub }, { recipient: req.auth.sub }],
      });

      if (!deleted) {
        return res.status(404).json({ message: "Relation introuvable" });
      }

      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  /** Retourne l'activité récente des amis acceptés de l'utilisateur connecté. */
  router.get("/friends/activity", auth, async (req, res, next) => {
    try {
      const { page, limit } = parsePagination(req.query);
      const friendIds = await getAcceptedFriendIds(req.auth.sub);

      if (friendIds.length === 0) {
        return res.json({ items: [], page, limit, total: 0, pages: 1 });
      }

      const filter = { actorId: { $in: friendIds } };
      const [items, total] = await Promise.all([
        Activity.find(filter)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .populate("actorId", "name email")
          .lean(),
        Activity.countDocuments(filter),
      ]);

      const formatted = items.map((act) => {
        const actor = toFriendUser(act.actorId);
        return {
          id: String(act._id),
          actorId: actor.id,
          actorName: actor.name,
          type: act.type,
          trackId: act.trackId ? String(act.trackId) : undefined,
          targetUserId: act.targetUserId ? String(act.targetUserId) : undefined,
          summary: act.summary,
          createdAt: act.createdAt,
        };
      });

      res.json({
        items: formatted,
        page,
        limit,
        total,
        pages: Math.max(1, Math.ceil(total / limit)),
      });
    } catch (error) {
      next(error);
    }
  });

  /** Supprime le compte de l'utilisateur connecté et nettoie ses pistes, partages, amis et fichiers. */
  router.delete("/users/me", auth, async (req, res, next) => {
    try {
      const userId = req.auth.sub;
      const user = await User.findById(userId).select("+avatarStoredName");
      if (!user) {
        return res.status(404).json({ message: "Utilisateur inconnu" });
      }

      const ownedTracks = await Track.find({ ownerId: userId }).select("+storedName");
      const uploadsDir = path.resolve("data/uploads");
      const avatarsDir = path.resolve("data/avatars");

      await Promise.all([
        ...ownedTracks.map((t) =>
          t.storedName
            ? fsPromises.unlink(path.join(uploadsDir, t.storedName)).catch(() => {})
            : Promise.resolve(),
        ),
        user.avatarStoredName
          ? fsPromises.unlink(path.join(avatarsDir, user.avatarStoredName)).catch(() => {})
          : Promise.resolve(),
      ]);

      await Promise.all([
        Track.deleteMany({ ownerId: userId }),
        Track.updateMany({ sharedWith: userId }, { $pull: { sharedWith: userId } }),
        Friendship.deleteMany({ $or: [{ requester: userId }, { recipient: userId }] }),
        Activity.deleteMany({ $or: [{ actorId: userId }, { targetUserId: userId }] }),
        User.findByIdAndDelete(userId),
      ]);

      res.status(204).end();
    } catch (error) {
      next(error);
    }
  });

  return router;
}
