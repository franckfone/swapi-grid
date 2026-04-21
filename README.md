# Star Wars Fleet — SWAPI Data Grid

A single-page Angular application that displays Star Wars starship data from the [SWAPI API](https://swapi.dev/) in a feature-rich, interactive data grid.

Built with **Angular 21**, **Tailwind CSS 4**, and **TypeScript**.

---

## Quick Start

```bash
# Install dependencies
npm install

# Start development server
ng serve
# → Open http://localhost:4200

# Run tests
ng test

# Production build
ng build
```

---

## SWAPI Resource

**Starships** (`/api/starships/`) was chosen as the primary resource. It offers a rich set of numeric and textual fields (name, model, manufacturer, crew, passengers, hyperdrive rating, cost, length, class) that showcase sorting, filtering, and formatting capabilities well.

## Architecture & Feature Implementation

### Infinite Scroll (no loader while scrolling)

The grid container listens for scroll events via `addEventListener('scroll', ...)` attached **outside Angular's zone** (`NgZone.runOutsideAngular`) for performance. When the user scrolls within 200px of the bottom:

1. The component calls `SwapiService.loadNextPage()`.
2. The service checks if it's already loading or if there are no more pages — if so, it returns immediately.
3. Otherwise, it fetches the next `?page=N` from SWAPI.
4. New rows are **appended** to the existing array and emitted via `BehaviorSubject`.
5. Angular's change detection picks up the new rows and renders them.

**No spinner/skeleton/loading indicator** is shown during scroll-triggered fetches. Rows appear seamlessly. A brief spinner is shown only for the very first page load when the app starts.

When all pages have been loaded (`next === null` in SWAPI response), an end-of-list indicator appears ("All X starships loaded") and no further API requests are made.

**Page caching**: Each fetched page is stored in a `Map<number, StarshipRow[]>`. Pages are never re-requested.

### Editable Column

The **Status** column is editable for every row.

- **Start editing**: Click on any cell in the Status column.
- **Confirm**: Press `Enter` or click away (blur).
- **Cancel**: Press `Escape`.

All edits are stored **in client state only** — no writes to SWAPI. The edit logic is routed through `SwapiService.updateRow(id, field, value)`, which currently updates an in-memory array. This method is designed as a **single replacement point**: swap the body with an `HttpClient.patch()` call to enable API writes with zero changes to consuming components.

```typescript
// Current (client-only):
updateRow(id, field, value): Promise<StarshipRow> {
  // updates in-memory array
  return Promise.resolve(updated);
}

// Future (API writes):
updateRow(id, field, value): Promise<StarshipRow> {
  return firstValueFrom(
    this.http.patch<StarshipRow>(`${API}/starships/${id}/`, { [field]: value })
  );
}
```

### Column Resizing

Column resizing is implemented via a custom Angular **directive** (`ColumnResizeDirective`).

- Each `<th>` element has the directive applied, which creates an invisible drag handle on its right edge.
- On `mousedown` / `touchstart`, the directive captures the initial cursor position and column width.
- On `mousemove`, it calculates the delta and emits a `(resized)` event with the new width.
- The component updates the column definition's `width` property, which is bound to `[style.width.px]` on both `<th>` and `<td>`.
- Each column has a `minWidth` to prevent collapsing.
- The drag handle shows a visual indicator on hover (purple line).

### Search / Filtering

A global search input filters rows by **name**, **model**, **manufacturer**, and **starship class** using case-insensitive partial matching. The filtering is applied client-side on the already-fetched data. A clear empty state is displayed when no rows match.

### Sorting

All data columns are sortable (click the header). Three-state cycle: ascending → descending → unsorted. Sorting is applied client-side. Numeric columns (crew, passengers, hyperdrive, cost, length) use numeric comparison; text columns use `localeCompare`. Values like "unknown" or "n/a" are pushed to the bottom.

---

## Third-Party Packages

| Package | Purpose |
|---------|---------|
| `tailwindcss` + `@tailwindcss/postcss` | Utility-first CSS framework for consistent styling |

No third-party data grid library is used — the grid is built from scratch with Angular signals, directives, and native HTML table elements.

---

## Project Structure

```
src/app/
├── models/
│   └── starship.model.ts        # Interfaces: Starship, StarshipRow, ColumnDef
├── services/
│   ├── swapi.service.ts          # SWAPI API calls, pagination, caching, client edits
│   └── swapi.service.spec.ts     # Service tests
├── directives/
│   └── column-resize.directive.ts # Drag-to-resize column directive
├── components/
│   └── data-grid/
│       ├── data-grid.component.ts      # Grid logic (signals, sorting, editing, scroll)
│       ├── data-grid.component.html    # Grid template
│       ├── data-grid.component.scss    # Grid styles
│       └── data-grid.component.spec.ts # Component tests
├── app.ts                         # Root component
├── app.html                       # App layout (header + grid)
├── app.scss                       # App-level styles
└── app.config.ts                  # Angular providers (HttpClient)
```

---

## Trade-offs & Limitations

1. **Client-side filtering only**: Search filters the rows already loaded in memory. If the user searches before all pages are loaded, results are limited to fetched data. SWAPI's `?search=` parameter could be used for server-side search, but this would conflict with the infinite-scroll page cache.

2. **No virtual scrolling**: For ~36 starships (4 pages), DOM rendering is trivial. For datasets with thousands of rows, integrating `@angular/cdk/scrolling` (`VirtualScrollViewport`) would be recommended.

3. **SWAPI reliability**: `swapi.dev` can be intermittently unavailable. The app shows an error banner with a retry button. A fallback API (e.g., `swapi.py4e.com`) could be added.

4. **Column widths not persisted**: Resized widths are stored in component state and reset on page reload. `localStorage` could be used for persistence.

5. **Single editable column**: Only "Status" is editable per the requirements. The architecture supports making any column editable by setting `editable: true` in the column definition.

---

## Testing

```bash
ng test              # Run all tests (Karma + Jasmine)
ng test --watch=false # Single run (CI mode)
```

**Test coverage:**

- `SwapiService` — pagination logic, page combining, caching, client-side updates, error handling
- `DataGridComponent` — rendering, search filtering, sorting, inline editing (start/confirm/cancel), column resizing, loading states, error retry
