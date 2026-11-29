import { Component, computed, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { HttpEventType } from '@angular/common/http';
import { Track, TrackVisibility } from '../../shared/models/track.model';
import { FriendEntry } from '../../shared/models/friend.model';
import { TrackService } from '../../shared/services/track.service';
import { FriendsService } from '../../shared/services/friends.service';
import { AudioPlayerService } from '../../shared/services/audio-player.service';

export type TrackFilter = 'all' | 'private' | 'public' | 'favorites';

/**
 * Ma Bibliothèque PRO Beat, Tempo & Practice :
 * - Upload Drag & Drop avec barre de progression et choix Privé/Public
 * - Filtres rapides (Tous, Privés, Publics, Favoris)
 * - Partage privé 1-clic avec ses amis + révocation
 * - Lecture via le dock audio persistant global
 */
@Component({
  imports: [ReactiveFormsModule],
  templateUrl: './tracks-page.html',
  styleUrl: './tracks-page.css',
})
export class TracksPageComponent {
  private readonly service = inject(TrackService);
  private readonly friendsService = inject(FriendsService);
  readonly player = inject(AudioPlayerService);

  // Liste paginée & filtres
  readonly tracks = signal<Track[]>([]);
  readonly friends = signal<FriendEntry[]>([]);
  readonly activeFilter = signal<TrackFilter>('all');
  readonly page = signal(1);
  readonly pages = signal(1);
  readonly total = signal(0);
  readonly loading = signal(false);
  readonly listError = signal('');

  readonly filteredTracks = computed(() => {
    const items = this.tracks();
    switch (this.activeFilter()) {
      case 'private':
        return items.filter((t) => (t.visibility || 'private') === 'private');
      case 'public':
        return items.filter((t) => t.visibility === 'public');
      case 'favorites':
        return items.filter((t) => this.player.isFavorite(t.id));
      default:
        return items;
    }
  });

  // Upload & Drag-and-drop
  readonly showUpload = signal(false);
  readonly dragOver = signal(false);
  readonly title = new FormControl('', { nonNullable: true });
  readonly visibility = new FormControl<TrackVisibility>('private', { nonNullable: true });
  readonly uploadStatus = signal<'idle' | 'uploading' | 'success' | 'error'>('idle');
  readonly uploadProgress = signal(0);
  readonly uploadError = signal('');
  readonly uploadSuccess = signal('');
  selectedFile?: File;

  // Partage, renommage & suppression
  readonly shareEmail = signal<Record<string, string>>({});
  readonly sharingTrackId = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);
  readonly editingTrackId = signal<string | null>(null);
  readonly editingTitle = new FormControl('', { nonNullable: true });
  readonly renaming = signal(false);

  // Notifications
  readonly toastMessage = signal('');
  readonly toastType = signal<'success' | 'error'>('success');

  private readonly MAX_FILE_SIZE = 25 * 1024 * 1024;
  private readonly ALLOWED_TYPES = new Set([
    'audio/mpeg',
    'audio/mp3',
    'audio/wav',
    'audio/x-wav',
    'audio/ogg',
    'audio/mp4',
    'audio/x-m4a',
    'audio/aac',
    'audio/flac',
  ]);

  constructor() {
    this.load();
    this.loadFriends();
  }

  loadFriends(): void {
    this.friendsService.list().subscribe({
      next: (res) => this.friends.set(res.friends),
      error: () => {},
    });
  }

  friendLabel(userId: string, track?: Track): string {
    const fromTrack = track?.sharedUsers?.find((u) => u.id === userId);
    if (fromTrack?.email) {
      return fromTrack.name ? `${fromTrack.name} (${fromTrack.email})` : fromTrack.email;
    }
    const found = this.friends().find((f) => f.user.id === userId);
    return found?.user.email || found?.user.name || `#${userId.slice(-6)}`;
  }

  coverGradient(title: string): string {
    const palettes = [
      'linear-gradient(135deg, #7c3aed, #06b6d4)',
      'linear-gradient(135deg, #ec4899, #8b5cf6)',
      'linear-gradient(135deg, #0ea5e9, #10b981)',
      'linear-gradient(135deg, #f59e0b, #ef4444)',
      'linear-gradient(135deg, #6366f1, #a855f7)',
    ];
    let hash = 0;
    for (let i = 0; i < title.length; i++) {
      hash = (hash * 31 + title.charCodeAt(i)) | 0;
    }
    return palettes[Math.abs(hash) % palettes.length];
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  onDragLeave(): void {
    this.dragOver.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.selectFile(file);
    }
  }

  choose(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) {
      this.selectedFile = undefined;
      return;
    }
    if (!this.selectFile(file)) {
      input.value = '';
    }
  }

  private selectFile(file: File): boolean {
    this.uploadError.set('');
    this.uploadSuccess.set('');
    this.uploadStatus.set('idle');
    this.uploadProgress.set(0);

    if (file.size > this.MAX_FILE_SIZE) {
      this.uploadError.set(
        `Fichier trop lourd (${(file.size / (1024 * 1024)).toFixed(1)} Mo). Limite : 25 Mo.`,
      );
      this.selectedFile = undefined;
      return false;
    }

    const isAudioType = file.type.startsWith('audio/') || this.ALLOWED_TYPES.has(file.type);
    if (!isAudioType) {
      this.uploadError.set('Format audio non accepté (MP3, WAV, OGG, M4A...).');
      this.selectedFile = undefined;
      return false;
    }

    this.selectedFile = file;
    this.showUpload.set(true);
    if (!this.title.value) {
      this.title.setValue(file.name.replace(/\.[^/.]+$/, ''));
    }
    return true;
  }

  load(): void {
    this.loading.set(true);
    this.listError.set('');

    this.service.list(this.page(), 6).subscribe({
      next: (response) => {
        this.tracks.set(response.items);
        this.pages.set(response.pages);
        this.total.set(response.total);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.listError.set('Impossible de charger les pistes depuis le serveur.');
      },
    });
  }

  go(targetPage: number): void {
    if (targetPage < 1 || targetPage > this.pages()) return;
    this.page.set(targetPage);
    this.load();
  }

  upload(): void {
    if (!this.selectedFile || this.uploadStatus() === 'uploading') return;

    this.uploadStatus.set('uploading');
    this.uploadProgress.set(0);
    this.uploadError.set('');
    this.uploadSuccess.set('');

    const titleToSend = this.title.value.trim() || this.selectedFile.name;

    this.service
      .uploadWithProgress(this.selectedFile, titleToSend, this.visibility.value)
      .subscribe({
        next: (event) => {
          if (event.type === HttpEventType.UploadProgress && event.total) {
            this.uploadProgress.set(Math.round((100 * event.loaded) / event.total));
          } else if (event.type === HttpEventType.Response) {
            this.uploadProgress.set(100);
            this.uploadStatus.set('success');
            this.uploadSuccess.set(`Morceau "${event.body?.title}" ajouté au studio !`);
            this.title.setValue('');
            this.selectedFile = undefined;
            const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement | null;
            if (fileInput) fileInput.value = '';
            this.page.set(1);
            this.load();
          }
        },
        error: (error: { error?: { message?: string } }) => {
          this.uploadStatus.set('error');
          this.uploadProgress.set(0);
          this.uploadError.set(error.error?.message ?? 'Échec du téléversement.');
        },
      });
  }

  deleteTrack(track: Track): void {
    if (!window.confirm(`Supprimer définitivement "${track.title}" ?`)) return;

    this.deletingId.set(track.id);
    if (this.player.currentTrack()?.id === track.id) {
      this.player.stop();
    }

    this.service.delete(track.id).subscribe({
      next: () => {
        this.deletingId.set(null);
        this.showToast(`"${track.title}" supprimé.`, 'success');
        if (this.tracks().length === 1 && this.page() > 1) {
          this.page.set(this.page() - 1);
        }
        this.load();
      },
      error: () => {
        this.deletingId.set(null);
        this.showToast(`Impossible de supprimer "${track.title}".`, 'error');
      },
    });
  }

  toggleVisibility(track: Track): void {
    const nextVisibility: TrackVisibility =
      track.visibility === 'public' ? 'private' : 'public';
    this.service.setVisibility(track.id, nextVisibility).subscribe({
      next: (updated) => {
        this.tracks.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.showToast(
          `Visibilité : ${updated.visibility === 'public' ? 'Public' : 'Privé'}`,
          'success',
        );
      },
      error: () => this.showToast('Impossible de modifier la visibilité.', 'error'),
    });
  }

  setShareEmail(trackId: string, email: string): void {
    this.shareEmail.update((map) => ({ ...map, [trackId]: email }));
  }

  shareWithFriend(track: Track, friendUserId: string): void {
    if (!friendUserId) return;
    this.sharingTrackId.set(track.id);
    this.service.share(track.id, { userId: friendUserId }).subscribe({
      next: (updated) => {
        this.sharingTrackId.set(null);
        this.tracks.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.showToast(`"${track.title}" partagé avec ${this.friendLabel(friendUserId)}.`, 'success');
      },
      error: (err: { error?: { message?: string } }) => {
        this.sharingTrackId.set(null);
        this.showToast(err.error?.message ?? 'Partage impossible.', 'error');
      },
    });
  }

  shareTrack(track: Track): void {
    const email = (this.shareEmail()[track.id] || '').trim();
    if (!email) return;

    this.sharingTrackId.set(track.id);
    this.service.share(track.id, { email }).subscribe({
      next: (updated) => {
        this.sharingTrackId.set(null);
        this.setShareEmail(track.id, '');
        this.tracks.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.showToast(`"${track.title}" partagé avec ${email}.`, 'success');
      },
      error: (err: { error?: { message?: string } }) => {
        this.sharingTrackId.set(null);
        this.showToast(err.error?.message ?? 'Partage impossible.', 'error');
      },
    });
  }

  revokeShare(track: Track, userId: string): void {
    this.service.revokeShare(track.id, userId).subscribe({
      next: (updated) => {
        this.tracks.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.showToast('Partage révoqué.', 'success');
      },
      error: () => this.showToast('Impossible de révoquer le partage.', 'error'),
    });
  }

  startRename(track: Track): void {
    this.editingTrackId.set(track.id);
    this.editingTitle.setValue(track.title);
  }

  cancelRename(): void {
    this.editingTrackId.set(null);
    this.editingTitle.setValue('');
  }

  saveRename(track: Track): void {
    const title = this.editingTitle.value.trim();
    if (!title || this.renaming()) return;

    this.renaming.set(true);
    this.service.rename(track.id, title).subscribe({
      next: (updated) => {
        this.renaming.set(false);
        this.editingTrackId.set(null);
        this.tracks.update((items) =>
          items.map((item) => (item.id === updated.id ? updated : item)),
        );
        if (this.player.currentTrack()?.id === updated.id) {
          this.player.currentTrack.set(updated);
        }
        this.showToast(`Morceau renommé en "${updated.title}".`, 'success');
      },
      error: (err: { error?: { message?: string } }) => {
        this.renaming.set(false);
        this.showToast(err.error?.message ?? 'Impossible de renommer le morceau.', 'error');
      },
    });
  }

  showToast(message: string, type: 'success' | 'error'): void {
    this.toastMessage.set(message);
    this.toastType.set(type);
    setTimeout(() => {
      if (this.toastMessage() === message) {
        this.toastMessage.set('');
      }
    }, 3500);
  }

  formatSize(bytes: number): string {
    if (!bytes) return '0 Ko';
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(2)} Mo` : `${Math.round(bytes / 1024)} Ko`;
  }

  formatDate(dateStr: string): string {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleDateString('fr-FR', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });
    } catch {
      return dateStr.slice(0, 10);
    }
  }
}
