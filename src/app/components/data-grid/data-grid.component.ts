import {
  Component, OnInit, OnDestroy, signal, computed, effect,
  ChangeDetectionStrategy, ElementRef, ViewChild, AfterViewInit, NgZone
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { SwapiService } from '../../services/swapi.service';
import { StarshipRow, ColumnDef } from '../../models/starship.model';
import { ColumnResizeDirective } from '../../directives/column-resize.directive';

@Component({
  selector: 'app-data-grid',
  standalone: true,
  imports: [CommonModule, FormsModule, ColumnResizeDirective],
  templateUrl: './data-grid.component.html',
  styleUrl: './data-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataGridComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('scrollContainer') scrollContainer!: ElementRef<HTMLElement>;

  private destroy$ = new Subject<void>();

  // State signals
  allRows = signal<StarshipRow[]>([]);
  loading = signal(true);
  error = signal<string | null>(null);
  hasMore = signal(true);
  searchTerm = signal('');
  sortColumn = signal<string | null>(null);
  sortDirection = signal<'asc' | 'desc'>('asc');
  editingCell = signal<{ id: number; field: string } | null>(null);
  editValue = signal('');

  // Column definitions with widths
  columns = signal<ColumnDef[]>([
    { key: 'name', label: 'Name', width: 200, minWidth: 120, resizable: true, sortable: true, editable: false, align: 'left' },
    { key: 'model', label: 'Model', width: 180, minWidth: 100, resizable: true, sortable: true, editable: false, align: 'left' },
    { key: 'manufacturer', label: 'Manufacturer', width: 200, minWidth: 120, resizable: true, sortable: true, editable: false, align: 'left' },
    { key: 'starship_class', label: 'Class', width: 150, minWidth: 80, resizable: true, sortable: true, editable: false, align: 'left' },
    { key: 'crew', label: 'Crew', width: 100, minWidth: 60, resizable: true, sortable: true, editable: false, align: 'right' },
    { key: 'passengers', label: 'Passengers', width: 110, minWidth: 60, resizable: true, sortable: true, editable: false, align: 'right' },
    { key: 'hyperdrive_rating', label: 'Hyperdrive', width: 110, minWidth: 70, resizable: true, sortable: true, editable: false, align: 'right' },
    { key: 'cost_in_credits', label: 'Cost (Credits)', width: 130, minWidth: 80, resizable: true, sortable: true, editable: false, align: 'right' },
    { key: 'length', label: 'Length (m)', width: 110, minWidth: 70, resizable: true, sortable: true, editable: false, align: 'right' },
    { key: 'status', label: 'Status', width: 160, minWidth: 100, resizable: true, sortable: false, editable: true, align: 'left' },
  ]);

  // Filtered + sorted rows
  displayRows = computed(() => {
    let rows = [...this.allRows()];
    const search = this.searchTerm().toLowerCase().trim();

    // Filter
    if (search) {
      rows = rows.filter(r =>
        r.name.toLowerCase().includes(search) ||
        r.model.toLowerCase().includes(search) ||
        r.manufacturer.toLowerCase().includes(search) ||
        r.starship_class.toLowerCase().includes(search)
      );
    }

    // Sort
    const col = this.sortColumn();
    const dir = this.sortDirection();
    if (col) {
      rows.sort((a, b) => {
        const va = (a as any)[col] ?? '';
        const vb = (b as any)[col] ?? '';

        // Try numeric comparison
        const na = parseFloat(String(va).replace(/,/g, ''));
        const nb = parseFloat(String(vb).replace(/,/g, ''));
        if (!isNaN(na) && !isNaN(nb)) {
          return dir === 'asc' ? na - nb : nb - na;
        }

        // Push 'unknown' / 'n/a' to the bottom
        const sa = String(va).toLowerCase();
        const sb = String(vb).toLowerCase();
        if (sa === 'unknown' || sa === 'n/a') return 1;
        if (sb === 'unknown' || sb === 'n/a') return -1;

        const cmp = sa.localeCompare(sb);
        return dir === 'asc' ? cmp : -cmp;
      });
    }

    return rows;
  });

  totalTableWidth = computed(() =>
    this.columns().reduce((sum, c) => sum + c.width, 0)
  );

  constructor(
    private swapiService: SwapiService,
    private ngZone: NgZone,
  ) {}

  ngOnInit(): void {
    this.swapiService.rows$.pipe(takeUntil(this.destroy$)).subscribe(rows => {
      this.allRows.set(rows);
    });
    this.swapiService.loading$.pipe(takeUntil(this.destroy$)).subscribe(v => this.loading.set(v));
    this.swapiService.error$.pipe(takeUntil(this.destroy$)).subscribe(v => this.error.set(v));
    this.swapiService.hasMore$.pipe(takeUntil(this.destroy$)).subscribe(v => this.hasMore.set(v));

    this.swapiService.loadFirstPage();
  }

  ngAfterViewInit(): void {
    // Set up infinite scroll listener outside Angular zone for performance
    this.ngZone.runOutsideAngular(() => {
      const el = this.scrollContainer?.nativeElement;
      if (el) {
        el.addEventListener('scroll', () => this.onScroll(el), { passive: true });
      }
    });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ─── Infinite Scroll ────────────────
  private onScroll(el: HTMLElement): void {
    // Trigger load when within 200px of the bottom
    const threshold = 200;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;

    if (distanceFromBottom < threshold && this.hasMore() && !this.loading()) {
      this.ngZone.run(() => {
        this.swapiService.loadNextPage();
      });
    }
  }

  // ─── Sorting ────────────────────────
  toggleSort(column: string): void {
    if (this.sortColumn() === column) {
      if (this.sortDirection() === 'asc') {
        this.sortDirection.set('desc');
      } else {
        // Third click: remove sort
        this.sortColumn.set(null);
        this.sortDirection.set('asc');
      }
    } else {
      this.sortColumn.set(column);
      this.sortDirection.set('asc');
    }
  }

  getSortIcon(col: string): string {
    if (this.sortColumn() !== col) return '↕';
    return this.sortDirection() === 'asc' ? '↑' : '↓';
  }

  isSorted(col: string): boolean {
    return this.sortColumn() === col;
  }

  // ─── Column Resize ─────────────────
  onColumnResized(event: { index: number; width: number }): void {
    const cols = [...this.columns()];
    cols[event.index] = { ...cols[event.index], width: event.width };
    this.columns.set(cols);
  }

  // ─── Inline Editing ─────────────────
  startEdit(row: StarshipRow, field: string): void {
    this.editingCell.set({ id: row.id, field });
    this.editValue.set((row as any)[field] || '');
  }

  async confirmEdit(row: StarshipRow): Promise<void> {
    const cell = this.editingCell();
    if (!cell) return;
    try {
      await this.swapiService.updateRow(cell.id, cell.field, this.editValue());
    } catch (e) {
      // silently fail for client-only edits
    }
    this.editingCell.set(null);
  }

  cancelEdit(): void {
    this.editingCell.set(null);
  }

  isEditing(rowId: number, field: string): boolean {
    const cell = this.editingCell();
    return cell?.id === rowId && cell?.field === field;
  }

  // ─── Search ─────────────────────────
  onSearchInput(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  clearSearch(): void {
    this.searchTerm.set('');
  }

  // ─── Retry ──────────────────────────
  retry(): void {
    this.swapiService.loadFirstPage();
  }

  // ─── Formatting helpers ─────────────
  formatValue(value: any, key: string): string {
    if (value === 'unknown' || value === 'n/a') return '—';
    if (['crew', 'passengers', 'cost_in_credits', 'cargo_capacity'].includes(key)) {
      const num = Number(String(value).replace(/,/g, ''));
      if (!isNaN(num)) return num.toLocaleString();
    }
    return value || '—';
  }

  trackById(index: number, row: StarshipRow): number {
    return row.id;
  }
}
