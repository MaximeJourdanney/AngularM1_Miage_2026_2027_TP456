import mongoose from "mongoose";

/**
 * Relation d'amitié isolée dans la collection dédiée `tp4_friendships`
 * pour ne pas impacter les collections TP1-TP3.
 */
const schema = new mongoose.Schema(
  {
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "accepted"],
      default: "pending",
      index: true,
    },
  },
  {
    timestamps: true,
    collection: "tp4_friendships",
  },
);

schema.index({ requester: 1, recipient: 1 }, { unique: true });

schema.methods.toPublic = function () {
  return {
    id: this.id,
    requester: String(this.requester),
    recipient: String(this.recipient),
    status: this.status,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

export const Friendship = mongoose.model("Friendship", schema);
