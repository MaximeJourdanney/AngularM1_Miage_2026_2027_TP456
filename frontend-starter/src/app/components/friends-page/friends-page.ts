import { Component, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import {
  FriendActivityItem,
  FriendEntry,
  IncomingFriendRequest,
  OutgoingFriendRequest,
} from '../../shared/models/friend.model';
import { FriendsService } from '../../shared/services/friends.service';

/**
 * Page de gestion des amis et de l'activité récente (TP4).
 */
@Component({
  imports: [ReactiveFormsModule],
  templateUrl: './friends-page.html',
  styleUrl: './friends-page.css',
})
export class FriendsPageComponent {
  private readonly service = inject(FriendsService);

  readonly inviteEmail = new FormControl('', { nonNullable: true });
  readonly friends = signal<FriendEntry[]>([]);
  readonly incoming = signal<IncomingFriendRequest[]>([]);
  readonly outgoing = signal<OutgoingFriendRequest[]>([]);
  readonly activities = signal<FriendActivityItem[]>([]);

  readonly loading = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  constructor() {
    this.refresh();
  }

  refresh(): void {
    this.loading.set(true);
    this.error.set('');

    this.service.list().subscribe({
      next: (data) => {
        this.friends.set(data.friends);
        this.incoming.set(data.incoming);
        this.outgoing.set(data.outgoing);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Impossible de charger la liste des amis.');
      },
    });

    this.service.activity(1, 10).subscribe({
      next: (page) => this.activities.set(page.items),
      error: () => {},
    });
  }

  sendInvite(): void {
    const email = this.inviteEmail.value.trim();
    if (!email) return;

    this.message.set('');
    this.error.set('');
    this.service.request(email).subscribe({
      next: (res) => {
        this.inviteEmail.setValue('');
        this.message.set(
          res.autoAccepted
            ? 'Invitation mutuelle acceptée automatiquement !'
            : `Invitation envoyée à ${email}.`,
        );
        this.refresh();
      },
      error: (err: { error?: { message?: string } }) => {
        this.error.set(err.error?.message ?? "Impossible d'envoyer l'invitation.");
      },
    });
  }

  accept(friendshipId: string): void {
    this.service.accept(friendshipId).subscribe({
      next: () => {
        this.message.set("Demande d'ami acceptée !");
        this.refresh();
      },
      error: () => {
        this.error.set("Impossible d'accepter l'invitation.");
      },
    });
  }

  remove(friendshipId: string): void {
    this.service.remove(friendshipId).subscribe({
      next: () => {
        this.message.set('Relation supprimée.');
        this.refresh();
      },
      error: () => {
        this.error.set('Suppression impossible.');
      },
    });
  }
}
