
function weightedOdds(cells, clues, incoming) {
  const n = cells.length;
  const m = clues.length;
  const stride = n + 1;
  const left = new Float64Array((m + 1) * stride);
  const right = new Float64Array((m + 1) * stride);
  const emptyWeight = new Float64Array(n);
  const filledProduct = new Float64Array(stride);
  const white = new Uint16Array(stride);
  filledProduct[0] = 1;
  for (let x = 0; x < n; x++) {
    const chance = 1 / (1 + Math.exp(-incoming[x]));
    emptyWeight[x] = cells[x] === 2 ? 0 : cells[x] === 1 ? 1 : 1 - chance;
    filledProduct[x + 1] = filledProduct[x] * (cells[x] ? 1 : chance);
    white[x + 1] = white[x] + (cells[x] === 1);
  }
  left[0] = 1;
  for (let k = 0; k <= m; k++) {
    const base = k * stride;
    const run = clues[k - 1];
    for (let p = 1; p <= n; p++) {
      const start = p - run;
      let ways = emptyWeight[p - 1] * left[base + p - 1];
      if (k && start >= 0 && white[p] === white[start]) {
        const before = k === 1 ? left[start] :
          start ? emptyWeight[start - 1] * left[base - stride + start - 1] : 0;
        ways += before * (filledProduct[p] / filledProduct[start]);
      }
      left[base + p] = ways;
    }
  }
  right[m * stride + n] = 1;
  for (let k = m; k >= 0; k--) {
    const base = k * stride;
    const run = clues[k];
    for (let p = n - 1; p >= 0; p--) {
      const end = p + run;
      let ways = emptyWeight[p] * right[base + p + 1];
      if (k < m && end <= n && white[end] === white[p]) {
        const after = k === m - 1 ? right[base + stride + end] :
          end < n ? emptyWeight[end] * right[base + stride + end + 1] : 0;
        ways += after * (filledProduct[end] / filledProduct[p]);
      }
      right[base + p] = ways;
    }
  }

  const odds = new Float64Array(n);
  const total = left[m * stride + n];
  for (let p = 0; p < n; p++) {
    if (cells[p]) continue;
    let empty = 0;
    for (let k = 0; k <= m; k++) {
      const base = k * stride;
      empty += left[base + p] * right[base + p + 1] * emptyWeight[p];
    }
    const chance = Math.max(1e-10, Math.min(1 - 1e-10, empty / total));
    odds[p] = Math.log((1 - chance) / chance) - incoming[p];
  }
  return odds;
}function lineCounts(cells, clues) {
  const n = cells.length;
  const m = clues.length;
  const stride = n + 1;
  const left = new Float64Array((m + 1) * stride);
  const right = new Float64Array((m + 1) * stride);
  const white = new Uint16Array(stride);
  for (let x = 0; x < n; x++) white[x + 1] = white[x] + (cells[x] === 1);

  // left[k,p] counts arrangements of the first k runs in cells [0,p).
  left[0] = 1;
  for (let k = 0; k <= m; k++) {
    const base = k * stride;
    const run = clues[k - 1];
    for (let p = 1; p <= n; p++) {
      const start = p - run;
      let ways = cells[p - 1] !== 2 ? left[base + p - 1] : 0;
      if (k && start >= 0 && white[p] === white[start]) {
        if (k === 1) ways += left[start];
        else if (start && cells[start - 1] !== 2) ways += left[base - stride + start - 1];
      }
      left[base + p] = ways;
    }
  }

  const total = left[m * stride + n];
  if (!total) return null;

  // right[k,p] counts arrangements of runs k onward in cells [p,n).
  right[m * stride + n] = 1;
  for (let k = m; k >= 0; k--) {
    const base = k * stride;
    const run = clues[k];
    for (let p = n - 1; p >= 0; p--) {
      const end = p + run;
      let ways = cells[p] !== 2 ? right[base + p + 1] : 0;
      if (k < m && end <= n && white[end] === white[p]) {
        if (k === m - 1) ways += right[base + stride + end];
        else if (end < n && cells[end] !== 2) ways += right[base + stride + end + 1];
      }
      right[base + p] = ways;
    }
  }

  const empty = new Float64Array(n);
  const filled = new Float64Array(n);
  // Each arrangement starts and ends at most one run at any boundary.
  // Through length 70 there are at most C(51,20) arrangements, so the
  // boundary updates and prefix sums are exact in Float64.
  const useDifferences = n <= 70 && clues.every(run => Number.isInteger(run) && run > 0);
  for (let k = 0; k <= m; k++) {
    const base = k * stride;
    for (let x = 0; x < n; x++) {
      if (cells[x] !== 2) empty[x] += left[base + x] * right[base + x + 1];
    }
    if (k === m) break;
    const run = clues[k];
    for (let start = 0; start + run <= n; start++) {
      const end = start + run;
      if (white[end] !== white[start]) continue;
      const before = k === 0 ? left[start] :
        start && cells[start - 1] !== 2 ? left[base + start - 1] : 0;
      const after = k === m - 1 ? right[base + stride + end] :
        end < n && cells[end] !== 2 ? right[base + stride + end + 1] : 0;
      const ways = before * after;
      if (!ways) continue;
      if (useDifferences) {
        filled[start] += ways;
        if (end < n) filled[end] -= ways;
      } else {
        for (let x = start; x < end; x++) filled[x] += ways;
      }
    }
  }
  if (useDifferences) {
    for (let x = 1; x < n; x++) filled[x] += filled[x - 1];
  }
  return { empty, filled };
}

