export type TrackVisibility = 'private' | 'public';

export interface SharedUser {
  id: string;
  name?: string;
  email?: string;
}

/** Audio track metadata returned by the API. */
export interface Track {
  id: string;
  ownerId?: string;
  title: string;
  originalName: string;
  mimeType: string;
  size: number;
  visibility?: TrackVisibility;
  sharedWith?: string[];
  sharedUsers?: SharedUser[];
  createdAt: string;
}
