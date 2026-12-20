// Min Heap Implementation
export class MinHeap {
  constructor() {
    this.a = [];
  }

  get size() {
    return this.a.length;
  }

  // Insert a value with its priority
  push(value, priority) {
    const a = this.a;

    a.push({ value, priority });

    // Move the new element upward
    for (let i = a.length - 1; i > 0;) {
      const p = (i - 1) >> 1;

      if (a[p].priority <= a[i].priority) break;

      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }

  // Remove and return the element with the lowest priority
  pop() {
    const a = this.a;
    const top = a[0];
    const last = a.pop();

    if (a.length) {
      a[0] = last;

      // Move the root element downward
      for (let i = 0; ;) {
        let s = i;

        for (const c of [2 * i + 1, 2 * i + 2]) {
          if (c < a.length && a[c].priority < a[s].priority) {
            s = c;
          }
        }

        if (s === i) break;

        [a[s], a[i]] = [a[i], a[s]];
        i = s;
      }
    }

    return top;
  }
}

// Sample Road Graph
// Distances in km are approximate.
// Replace with surveyed or OSRM data for real-world accuracy.

const roads = [
  ['Kalanki', 'Kalimati', 2.5],
  ['Kalimati', 'Ratnapark', 2.5],
  ['Ratnapark', 'Thamel', 1.8],
  ['Ratnapark', 'New Road', 0.8],
  ['Ratnapark', 'Putalisadak', 1],
  ['Thamel', 'Maharajgunj', 3],
  ['Maharajgunj', 'Chabahil', 3],
  ['Chabahil', 'Boudha', 2],
  ['Chabahil', 'Gaushala', 2],
  ['Putalisadak', 'Gaushala', 2.8],
  ['Putalisadak', 'Baneshwor', 2.5],
  ['Gaushala', 'Koteshwor', 3.5],
  ['Baneshwor', 'Koteshwor', 2.5],
  ['Ratnapark', 'Jawalakhel', 4],
  ['Jawalakhel', 'Kalanki', 6],
  ['Jawalakhel', 'Koteshwor', 5.5],
];

// Convert roads into an adjacency list graph
const graph = {};

for (const [a, b, km] of roads) {
  (graph[a] ??= []).push([b, km]);
  (graph[b] ??= []).push([a, km]);
}

// Export available delivery areas
export const AREAS = Object.keys(graph).sort();

// Dijkstra's Shortest Path Algorithm
export function dijkstra(start, end) {
  if (!graph[start] || !graph[end]) {
    return null;
  }

  const dist = { [start]: 0 };
  const prev = {};
  const heap = new MinHeap();

  heap.push(start, 0);

  while (heap.size) {
    const { value: node, priority: d } = heap.pop();

    if (d > dist[node]) continue;

    if (node === end) break;

    // Check neighboring locations
    for (const [next, km] of graph[node]) {
      if (d + km < (dist[next] ?? Infinity)) {
        dist[next] = d + km;
        prev[next] = node;

        heap.push(next, d + km);
      }
    }
  }

  // Reconstruct the shortest path
  const path = [end];

  while (path[0] !== start) {
    path.unshift(prev[path[0]]);
  }

  return {
    distance: Math.round(dist[end] * 10) / 10,
    path,
  };
}

// Merge Sort Algorithm
export function mergeSort(list, compare) {
  // Base condition
  if (list.length < 2) {
    return list;
  }

  const mid = list.length >> 1;

  // Divide the list into two halves
  const l = mergeSort(list.slice(0, mid), compare);
  const r = mergeSort(list.slice(mid), compare);

  const out = [];

  let i = 0;
  let j = 0;

  // Merge both sorted halves
  while (i < l.length && j < r.length) {
    out.push(compare(l[i], r[j]) <= 0 ? l[i++] : r[j++]);
  }

  return out.concat(l.slice(i), r.slice(j));
}

// Minimum-cost one-to-one assignment for rows <= columns. Each row is matched
// to one distinct column. Uses the O(n^2 m) Hungarian algorithm.
export function hungarianAssignment(costs) {
  const rows = costs.length;
  if (!rows) return { assignments: [], totalCost: 0 };
  const columns = costs[0]?.length ?? 0;
  if (!columns || rows > columns || costs.some(row => row.length !== columns)) {
    throw new RangeError('Cost matrix must be rectangular with rows <= columns');
  }

  const u = Array(rows + 1).fill(0);
  const v = Array(columns + 1).fill(0);
  const p = Array(columns + 1).fill(0);
  const way = Array(columns + 1).fill(0);

  for (let i = 1; i <= rows; i++) {
    p[0] = i;
    let j0 = 0;
    const minv = Array(columns + 1).fill(Infinity);
    const used = Array(columns + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = p[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= columns; j++) {
        if (used[j]) continue;
        const cur = costs[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < minv[j]) {
          minv[j] = cur;
          way[j] = j0;
        }
        if (minv[j] < delta) {
          delta = minv[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= columns; j++) {
        if (used[j]) {
          u[p[j]] += delta;
          v[j] -= delta;
        } else {
          minv[j] -= delta;
        }
      }
      j0 = j1;
    } while (p[j0] !== 0);

    do {
      const j1 = way[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const assignments = Array(rows).fill(-1);
  for (let j = 1; j <= columns; j++) {
    if (p[j]) assignments[p[j] - 1] = j - 1;
  }
  return {
    assignments,
    totalCost: assignments.reduce((sum, column, row) => sum + costs[row][column], 0),
  };
}

// Deterministic baseline: process rows in order and take the cheapest remaining
// eligible column. Infinity entries are ineligible.
export function greedyAssignment(costs) {
  const used = new Set();
  const assignments = costs.map(row => {
    let best = -1;
    for (let column = 0; column < row.length; column++) {
      if (
        !used.has(column) &&
        Number.isFinite(row[column]) &&
        (best < 0 || row[column] < row[best])
      )
        best = column;
    }
    if (best >= 0) used.add(best);
    return best;
  });
  return {
    assignments,
    totalCost: assignments.reduce(
      (sum, column, row) => sum + (column < 0 ? 0 : costs[row][column]),
      0,
    ),
  };
}
