export interface FriendUser {
  id: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
}

export interface FriendEntry {
  friendshipId: string;
  user: FriendUser;
  since: string;
}

export interface IncomingFriendRequest {
  friendshipId: string;
  from: FriendUser;
  createdAt: string;
}

export interface OutgoingFriendRequest {
  friendshipId: string;
  to: FriendUser;
  createdAt: string;
}

export interface FriendsOverview {
  friends: FriendEntry[];
  incoming: IncomingFriendRequest[];
  outgoing: OutgoingFriendRequest[];
}

export interface FriendActivityItem {
  id: string;
  actorId: string;
  actorName?: string;
  type: 'upload_public' | 'share_track' | 'friend_added';
  trackId?: string;
  targetUserId?: string;
  summary: string;
  createdAt: string;
}
