import { effect, inject, Injectable, OnDestroy, signal } from '@angular/core';
import { Track } from '../models/track.model';
import { TrackService } from './track.service';
import { AuthService } from './auth.service';

const FAVORITES_KEY = 'gpc_favorite_tracks';

/**
 * Service global de lecture audio persistante, favoris et téléchargement.
 * Permet de garder le lecteur actif lors de la navigation entre les pages.
 */
@Injectable({ providedIn: 'root' })
export class AudioPlayerService implements OnDestroy {
  private readonly trackService = inject(TrackService);
  private readonly auth = inject(AuthService);

  readonly currentTrack = signal<Track | null>(null);
  readonly audioUrl = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly loop = signal(false);
  readonly playbackRate = signal<number>(1);
  readonly favoriteIds = signal<Set<string>>(new Set());

  constructor() {
    effect(() => {
      // Recharge les favoris propres à l'utilisateur connecté lors d'un changement de compte.
      this.auth.currentUser();
      this.favoriteIds.set(this.loadFavorites());
    });
  }

  ngOnDestroy(): void {
    this.revokeCurrentUrl();
  }

  /** Charge un morceau via son flux binaire sécurisé et le lit dans le dock global. */
  play(track: Track): void {
    this.currentTrack.set(track);
    this.loading.set(true);
    this.error.set('');

    this.trackService.audio(track.id).subscribe({
      next: (blob) => {
        this.loading.set(false);
        this.revokeCurrentUrl();
        this.audioUrl.set(URL.createObjectURL(blob));
      },
      error: () => {
        this.loading.set(false);
        this.error.set(`Impossible de lire "${track.title}".`);
      },
    });
  }

  /** Télécharge le fichier audio via le flux sécurisé. */
  download(track: Track): void {
    this.trackService.audio(track.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = track.originalName || `${track.title}.mp3`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: () => {
        this.error.set(`Impossible de télécharger "${track.title}".`);
      },
    });
  }

  /** Arrête la lecture et ferme le dock audio. */
  stop(): void {
    this.revokeCurrentUrl();
    this.currentTrack.set(null);
    this.loading.set(false);
    this.error.set('');
  }

  /** Active/désactive la lecture en boucle pour travailler un passage. */
  toggleLoop(): void {
    this.loop.update((v) => !v);
  }

  /** Modifie la vitesse de lecture (pratique pour ralentir un solo de guitare). */
  setPlaybackRate(rate: number): void {
    this.playbackRate.set(rate);
  }

  /** Ajoute ou retire un morceau des favoris locaux. */
  toggleFavorite(trackId: string): void {
    this.favoriteIds.update((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) {
        next.delete(trackId);
      } else {
        next.add(trackId);
      }
      this.saveFavorites(next);
      return next;
    });
  }

  isFavorite(trackId: string): boolean {
    return this.favoriteIds().has(trackId);
  }

  private revokeCurrentUrl(): void {
    const prev = this.audioUrl();
    if (prev) {
      URL.revokeObjectURL(prev);
      this.audioUrl.set('');
    }
  }

  private favoritesKey(): string {
    const userId = this.auth.currentUser()?.id || 'anonymous';
    return `${FAVORITES_KEY}_${userId}`;
  }

  private loadFavorites(): Set<string> {
    try {
      const raw = localStorage.getItem(this.favoritesKey());
      if (!raw) return new Set();
      return new Set(JSON.parse(raw) as string[]);
    } catch {
      return new Set();
    }
  }

  private saveFavorites(ids: Set<string>): void {
    try {
      localStorage.setItem(this.favoritesKey(), JSON.stringify([...ids]));
    } catch {
      // Ignore les environnements sans localStorage.
    }
  }
}
