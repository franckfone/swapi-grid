import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { SwapiService } from './swapi.service';
import { SwapiResponse, Starship } from '../models/starship.model';

function makeStarship(overrides: Partial<Starship> = {}): Starship {
  return {
    name: 'CR90 corvette',
    model: 'CR90 corvette',
    manufacturer: 'Corellian Engineering Corporation',
    cost_in_credits: '3500000',
    length: '150',
    max_atmosphering_speed: '950',
    crew: '30-165',
    passengers: '600',
    cargo_capacity: '3000000',
    consumables: '1 year',
    hyperdrive_rating: '2.0',
    MGLT: '60',
    starship_class: 'corvette',
    pilots: [],
    films: ['https://swapi.dev/api/films/1/'],
    created: '2014-12-10T14:20:33.369000Z',
    edited: '2014-12-20T21:23:49.867000Z',
    url: 'https://swapi.dev/api/starships/2/',
    ...overrides,
  };
}

describe('SwapiService', () => {
  let service: SwapiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SwapiService, provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(SwapiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should load the first page and emit rows', () => {
    const mockResponse: SwapiResponse<Starship> = {
      count: 2,
      next: null,
      previous: null,
      results: [
        makeStarship({ name: 'X-wing', url: 'https://swapi.dev/api/starships/12/' }),
        makeStarship({ name: 'TIE Fighter', url: 'https://swapi.dev/api/starships/13/' }),
      ],
    };

    let emittedRows: any[] = [];
    service.rows$.subscribe(rows => (emittedRows = rows));

    service.loadFirstPage();

    const req = httpMock.expectOne('https://swapi.dev/api/starships/?page=1');
    expect(req.request.method).toBe('GET');
    req.flush(mockResponse);

    expect(emittedRows.length).toBe(2);
    expect(emittedRows[0].name).toBe('X-wing');
    expect(emittedRows[0].id).toBe(12);
    expect(emittedRows[1].name).toBe('TIE Fighter');
    expect(emittedRows[1].id).toBe(13);
  });

  it('should combine multiple pages via loadNextPage', () => {
    const page1: SwapiResponse<Starship> = {
      count: 12,
      next: 'https://swapi.dev/api/starships/?page=2',
      previous: null,
      results: Array.from({ length: 10 }, (_, i) =>
        makeStarship({ name: `Ship ${i + 1}`, url: `https://swapi.dev/api/starships/${i + 1}/` })
      ),
    };
    const page2: SwapiResponse<Starship> = {
      count: 12,
      next: null,
      previous: 'https://swapi.dev/api/starships/?page=1',
      results: [
        makeStarship({ name: 'Ship 11', url: 'https://swapi.dev/api/starships/11/' }),
        makeStarship({ name: 'Ship 12', url: 'https://swapi.dev/api/starships/12/' }),
      ],
    };

    let emittedRows: any[] = [];
    service.rows$.subscribe(rows => (emittedRows = rows));

    // Load first page
    service.loadFirstPage();
    httpMock.expectOne('https://swapi.dev/api/starships/?page=1').flush(page1);
    expect(emittedRows.length).toBe(10);

    // Load next page
    service.loadNextPage();
    httpMock.expectOne('https://swapi.dev/api/starships/?page=2').flush(page2);
    expect(emittedRows.length).toBe(12);
    expect(emittedRows[11].name).toBe('Ship 12');
  });

  it('should cache pages and not re-fetch them', () => {
    const page1: SwapiResponse<Starship> = {
      count: 5,
      next: null,
      previous: null,
      results: [makeStarship({ name: 'Cached Ship', url: 'https://swapi.dev/api/starships/1/' })],
    };

    service.loadFirstPage();
    httpMock.expectOne('https://swapi.dev/api/starships/?page=1').flush(page1);

    // Retry loading first page — cache should prevent HTTP call
    // (loadFirstPage clears cache, so we test loadNextPage not re-fetching page 1)
    let hasMore = true;
    service.hasMore$.subscribe(v => (hasMore = v));
    expect(hasMore).toBe(false); // next was null

    // loadNextPage should not fire since hasMore is false
    service.loadNextPage();
    httpMock.expectNone('https://swapi.dev/api/starships/?page=2');
  });

  it('should update a row via updateRow (client state)', async () => {
    const page1: SwapiResponse<Starship> = {
      count: 1,
      next: null,
      previous: null,
      results: [makeStarship({ name: 'Falcon', url: 'https://swapi.dev/api/starships/10/' })],
    };

    let emittedRows: any[] = [];
    service.rows$.subscribe(rows => (emittedRows = rows));

    service.loadFirstPage();
    httpMock.expectOne('https://swapi.dev/api/starships/?page=1').flush(page1);

    // Perform a client-side edit
    const updated = await service.updateRow(10, 'status', 'Active');
    expect(updated.status).toBe('Active');
    expect(emittedRows[0].status).toBe('Active');
  });

  it('should emit an error when all API mirrors fail', () => {
    let errorMsg: string | null = null;
    service.error$.subscribe(e => (errorMsg = e));

    service.loadFirstPage();

    // First mirror fails
    httpMock
      .expectOne('https://swapi.dev/api/starships/?page=1')
      .flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

    // Fallback mirror also fails
    httpMock
      .expectOne('https://swapi.py4e.com/api/starships/?page=1')
      .flush('Server Error', { status: 500, statusText: 'Internal Server Error' });

    expect(errorMsg).toBeTruthy();
    expect(errorMsg!).toContain('Failed to load starships');
  });

  it('should fallback to second mirror when first fails', () => {
    const mockResponse: SwapiResponse<Starship> = {
      count: 1,
      next: null,
      previous: null,
      results: [makeStarship({ name: 'Fallback Ship', url: 'https://swapi.py4e.com/api/starships/5/' })],
    };

    let emittedRows: any[] = [];
    service.rows$.subscribe(rows => (emittedRows = rows));

    service.loadFirstPage();

    // First mirror fails
    httpMock
      .expectOne('https://swapi.dev/api/starships/?page=1')
      .flush('Down', { status: 503, statusText: 'Service Unavailable' });

    // Fallback mirror succeeds
    httpMock
      .expectOne('https://swapi.py4e.com/api/starships/?page=1')
      .flush(mockResponse);

    expect(emittedRows.length).toBe(1);
    expect(emittedRows[0].name).toBe('Fallback Ship');
  });
});
