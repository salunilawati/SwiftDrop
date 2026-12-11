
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
      for (let i = 0;;) {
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
  ['Jawalakhel', 'Koteshwor', 5.5]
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
    path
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
    out.push(
      compare(l[i], r[j]) <= 0
        ? l[i++]
        : r[j++]
    );
  }

  return out.concat(l.slice(i), r.slice(j));
}