export function solveNonogram(rows, columns, { workLimit = 35000, probeCount = 5, seed = 0, step = 12, bpWeight = 1, noise = 0, useWeights = true } = {}) {
  const height = rows.length;
  const width = columns.length;
  const clues = [...rows, ...columns];
  const lines = clues.map((_, id) => id < height
    ? Array.from({ length: width }, (_, x) => id * width + x)
    : Array.from({ length: height }, (_, y) => y * width + id - height));
  const cellLines = Array.from({ length: width * height }, (_, cell) =>
    [Math.floor(cell / width), height + cell % width]);
  const initial = {
    grid: new Uint8Array(width * height),
    marginals: new Array(lines.length)
  };
  let remaining = workLimit;
  function bias(cell, pass) {
    let value = Math.imul(cell ^ Math.imul(seed, 1597334677), 0x45d9f3b) ^ Math.imul(pass + 1, 1181783497);
    value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
    return ((value ^ (value >>> 16)) >>> 0) / 4294967296 - 0.5;
  }
  const caches = lines.map(() => new Map());
  const digits = ['?', '.', '#'];
  const exhausted = Symbol('work limit');

  function propagate(state, seeds) {
    const pending = new Uint8Array(lines.length);
    const queue = [];
    function add(id) {
      if (!pending[id]) {
        pending[id] = 1;
        queue.push(id);
      }
    }
    seeds.forEach(add);
    for (let head = 0; head < queue.length; head++) {
      if (remaining-- <= 0) throw exhausted;
      const id = queue[head];
      pending[id] = 0;
      const indices = lines[id];
      const values = Uint8Array.from(indices, cell => state.grid[cell]);
      const key = Array.from(values, value => digits[value]).join('');
      const cache = caches[id];
      let counts = cache.get(key);
      if (counts === undefined) {
        counts = lineCounts(values, clues[id]);
        if (cache.size === 96) cache.delete(cache.keys().next().value);
        cache.set(key, counts);
      }
      if (!counts) return false;
      state.marginals[id] = counts;
      for (let i = 0; i < indices.length; i++) {
        if (values[i]) continue;
        const cell = indices[i];
        const { empty, filled } = counts;
        if (empty[i] && filled[i]) continue;
        state.grid[cell] = empty[i] ? 1 : 2;
        const [row, column] = cellLines[cell];
        add(id === row ? column : row);
      }
    }
    return true;
  }

  function inferPreferences(grid, rounds) {
    const outgoing = [new Float64Array(grid.length), new Float64Array(grid.length)];
    if (seed) {
      for (let cell = 0; cell < grid.length; cell++) {
        if (!grid[cell]) outgoing[1][cell] = 0.9 * bias(cell, 0);
      }
    }
    for (let round = 0; round < rounds; round++) {
      for (let id = 0; id < lines.length; id++) {
        const indices = lines[id];
        const values = Uint8Array.from(indices, cell => grid[cell]);
        if (!values.includes(0)) continue;
        if (remaining-- <= 0) throw exhausted;
        const axis = id < height ? 0 : 1;
        const incoming = Float64Array.from(indices, cell => outgoing[1 - axis][cell]);
        const odds = weightedOdds(values, clues[id], incoming);
        for (let p = 0; p < indices.length; p++) {
          const cell = indices[p];
          const next = Math.max(-6, Math.min(6, odds[p]));
          outgoing[axis][cell] = Number.isFinite(next)
            ? outgoing[axis][cell] * 0.55 + next * 0.45 : 0;
        }
      }
    }
    return outgoing[0].map((value, cell) => value + outgoing[1][cell]);
  }

  function choose(state, limit, preferences) {
    const ranked = [];
    for (let cell = 0; cell < state.grid.length; cell++) {
      if (state.grid[cell]) continue;
      const [row, column] = cellLines[cell];
      const x = cell % width;
      const y = row;
      const horizontal = state.marginals[row];
      const vertical = state.marginals[column];
      const rowOdds = Math.log(horizontal.filled[x] / horizontal.empty[x]);
      const columnOdds = Math.log(vertical.filled[y] / vertical.empty[y]);
      const odds = preferences ? 0.25 * (rowOdds + columnOdds) + bpWeight * preferences[cell] + noise * bias(cell, 1) : rowOdds + columnOdds;
      const tension = Math.abs(rowOdds - columnOdds) * (useWeights ? 0.15 : 0.2);
      const rank = Math.abs(odds) + tension + noise * bias(cell, 2);
      let index = ranked.length;
      while (index > 0 && ranked[index - 1].rank < rank) index--;
      if (index < limit) {
        ranked.splice(index, 0, { cell, first: odds >= 0 ? 2 : 1, rank });
        if (ranked.length > limit) ranked.pop();
      }
    }
    return ranked;
  }

  function branch(state, cell, value) {
    const next = { grid: state.grid.slice(), marginals: state.marginals.slice() };
    next.grid[cell] = value;
    return propagate(next, cellLines[cell]) ? next : null;
  }

  function search(state, depth, preferences) {
    if (useWeights && width * height >= 350 && (depth === 0 || depth % step === 0)) {
      preferences = inferPreferences(state.grid, depth === 0 ? 12 : 6);
    }
    while (true) {
      const probes = depth < 5 ? Math.max(1, probeCount) : depth % 5 === 0 ? 2 : 1;
      const candidates = choose(state, probes, preferences);
      if (!candidates.length) return state.grid;
      let preferred = null;
      let restart = false;
      for (const { cell, first } of candidates) {
        const a = branch(state, cell, first);
        const b = branch(state, cell, 3 - first);
        if (!a && !b) return null;
        if (!a || !b) {
          state = a || b;
          restart = true;
          break;
        }
        const changed = new Set();
        let impact = 0;
        for (const { grid } of [a, b]) if (!grid.includes(0)) return grid;
        for (let i = 0; i < state.grid.length; i++) {
          if (state.grid[i]) continue;
          impact += Number(Boolean(a.grid[i])) + Number(Boolean(b.grid[i]));
          if (a.grid[i] && a.grid[i] === b.grid[i]) {
            state.grid[i] = a.grid[i];
            cellLines[i].forEach(id => changed.add(id));
          }
        }
        if (changed.size) {
          if (!propagate(state, [...changed])) return null;
          restart = true;
          break;
        }
        if (!preferred || impact > preferred.impact) preferred = { a, b, impact };
      }
      if (restart) continue;
      return search(preferred.a, depth + 1, preferences) || search(preferred.b, depth + 1, preferences);
    }
  }

  try {
    if (!propagate(initial, lines.map((_, id) => id))) return null;
    const result = search(initial, 0);
    return result && Array.from({ length: height }, (_, y) =>
      Array.from(result.subarray(y * width, (y + 1) * width), value => value === 2 ? 1 : 0));
  } catch (error) {
    if (error === exhausted) return null;
    throw error;
  }
}
