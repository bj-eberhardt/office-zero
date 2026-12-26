import type { LevelDefinition } from '../core/types';

export function warehouseRows({ columns, rows }: NonNullable<LevelDefinition['warehouseGrid']>) {
  return Array.from({ length: rows }, (_, row) =>
    Array.from({ length: columns }, (_, column) =>
      row * columns + (row % 2 === 0 ? column : columns - 1 - column)));
}
