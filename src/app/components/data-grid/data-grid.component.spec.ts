import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { DataGridComponent } from './data-grid.component';
import { SwapiService } from '../../services/swapi.service';
import { SwapiResponse, Starship } from '../../models/starship.model';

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
    films: [],
    created: '2014-12-10T14:20:33.369000Z',
    edited: '2014-12-20T21:23:49.867000Z',
    url: 'https://swapi.dev/api/starships/2/',
    ...overrides,
  };
}

describe('DataGridComponent', () => {
  let component: DataGridComponent;
  let fixture: ComponentFixture<DataGridComponent>;
  let httpMock: HttpTestingController;

  const mockPage: SwapiResponse<Starship> = {
    count: 3,
    next: null,
    previous: null,
    results: [
      makeStarship({ name: 'X-wing', model: 'T-65 X-wing', url: 'https://swapi.dev/api/starships/12/' }),
      makeStarship({ name: 'TIE Fighter', model: 'Twin Ion Engine', url: 'https://swapi.dev/api/starships/13/' }),
      makeStarship({ name: 'Millennium Falcon', model: 'YT-1300', url: 'https://swapi.dev/api/starships/10/' }),
    ],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DataGridComponent],
      providers: [SwapiService, provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DataGridComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
  });

  function loadData() {
    fixture.detectChanges(); // triggers ngOnInit → loadFirstPage
    httpMock.expectOne('https://swapi.dev/api/starships/?page=1').flush(mockPage);
    fixture.detectChanges();
  }

  it('should create and display rows after loading', () => {
    loadData();
    expect(component.allRows().length).toBe(3);
    expect(component.displayRows().length).toBe(3);

    const compiled = fixture.nativeElement as HTMLElement;
    const rows = compiled.querySelectorAll('tbody tr');
    expect(rows.length).toBe(3);
  });

  it('should filter rows by search term', () => {
    loadData();

    component.searchTerm.set('falcon');
    fixture.detectChanges();

    expect(component.displayRows().length).toBe(1);
    expect(component.displayRows()[0].name).toBe('Millennium Falcon');
  });

  it('should show empty state when search yields no results', () => {
    loadData();

    component.searchTerm.set('nonexistent ship xyz');
    fixture.detectChanges();

    expect(component.displayRows().length).toBe(0);
    const compiled = fixture.nativeElement as HTMLElement;
    const emptyState = compiled.querySelector('.empty-state');
    expect(emptyState).toBeTruthy();
  });

  it('should sort rows by name ascending and descending', () => {
    loadData();

    // Sort ascending
    component.toggleSort('name');
    fixture.detectChanges();

    const sorted = component.displayRows();
    expect(sorted[0].name).toBe('Millennium Falcon');
    expect(sorted[2].name).toBe('X-wing');

    // Sort descending
    component.toggleSort('name');
    fixture.detectChanges();

    const desc = component.displayRows();
    expect(desc[0].name).toBe('X-wing');
    expect(desc[2].name).toBe('Millennium Falcon');
  });

  it('should start editing a cell and save on confirm', async () => {
    loadData();

    const row = component.allRows()[0];
    expect(row.status).toBe('');

    // Start edit
    component.startEdit(row, 'status');
    expect(component.editingCell()).toEqual({ id: row.id, field: 'status' });

    // Type value
    component.editValue.set('Active');

    // Confirm
    await component.confirmEdit(row);
    fixture.detectChanges();

    // Verify
    expect(component.editingCell()).toBeNull();
    expect(component.allRows().find(r => r.id === row.id)?.status).toBe('Active');
  });

  it('should cancel editing without saving', () => {
    loadData();

    const row = component.allRows()[0];
    component.startEdit(row, 'status');
    component.editValue.set('Draft');

    // Cancel
    component.cancelEdit();

    expect(component.editingCell()).toBeNull();
    expect(component.allRows().find(r => r.id === row.id)?.status).toBe('');
  });

  it('should resize columns', () => {
    loadData();
    const originalWidth = component.columns()[0].width;

    component.onColumnResized({ index: 0, width: 300 });
    fixture.detectChanges();

    expect(component.columns()[0].width).toBe(300);
    expect(component.columns()[0].width).not.toBe(originalWidth);
  });

  it('should show initial loader while loading', () => {
    fixture.detectChanges(); // ngOnInit fires
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.initial-loader')).toBeTruthy();

    // Flush the request
    httpMock.expectOne('https://swapi.dev/api/starships/?page=1').flush(mockPage);
    fixture.detectChanges();

    expect(compiled.querySelector('.initial-loader')).toBeFalsy();
  });

  it('should display error and allow retry', () => {
    fixture.detectChanges();
    // Both mirrors fail
    httpMock
      .expectOne('https://swapi.dev/api/starships/?page=1')
      .flush('Error', { status: 500, statusText: 'Server Error' });
    httpMock
      .expectOne('https://swapi.py4e.com/api/starships/?page=1')
      .flush('Error', { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    expect(component.error()).toBeTruthy();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.error-banner')).toBeTruthy();

    // Retry — first mirror works this time
    component.retry();
    httpMock.expectOne('https://swapi.dev/api/starships/?page=1').flush(mockPage);
    fixture.detectChanges();

    expect(component.error()).toBeNull();
    expect(component.allRows().length).toBe(3);
  });
});
