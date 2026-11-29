import { Component, inject, OnInit, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { Track } from '../../shared/models/track.model';
import { TrackService } from '../../shared/services/track.service';
import { AudioPlayerService } from '../../shared/services/audio-player.service';

/**
 * Page Découvrir & Recherche PRO Beat, Tempo & Practice :
 * - Connectée à la barre de recherche globale (?q=...)
 * - Fichiers publics récemment ajoutés
 * - Fichiers privés partagés avec moi
 * - Lecture via le dock global persistant
 */
@Component({
  imports: [ReactiveFormsModule],
  templateUrl: './explore-page.html',
  styleUrl: './explore-page.css',
})
export class ExplorePageComponent implements OnInit {
  private readonly service = inject(TrackService);
  private readonly route = inject(ActivatedRoute);
  readonly player = inject(AudioPlayerService);

  readonly query = new FormControl('', { nonNullable: true });
  readonly searchResults = signal<Track[] | null>(null);
  readonly publicTracks = signal<Track[]>([]);
  readonly sharedTracks = signal<Track[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');

  ngOnInit(): void {
    this.loadOverview();
    this.route.queryParamMap.subscribe((params) => {
      const q = (params.get('q') || '').trim();
      if (q) {
        this.query.setValue(q);
        this.runSearch();
      }
    });
  }

  loadOverview(): void {
    this.loading.set(true);
    this.error.set('');

    this.service.listPublic(1, 12).subscribe({
      next: (res) => {
        this.publicTracks.set(res.items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Impossible de charger les fichiers publics.');
      },
    });

    this.service.listShared(1, 12).subscribe({
      next: (res) => this.sharedTracks.set(res.items),
      error: () => {},
    });
  }

  runSearch(): void {
    const q = this.query.value.trim();
    if (!q) {
      this.searchResults.set(null);
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.service.search(q, 1, 20).subscribe({
      next: (res) => {
        this.searchResults.set(res.items);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Erreur lors de la recherche.');
      },
    });
  }

  clearSearch(): void {
    this.query.setValue('');
    this.searchResults.set(null);
  }

  coverGradient(title: string): string {
    const palettes = [
      'linear-gradient(135deg, #06b6d4, #3b82f6)',
      'linear-gradient(135deg, #7c3aed, #ec4899)',
      'linear-gradient(135deg, #10b981, #06b6d4)',
      'linear-gradient(135deg, #f59e0b, #ef4444)',
    ];
    let hash = 0;
    for (let i = 0; i < title.length; i++) {
      hash = (hash * 31 + title.charCodeAt(i)) | 0;
    }
    return palettes[Math.abs(hash) % palettes.length];
  }
}
