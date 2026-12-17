import { Pipe, PipeTransform } from '@angular/core';
import { Sort } from '@angular/material/sort';

/** Which value each sortable column of a small, fully-loaded table is ordered by. */
export type GridSortKeys<T> = Record<string, (row: T) => string | number | null | undefined>;

/**
 * Click-to-sort for small tables that already hold every row (report and summary tables). Pair it with `matSort` on the table
 * and `mat-sort-header="key"` on the headers. Text sorts ignoring case, empty values count as lowest, and rows with equal values
 * keep the order they came in. With no sort active, or an unknown column, the rows are returned as they are.
 */
@Pipe({ name: 'gridSort' })
export class GridSortPipe implements PipeTransform {
  transform<T>(rows: T[] | null | undefined, sort: Sort | null | undefined, keys: GridSortKeys<T>): T[] {
    const list = rows ?? [];
    const read = sort?.direction && sort.active ? keys[sort.active] : undefined;
    if (!read) {
      return list;
    }

    const direction = sort!.direction === 'desc' ? -1 : 1;
    return list
      .map((row, index) => ({ row, index, value: read(row) }))
      .sort((a, b) => compare(a.value, b.value) * direction || a.index - b.index)
      .map((entry) => entry.row);
  }
}

function compare(a: string | number | null | undefined, b: string | number | null | undefined): number {
  const aEmpty = a === null || a === undefined;
  const bEmpty = b === null || b === undefined;
  if (aEmpty || bEmpty) {
    return aEmpty === bEmpty ? 0 : aEmpty ? -1 : 1;
  }
  if (typeof a === 'string' && typeof b === 'string') {
    return a.localeCompare(b, undefined, { sensitivity: 'base' });
  }
  return Number(a) - Number(b);
}
