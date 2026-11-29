import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TrackService } from './track.service';
import { Page } from '../models/page.model';
import { Track } from '../models/track.model';

describe('TrackService (Unit Tests)', () => {
  let service: TrackService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TrackService,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    service = TestBed.inject(TrackService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('3. list() transmet correctement les paramètres de pagination "page" et "limit"', () => {
    const mockPage: Page<Track> = {
      items: [
        {
          id: 'track-1',
          title: 'Little Wing',
          originalName: 'little_wing.mp3',
          mimeType: 'audio/mpeg',
          size: 4096000,
          createdAt: '2026-03-01T12:00:00.000Z',
        },
      ],
      page: 2,
      limit: 5,
      total: 10,
      pages: 2,
    };

    service.list(2, 5).subscribe((page) => {
      expect(page.items.length).toBe(1);
      expect(page.page).toBe(2);
      expect(page.items[0].title).toBe('Little Wing');
    });

    const req = httpMock.expectOne((request) => {
      return (
        request.url === '/api/tracks' &&
        request.params.get('page') === '2' &&
        request.params.get('limit') === '5'
      );
    });

    expect(req.request.method).toBe('GET');
    req.flush(mockPage);
  });

  it('4. delete() envoie une requête DELETE vers /api/tracks/:id', () => {
    service.delete('track-to-remove-99').subscribe((res) => {
      expect(res.message).toBe('Supprimé');
    });

    const req = httpMock.expectOne('/api/tracks/track-to-remove-99');
    expect(req.request.method).toBe('DELETE');
    req.flush({ message: 'Supprimé' });
  });

  it('5. listPublic(), listShared() et search() appellent les bons endpoints TP4', () => {
    service.listPublic(1, 5).subscribe((res) => expect(res.total).toBe(1));
    const reqPub = httpMock.expectOne(
      (r) => r.url === '/api/tracks/public' && r.params.get('page') === '1',
    );
    expect(reqPub.request.method).toBe('GET');
    reqPub.flush({ items: [], page: 1, limit: 5, total: 1, pages: 1 });

    service.listShared(1, 5).subscribe((res) => expect(res.total).toBe(0));
    const reqShared = httpMock.expectOne(
      (r) => r.url === '/api/tracks/shared' && r.params.get('limit') === '5',
    );
    expect(reqShared.request.method).toBe('GET');
    reqShared.flush({ items: [], page: 1, limit: 5, total: 0, pages: 1 });

    service.search('blues', 1, 10).subscribe((res) => expect(res.items.length).toBe(0));
    const reqSearch = httpMock.expectOne(
      (r) => r.url === '/api/tracks/search' && r.params.get('q') === 'blues',
    );
    expect(reqSearch.request.method).toBe('GET');
    reqSearch.flush({ items: [], page: 1, limit: 10, total: 0, pages: 1 });
  });

  it('6. setVisibility(), share() et revokeShare() mettent à jour visibilité et partages', () => {
    service.setVisibility('t1', 'public').subscribe((t) => {
      expect(t.visibility).toBe('public');
    });
    const reqVis = httpMock.expectOne('/api/tracks/t1/visibility');
    expect(reqVis.request.method).toBe('PATCH');
    expect(reqVis.request.body).toEqual({ visibility: 'public' });
    reqVis.flush({
      id: 't1',
      title: 'Solo',
      originalName: 'solo.mp3',
      mimeType: 'audio/mpeg',
      size: 100,
      visibility: 'public',
      createdAt: '2026-11-29T12:00:00.000Z',
    });

    service.share('t1', { email: 'alice@example.com' }).subscribe((t) => {
      expect(t.sharedWith).toEqual(['u2']);
    });
    const reqShare = httpMock.expectOne('/api/tracks/t1/share');
    expect(reqShare.request.method).toBe('POST');
    expect(reqShare.request.body).toEqual({ email: 'alice@example.com' });
    reqShare.flush({
      id: 't1',
      title: 'Solo',
      originalName: 'solo.mp3',
      mimeType: 'audio/mpeg',
      size: 100,
      visibility: 'private',
      sharedWith: ['u2'],
      createdAt: '2026-11-29T12:00:00.000Z',
    });

    service.revokeShare('t1', 'u2').subscribe((t) => {
      expect(t.sharedWith).toEqual([]);
    });
    const reqRevoke = httpMock.expectOne('/api/tracks/t1/share/u2');
    expect(reqRevoke.request.method).toBe('DELETE');
    reqRevoke.flush({
      id: 't1',
      title: 'Solo',
      originalName: 'solo.mp3',
      mimeType: 'audio/mpeg',
      size: 100,
      visibility: 'private',
      sharedWith: [],
      createdAt: '2026-11-29T12:00:00.000Z',
    });
  });

  it('7. rename() envoie une requête PATCH vers /api/tracks/:id/title', () => {
    service.rename('t1', 'Nouveau Solo').subscribe((t) => {
      expect(t.title).toBe('Nouveau Solo');
    });
    const req = httpMock.expectOne('/api/tracks/t1/title');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ title: 'Nouveau Solo' });
    req.flush({
      id: 't1',
      title: 'Nouveau Solo',
      originalName: 'solo.mp3',
      mimeType: 'audio/mpeg',
      size: 100,
      visibility: 'private',
      createdAt: '2026-11-29T12:00:00.000Z',
    });
  });
});

