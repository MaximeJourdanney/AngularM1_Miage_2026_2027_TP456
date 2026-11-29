import { Component, effect, ElementRef, inject, viewChild } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from '../../shared/services/auth.service';
import { AudioPlayerService } from '../../shared/services/audio-player.service';

/**
 * Shell principal PRO Beat, Tempo & Practice : Sidebar, Topbar avec recherche globale et Dock audio persistant.
 */
@Component({
  selector: 'app-root',
  imports: [ReactiveFormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class AppComponent {
  readonly auth = inject(AuthService);
  readonly player = inject(AudioPlayerService);
  private readonly router = inject(Router);

  readonly globalSearch = new FormControl('', { nonNullable: true });
  readonly dockAudio = viewChild<ElementRef<HTMLAudioElement>>('dockAudio');

  constructor() {
    effect(() => {
      const rate = this.player.playbackRate();
      const el = this.dockAudio()?.nativeElement;
      if (el) {
        el.playbackRate = rate;
      }
    });
  }

  submitGlobalSearch(): void {
    const q = this.globalSearch.value.trim();
    void this.router.navigate(['/explore'], {
      queryParams: q ? { q } : {},
    });
  }

  onAudioMetadata(el: HTMLAudioElement): void {
    el.playbackRate = this.player.playbackRate();
  }

  logout(): void {
    this.player.stop();
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
