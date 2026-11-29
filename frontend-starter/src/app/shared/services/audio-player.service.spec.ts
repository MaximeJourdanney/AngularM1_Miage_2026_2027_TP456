import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AudioPlayerService } from './audio-player.service';
import { TrackService } from './track.service';
import { AuthService } from './auth.service';
import { Track } from '../models/track.model';

describe('AudioPlayerService (Unit Tests)', () => {
  let service: AudioPlayerService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        AudioPlayerService,
        TrackService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(AudioPlayerService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    vi.restoreAllMocks();
  });

  it('gère la boucle, la vitesse de lecture et les favoris', () => {
    expect(service.loop()).toBe(false);
    service.toggleLoop();
    expect(service.loop()).toBe(true);

    service.setPlaybackRate(0.75);
    expect(service.playbackRate()).toBe(0.75);

    expect(service.isFavorite('t1')).toBe(false);
    service.toggleFavorite('t1');
    expect(service.isFavorite('t1')).toBe(true);
    service.toggleFavorite('t1');
    expect(service.isFavorite('t1')).toBe(false);
  });

  it('play() charge le flux audio et stop() réinitialise le dock', () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-audio');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    const track: Track = {
      id: 't42',
      title: 'Funk Backing',
      originalName: 'funk.mp3',
      mimeType: 'audio/mpeg',
      size: 1234,
      createdAt: '2026-11-29T12:00:00.000Z',
    };

    service.play(track);
    expect(service.currentTrack()?.id).toBe('t42');
    expect(service.loading()).toBe(true);

    const req = httpMock.expectOne('/api/tracks/t42/audio');
    expect(req.request.method).toBe('GET');
    req.flush(new Blob(['audio'], { type: 'audio/mpeg' }));

    expect(service.loading()).toBe(false);
    expect(service.audioUrl()).toBe('blob:mock-audio');

    service.stop();
    expect(service.currentTrack()).toBeNull();
    expect(service.audioUrl()).toBe('');
  });

  it('isole les favoris par utilisateur connecté', () => {
    const auth = TestBed.inject(AuthService);
    auth.currentUser.set({
      id: 'user-max',
      name: 'Max',
      email: 'max@example.com',
      createdAt: '2026-11-29T12:00:00.000Z',
    });
    TestBed.flushEffects();

    service.toggleFavorite('track-1');
    expect(service.isFavorite('track-1')).toBe(true);

    // Changement d'utilisateur vers usertest : les favoris de Max ne sont pas modifiés
    auth.currentUser.set({
      id: 'user-test',
      name: 'UserTest',
      email: 'usertest@example.com',
      createdAt: '2026-11-29T12:00:00.000Z',
    });
    TestBed.flushEffects();
    expect(service.isFavorite('track-1')).toBe(false);

    // Retour sur Max : son favori est toujours là
    auth.currentUser.set({
      id: 'user-max',
      name: 'Max',
      email: 'max@example.com',
      createdAt: '2026-11-29T12:00:00.000Z',
    });
    TestBed.flushEffects();
    expect(service.isFavorite('track-1')).toBe(true);
  });
});
