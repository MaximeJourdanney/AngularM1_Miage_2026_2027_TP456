import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { FriendsService } from './friends.service';

describe('FriendsService (Unit Tests)', () => {
  let service: FriendsService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [FriendsService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(FriendsService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('list() et activity() interrogent /api/friends et /api/friends/activity', () => {
    service.list().subscribe((res) => {
      expect(res.friends.length).toBe(1);
    });
    const reqList = httpMock.expectOne('/api/friends');
    expect(reqList.request.method).toBe('GET');
    reqList.flush({
      friends: [{ friendshipId: 'f1', user: { id: 'u2', name: 'Alice' }, since: '' }],
      incoming: [],
      outgoing: [],
    });

    service.activity(1, 10).subscribe((res) => {
      expect(res.total).toBe(1);
    });
    const reqAct = httpMock.expectOne(
      (r) => r.url === '/api/friends/activity' && r.params.get('limit') === '10',
    );
    expect(reqAct.request.method).toBe('GET');
    reqAct.flush({ items: [], page: 1, limit: 10, total: 1, pages: 1 });
  });

  it('request(), accept() et remove() envoient les requêtes POST/DELETE attendues', () => {
    service.request('alice@example.com').subscribe((res) => {
      expect(res.status).toBe('pending');
    });
    const reqInv = httpMock.expectOne('/api/friends/request');
    expect(reqInv.request.method).toBe('POST');
    expect(reqInv.request.body).toEqual({ email: 'alice@example.com' });
    reqInv.flush({ id: 'f1', status: 'pending' });

    service.accept('f1').subscribe((res) => {
      expect(res.status).toBe('accepted');
    });
    const reqAcc = httpMock.expectOne('/api/friends/f1/accept');
    expect(reqAcc.request.method).toBe('POST');
    reqAcc.flush({ id: 'f1', status: 'accepted' });

    service.remove('f1').subscribe();
    const reqDel = httpMock.expectOne('/api/friends/f1');
    expect(reqDel.request.method).toBe('DELETE');
    reqDel.flush(null);
  });
});
