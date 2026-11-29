import mongoose from "mongoose";

/**
 * Journal d'activité simple des amis, isolé dans `tp4_activities`.
 */
const schema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["upload_public", "share_track", "friend_added"],
      required: true,
    },
    trackId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Track",
    },
    targetUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    summary: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    timestamps: true,
    collection: "tp4_activities",
  },
);

schema.index({ actorId: 1, createdAt: -1 });

schema.methods.toPublic = function () {
  return {
    id: this.id,
    actorId: String(this.actorId),
    type: this.type,
    trackId: this.trackId ? String(this.trackId) : undefined,
    targetUserId: this.targetUserId ? String(this.targetUserId) : undefined,
    summary: this.summary,
    createdAt: this.createdAt,
  };
};

export const Activity = mongoose.model("Activity", schema);
