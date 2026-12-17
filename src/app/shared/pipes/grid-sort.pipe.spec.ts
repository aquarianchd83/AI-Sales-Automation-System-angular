import { GridSortPipe } from './grid-sort.pipe';

describe('GridSortPipe', () => {
  const pipe = new GridSortPipe();
  const rows = [
    { id: 1, name: 'bina', n: 5 as number | null },
    { id: 2, name: 'Asha', n: null },
    { id: 3, name: 'ASHA', n: 9 },
  ];
  const keys = { name: (r: (typeof rows)[number]) => r.name, n: (r: (typeof rows)[number]) => r.n };
  const ids = (list: typeof rows) => list.map((r) => r.id);

  it('leaves the rows alone with no sort or an unknown column', () => {
    expect(ids(pipe.transform(rows, null, keys))).toEqual([1, 2, 3]);
    expect(ids(pipe.transform(rows, { active: 'name', direction: '' }, keys))).toEqual([1, 2, 3]);
    expect(ids(pipe.transform(rows, { active: 'secret', direction: 'asc' }, keys))).toEqual([1, 2, 3]);
  });

  it('sorts text ignoring case and keeps ties in their order', () => {
    expect(ids(pipe.transform(rows, { active: 'name', direction: 'asc' }, keys))).toEqual([2, 3, 1]);
    expect(ids(pipe.transform(rows, { active: 'name', direction: 'desc' }, keys))).toEqual([1, 2, 3]);
  });

  it('puts empty numbers lowest', () => {
    expect(ids(pipe.transform(rows, { active: 'n', direction: 'asc' }, keys))).toEqual([2, 1, 3]);
    expect(ids(pipe.transform(rows, { active: 'n', direction: 'desc' }, keys))).toEqual([3, 1, 2]);
  });
});
