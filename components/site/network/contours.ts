// Lignes de niveau d'un champ posé sur une grille (carrés de Marching Squares).
// Module pur : contour des lettres du titre et de la silhouette du portrait.

export type Point = [number, number];
/** Valeurs aux nœuds de la grille, `cell` est leur écart. */
export type Field = { left: number; top: number; cell: number; columns: number; rows: number; values: Float32Array };

/** Lignes fermées où le champ vaut `level` : le contour, en retrait. */
export function contours({ left, top, cell, columns, rows, values }: Field, level: number): Point[][] {
  const next = new Map<number, number>();
  const points = new Map<number, Point>();
  // Un croisement porte le numéro de l'arête de la grille qu'il coupe.
  const cross = (column: number, row: number, down: boolean): number => {
    const a = row * columns + column;
    const b = down ? a + columns : a + 1;
    const id = a * 2 + (down ? 1 : 0);
    if (!points.has(id)) {
      const t = (level - values[a]) / (values[b] - values[a] || 1);
      points.set(id, [left + (column + (down ? 0 : t)) * cell, top + (row + (down ? t : 0)) * cell]);
    }
    return id;
  };
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = row * columns + column;
      const [nw, ne, se, sw] = [values[a] > level, values[a + 1] > level, values[a + columns + 1] > level, values[a + columns] > level];
      const code = (nw ? 8 : 0) + (ne ? 4 : 0) + (se ? 2 : 0) + (sw ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const north = () => cross(column, row, false);
      const south = () => cross(column, row + 1, false);
      const west = () => cross(column, row, true);
      const east = () => cross(column + 1, row, true);
      // L'intérieur reste toujours du même côté : les morceaux s'enchaînent bout à bout.
      if (code === 5) {
        next.set(north(), west());
        next.set(south(), east());
      } else if (code === 10) {
        next.set(west(), south());
        next.set(east(), north());
      } else {
        const from = nw !== ne && !nw ? north : ne !== se && !ne ? east : se !== sw && !se ? south : west;
        const to = nw !== ne && nw ? north : ne !== se && ne ? east : se !== sw && se ? south : west;
        next.set(from(), to());
      }
    }
  }
  const lines: Point[][] = [];
  while (next.size > 0) {
    const line: Point[] = [];
    let at = next.keys().next().value;
    while (at !== undefined) {
      const point = points.get(at);
      if (point) line.push(point);
      const following = next.get(at);
      next.delete(at);
      at = following !== undefined && next.has(following) ? following : undefined;
    }
    lines.push(line);
  }
  return lines;
}
