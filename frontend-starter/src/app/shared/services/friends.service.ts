import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Page } from '../models/page.model';
import { FriendActivityItem, FriendsOverview } from '../models/friend.model';

/**
 * Service Angular gérant les amis, invitations et le fil d'activité récente.
 */
@Injectable({ providedIn: 'root' })
export class FriendsService {
  private readonly http = inject(HttpClient);

  /** Liste les amis acceptés ainsi que les invitations reçues/envoyées. */
  list(): Observable<FriendsOverview> {
    return this.http.get<FriendsOverview>('/api/friends');
  }

  /** Envoie une invitation d'ami par email. */
  request(email: string): Observable<{ id: string; status: string; autoAccepted?: boolean }> {
    return this.http.post<{ id: string; status: string; autoAccepted?: boolean }>(
      '/api/friends/request',
      { email },
    );
  }

  /** Accepte une invitation d'ami reçue. */
  accept(friendshipId: string): Observable<{ id: string; status: string }> {
    return this.http.post<{ id: string; status: string }>(
      `/api/friends/${friendshipId}/accept`,
      {},
    );
  }

  /** Supprime un ami ou annule/refuse une invitation en attente. */
  remove(friendshipId: string): Observable<void> {
    return this.http.delete<void>(`/api/friends/${friendshipId}`);
  }

  /** Récupère l'activité récente des amis acceptés. */
  activity(page = 1, limit = 10): Observable<Page<FriendActivityItem>> {
    return this.http.get<Page<FriendActivityItem>>('/api/friends/activity', {
      params: { page, limit },
    });
  }
}
