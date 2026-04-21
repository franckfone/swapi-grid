import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, BehaviorSubject, throwError } from 'rxjs';
import { map, tap, catchError, switchMap } from 'rxjs/operators';
import { SwapiResponse, Starship, StarshipRow } from '../models/starship.model';

@Injectable({ providedIn: 'root' })
export class SwapiService {
  /**
   * Ordered list of SWAPI mirrors. If one fails, the next is tried automatically.
   * swapi.dev is the "official" one but is frequently down.
   */
  private readonly API_MIRRORS = [
    'https://swapi.dev/api',
    'https://swapi.py4e.com/api',
  ];
  private activeBaseUrl = this.API_MIRRORS[0];
  private currentMirrorIndex = 0;

  /** Page cache: page number → results */
  private pageCache = new Map<number, StarshipRow[]>();
  private totalCount = 0;
  private totalPages = 0;
  private lastLoadedPage = 0;

  private allRows: StarshipRow[] = [];
  private rowsSubject = new BehaviorSubject<StarshipRow[]>([]);
  private loadingSubject = new BehaviorSubject<boolean>(false);
  private errorSubject = new BehaviorSubject<string | null>(null);
  private hasMoreSubject = new BehaviorSubject<boolean>(true);

  rows$ = this.rowsSubject.asObservable();
  loading$ = this.loadingSubject.asObservable();
  error$ = this.errorSubject.asObservable();
  hasMore$ = this.hasMoreSubject.asObservable();

  constructor(private http: HttpClient) {}

  get currentRows(): StarshipRow[] {
    return this.allRows;
  }

  /**
   * Load the first page of starships. Resets state if called again (retry).
   */
  loadFirstPage(): void {
    this.pageCache.clear();
    this.allRows = [];
    this.lastLoadedPage = 0;
    this.currentMirrorIndex = 0;
    this.activeBaseUrl = this.API_MIRRORS[0];
    this.hasMoreSubject.next(true);
    this.errorSubject.next(null);
    this.loadPage(1, true);
  }

  /**
   * Load the next page for infinite scroll.
   * Returns immediately if already loading or no more pages.
   */
  loadNextPage(): void {
    if (this.loadingSubject.value) return;
    if (!this.hasMoreSubject.value) return;

    const nextPage = this.lastLoadedPage + 1;
    if (this.totalPages > 0 && nextPage > this.totalPages) {
      this.hasMoreSubject.next(false);
      return;
    }

    this.loadPage(nextPage, false);
  }

  private loadPage(page: number, isFirst: boolean): void {
    // Check cache first
    if (this.pageCache.has(page)) {
      this.lastLoadedPage = page;
      return;
    }

    if (isFirst) {
      this.loadingSubject.next(true);
    }

    this.fetchPageWithFallback(page).subscribe({
      next: (response) => {
        this.totalCount = response.count;
        this.totalPages = Math.ceil(response.count / 10);

        const rows = response.results.map(s => this.toRow(s));
        this.pageCache.set(page, rows);
        this.lastLoadedPage = page;

        this.allRows = [...this.allRows, ...rows];
        this.rowsSubject.next(this.allRows);

        this.hasMoreSubject.next(response.next !== null);
        this.loadingSubject.next(false);
        this.errorSubject.next(null);
      },
      error: (err) => {
        this.loadingSubject.next(false);
        this.errorSubject.next(
          `Failed to load starships (page ${page}). All SWAPI mirrors are unavailable. Please try again later.`
        );
      },
    });
  }

  /**
   * Try fetching a page from the active mirror.
   * On failure, automatically try the next mirror in the list.
   */
  private fetchPageWithFallback(page: number, mirrorIndex = this.currentMirrorIndex): Observable<SwapiResponse<Starship>> {
    const baseUrl = this.API_MIRRORS[mirrorIndex];
    const url = `${baseUrl}/starships/?page=${page}`;

    return this.http.get<SwapiResponse<Starship>>(url).pipe(
      tap(() => {
        // Lock onto this mirror for subsequent requests
        this.currentMirrorIndex = mirrorIndex;
        this.activeBaseUrl = baseUrl;
      }),
      catchError((err) => {
        const nextIndex = mirrorIndex + 1;
        if (nextIndex < this.API_MIRRORS.length) {
          console.warn(`SWAPI mirror ${baseUrl} failed, trying ${this.API_MIRRORS[nextIndex]}…`);
          return this.fetchPageWithFallback(page, nextIndex);
        }
        return throwError(() => err);
      })
    );
  }

  private toRow(ship: Starship): StarshipRow {
    return {
      ...ship,
      id: this.extractId(ship.url),
      status: '',
    };
  }

  private extractId(url: string): number {
    const match = url.match(/\/(\d+)\/?$/);
    return match ? parseInt(match[1], 10) : 0;
  }

  /**
   * Update a row's field in client state.
   * This method is designed so it can be replaced with an HTTP PATCH call.
   */
  updateRow(id: number, field: string, value: any): Promise<StarshipRow> {
    // ──── Future API implementation ────
    // return firstValueFrom(
    //   this.http.patch<StarshipRow>(`${API}/starships/${id}/`, { [field]: value })
    // );
    // ───────────────────────────────────

    const index = this.allRows.findIndex(r => r.id === id);
    if (index === -1) return Promise.reject('Row not found');

    const updated = { ...this.allRows[index], [field]: value };
    this.allRows = [
      ...this.allRows.slice(0, index),
      updated,
      ...this.allRows.slice(index + 1),
    ];
    this.rowsSubject.next(this.allRows);

    // Also update cache
    for (const [page, rows] of this.pageCache) {
      const cacheIdx = rows.findIndex(r => r.id === id);
      if (cacheIdx !== -1) {
        rows[cacheIdx] = updated;
        break;
      }
    }

    return Promise.resolve(updated);
  }
}
