import mongoose from "mongoose";

/*
 * Ce schéma conserve les métadonnées d'une piste. Le fichier audio lui-même
 * reste sur le disque ; storedName contient le nom technique utilisé côté
 * serveur et n'est jamais exposé par toPublic().
 */
const schema = new mongoose.Schema(
  {
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: { type: String, required: true, trim: true },
    originalName: { type: String, required: true },
    storedName: { type: String, required: true, select: false },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true, min: 0 },
    // Champs TP4 rétro-compatibles : toute piste existante reste privée par défaut.
    visibility: {
      type: String,
      enum: ["private", "public"],
      default: "private",
      index: true,
    },
    sharedWith: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  { timestamps: true },
);

// Cet index accélère la liste des pistes d'un utilisateur triées par date.
schema.index({ ownerId: 1, createdAt: -1 });
schema.index({ visibility: 1, createdAt: -1 });
schema.index({ sharedWith: 1, createdAt: -1 });

/**
 * Convertit un document Mongoose en objet sûr pour le frontend.
 * L'identifiant MongoDB devient la propriété simple `id` attendue par Angular.
 */
schema.methods.toPublic = function () {
  console.debug(`[track-model] Préparation de la piste publique ${this.id}`);
  return {
    id: this.id,
    ownerId: String(this.ownerId),
    title: this.title,
    originalName: this.originalName,
    mimeType: this.mimeType,
    size: this.size,
    visibility: this.visibility || "private",
    sharedWith: Array.isArray(this.sharedWith)
      ? this.sharedWith.map((u) => String(u?._id || u))
      : [],
    sharedUsers: Array.isArray(this.sharedWith)
      ? this.sharedWith
          .filter((u) => u && typeof u === "object" && u.email)
          .map((u) => ({
            id: String(u._id || u.id),
            name: u.name,
            email: u.email,
          }))
      : [],
    createdAt: this.createdAt,
  };
};

export const Track = mongoose.model("Track", schema);
