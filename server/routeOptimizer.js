import { dijkstra } from './algorithms.js';

const distance = (from, to) => (from === to ? 0 : (dijkstra(from, to)?.distance ?? Infinity));

const routeCost = (start, tasks) => {
  let total = 0;
  let from = start;
  for (const task of tasks) {
    const leg = distance(from, task.area);
    if (!Number.isFinite(leg)) return Infinity;
    total += leg;
    from = task.area;
  }
  return total;
};

const preservesPickupOrder = tasks => {
  const picked = new Set(
    tasks.filter(task => task.type === 'dropoff' && task.pickupComplete).map(task => task.orderId),
  );
  for (const task of tasks) {
    if (task.type === 'pickup') picked.add(task.orderId);
    if (task.type === 'dropoff' && !picked.has(task.orderId)) return false;
  }
  return true;
};

export function optimizeDeliveryStops(startArea, stops) {
  const remaining = [...stops];
  const route = [];
  const picked = new Set(
    stops.filter(stop => stop.type === 'dropoff' && stop.pickupComplete).map(stop => stop.orderId),
  );
  let currentArea = startArea;

  while (remaining.length) {
    const eligible = remaining.filter(stop => stop.type !== 'dropoff' || picked.has(stop.orderId));
    if (!eligible.length)
      throw new Error('Every dropoff must have a pickup stop or be marked pickupComplete');
    eligible.sort((a, b) => distance(currentArea, a.area) - distance(currentArea, b.area));
    const next = eligible[0];
    route.push(next);
    remaining.splice(remaining.indexOf(next), 1);
    currentArea = next.area;
    if (next.type === 'pickup') picked.add(next.orderId);
  }

  let improved = true;
  while (improved) {
    improved = false;
    for (let i = 0; i < route.length - 1 && !improved; i++) {
      for (let j = i + 1; j < route.length; j++) {
        const candidate = [
          ...route.slice(0, i),
          ...route.slice(i, j + 1).reverse(),
          ...route.slice(j + 1),
        ];
        if (
          preservesPickupOrder(candidate) &&
          routeCost(startArea, candidate) < routeCost(startArea, route) - 1e-9
        ) {
          route.splice(0, route.length, ...candidate);
          improved = true;
          break;
        }
      }
    }
  }

  return { stops: route, distance: Math.round(routeCost(startArea, route) * 10) / 10 };
}
