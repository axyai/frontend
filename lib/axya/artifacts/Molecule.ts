/* A small structural-formula engine for the chemistry artifact: SMILES and MOL (V2000) in, a 2D skeletal drawing out. No external service and no cheminformatics library. SMILES is parsed for the organic subset, bracket atoms, branches, ring closures, and bond symbols; stereo marks are read and ignored. Coordinates for SMILES come from a relaxation (bond length, 120 degree spacing) that is deterministic to the last digit on every engine, so a drawing rendered on the server matches the browser's; crowded or bridged molecules may overlap; MOL files carry their own coordinates and draw as given. */

export type MoleculeAtom = {
  element: string;
  aromatic: boolean;
  charge: number;
  /* Explicit hydrogens from a bracket atom, otherwise undefined. */
  hydrogens?: number;
  x: number;
  y: number;
};
export type MoleculeBond = { a: number; b: number; order: 1 | 2 | 3 | 1.5 };
export type Molecule = { atoms: MoleculeAtom[]; bonds: MoleculeBond[] };

const valences: Record<string, number> = { B: 3, C: 4, N: 3, O: 2, P: 3, S: 2, F: 1, Cl: 1, Br: 1, I: 1 };
const organic = new Set(["B", "C", "N", "O", "P", "S", "F", "Cl", "Br", "I"]);

function atom(element: string, aromatic = false, charge = 0, hydrogens?: number): MoleculeAtom {
  return { element, aromatic, charge, hydrogens, x: 0, y: 0 };
}

export function parseSmiles(input: string): Molecule | null {
  const atoms: MoleculeAtom[] = [];
  const bonds: MoleculeBond[] = [];
  const stack: number[] = [];
  const rings = new Map<number, { atom: number; order?: MoleculeBond["order"] }>();
  let previous = -1;
  let pending: MoleculeBond["order"] | undefined;
  const text = input.trim();
  if (!text) return null;
  const link = (from: number, to: number, order?: MoleculeBond["order"]) => {
    const aromatic = atoms[from].aromatic && atoms[to].aromatic;
    bonds.push({ a: from, b: to, order: order ?? (aromatic ? 1.5 : 1) });
  };
  const add = (next: MoleculeAtom) => {
    atoms.push(next);
    const index = atoms.length - 1;
    if (previous >= 0) link(previous, index, pending);
    pending = undefined;
    previous = index;
  };
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "[") {
      const end = text.indexOf("]", i);
      if (end < 0) return null;
      const body = text.slice(i + 1, end).replace(/^\d+/, "");
      const m = body.match(/^([A-Z][a-z]?|[a-z]{1,2})(@{1,2})?(?:H(\d?))?([+-]+\d*)?(?::\d+)?$/);
      if (!m) return null;
      const aromatic = /^[a-z]/.test(m[1]);
      const element = aromatic ? m[1][0].toUpperCase() + m[1].slice(1) : m[1];
      let charge = 0;
      if (m[4]) {
        const sign = m[4][0] === "-" ? -1 : 1;
        const digits = m[4].match(/\d+/);
        charge = sign * (digits ? Number(digits[0]) : m[4].length);
      }
      const hydrogens = body.includes("H") ? (m[3] ? Number(m[3]) : 1) : 0;
      add(atom(element, aromatic, charge, hydrogens));
      i = end + 1;
    } else if (c === "(") {
      if (previous < 0) return null;
      stack.push(previous);
      i += 1;
    } else if (c === ")") {
      const back = stack.pop();
      if (back === undefined) return null;
      previous = back;
      i += 1;
    } else if (c === "." ) {
      previous = -1;
      i += 1;
    } else if (c === "-" || c === "/" || c === "\\") {
      pending = 1;
      i += 1;
    } else if (c === "=") {
      pending = 2;
      i += 1;
    } else if (c === "#") {
      pending = 3;
      i += 1;
    } else if (c === ":") {
      pending = 1.5;
      i += 1;
    } else if (/\d/.test(c) || c === "%") {
      const label = c === "%" ? Number(text.slice(i + 1, i + 3)) : Number(c);
      i += c === "%" ? 3 : 1;
      if (previous < 0 || Number.isNaN(label)) return null;
      const open = rings.get(label);
      if (open) {
        link(open.atom, previous, pending ?? open.order);
        pending = undefined;
        rings.delete(label);
      } else {
        rings.set(label, { atom: previous, order: pending });
        pending = undefined;
      }
    } else {
      const two = text.slice(i, i + 2);
      if (two === "Cl" || two === "Br") {
        add(atom(two));
        i += 2;
      } else if (organic.has(c)) {
        add(atom(c));
        i += 1;
      } else if (/[bcnops]/.test(c)) {
        add(atom(c.toUpperCase(), true));
        i += 1;
      } else if (c === "*") {
        add(atom("*"));
        i += 1;
      } else return null;
    }
  }
  if (atoms.length === 0 || stack.length > 0 || rings.size > 0) return null;
  layout({ atoms, bonds });
  return { atoms, bonds };
}

/* The turns a branch point spreads its children by, as the cosine and sine of each angle written out as numbers: two children at ±56.25°, three at 0 and ±85.71°, four at ±34.62° and ±103.85°. Literals, because Math.cos and Math.sin may differ in their last digit between the server's engine and the browser's, which would make the server-rendered drawing differ from the browser's. */
const SIN_60 = 0.8660254037844386;
const spreads: Record<number, [number, number][]> = {
  2: [
    [0.5555702330196023, -0.8314696123025452],
    [0.5555702330196023, 0.8314696123025452],
  ],
  3: [
    [0.07473009358642439, -0.9972037971811801],
    [1, 0],
    [0.07473009358642439, 0.9972037971811801],
  ],
  4: [
    [-0.2393156642875577, -0.970941817426052],
    [0.8229838658936565, -0.5680647467311557],
    [0.8229838658936565, 0.5680647467311557],
    [-0.2393156642875577, 0.970941817426052],
  ],
};

/* The length of (dx, dy) with only a square root, which every engine rounds correctly, unlike Math.hypot. */
const length = (dx: number, dy: number) => Math.sqrt(dx * dx + dy * dy);

/* Regular polygons for rings of 3 to 8 atoms with a side of 1: the cosine and sine of the turn between neighbouring vertices (2π/n), the apothem, and the circumradius, written out for the reason above. */
const polygons: Record<number, { cos: number; sin: number; apothem: number; radius: number }> = {
  3: { cos: -0.4999999999999998, sin: 0.8660254037844387, apothem: 0.288675134594813, radius: 0.5773502691896258 },
  4: { cos: 0, sin: 1, apothem: 0.5000000000000001, radius: 0.7071067811865476 },
  5: { cos: 0.30901699437494745, sin: 0.9510565162951535, apothem: 0.6881909602355868, radius: 0.8506508083520399 },
  6: { cos: 0.5000000000000001, sin: 0.8660254037844386, apothem: 0.8660254037844387, radius: 1.0000000000000002 },
  7: { cos: 0.6234898018587336, sin: 0.7818314824680298, apothem: 1.0382606982861684, radius: 1.1523824354812433 },
  8: { cos: 0.7071067811865476, sin: 0.7071067811865475, apothem: 1.2071067811865475, radius: 1.3065629648763766 },
};
/* Two substituents on a ring atom, ±30° either side of the outward direction. */
const COS_30 = 0.8660254037844387;

const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/* The rings a chemist draws: a cycle basis from a spanning tree (each bond outside the tree closes one cycle), then shortened by replacing a cycle with its symmetric difference with another whenever that is a smaller single cycle, so naphthalene gives two six-membered rings rather than a six and a ten. Each ring is its atoms in order round it. */
function ringsOf(count: number, adjacent: number[][]): number[][] {
  const parent = new Array<number>(count).fill(-1);
  const depth = new Array<number>(count).fill(-1);
  const cycles: Set<string>[] = [];
  const seen = new Set<string>();
  for (let root = 0; root < count; root += 1) {
    if (depth[root] >= 0) continue;
    depth[root] = 0;
    const stack = [root];
    while (stack.length) {
      const a = stack.pop()!;
      for (const b of adjacent[a]) {
        if (b === parent[a] || parent[b] === a) continue;
        if (depth[b] < 0) {
          depth[b] = depth[a] + 1;
          parent[b] = a;
          stack.push(b);
          continue;
        }
        const key = edgeKey(a, b);
        if (seen.has(key)) continue;
        seen.add(key);
        const edges = new Set([key]);
        let x = a;
        let y = b;
        while (x !== y) {
          if (depth[x] >= depth[y]) {
            edges.add(edgeKey(x, parent[x]));
            x = parent[x];
          } else {
            edges.add(edgeKey(y, parent[y]));
            y = parent[y];
          }
        }
        cycles.push(edges);
      }
    }
  }
  const single = (edges: Set<string>) => {
    const degree = new Map<number, number>();
    for (const key of edges) for (const atom of key.split("-").map(Number)) degree.set(atom, (degree.get(atom) ?? 0) + 1);
    return [...degree.values()].every((d) => d === 2) && orderRing(edges).length === degree.size;
  };
  for (let round = 0, changed = true; changed && round < 8; round += 1) {
    changed = false;
    for (let i = 0; i < cycles.length; i += 1)
      for (let j = 0; j < cycles.length; j += 1) {
        if (i === j || ![...cycles[i]].some((key) => cycles[j].has(key))) continue;
        const difference = new Set([...cycles[i], ...cycles[j]].filter((key) => !(cycles[i].has(key) && cycles[j].has(key))));
        if (difference.size < cycles[i].size && single(difference)) {
          cycles[i] = difference;
          changed = true;
        }
      }
  }
  return cycles.map(orderRing).sort((a, b) => a.length - b.length || a[0] - b[0]);
}

/* A cycle's atoms in order round it, from its lowest-numbered atom. */
function orderRing(edges: Set<string>): number[] {
  const next = new Map<number, number[]>();
  for (const key of edges) {
    const [a, b] = key.split("-").map(Number);
    next.set(a, [...(next.get(a) ?? []), b]);
    next.set(b, [...(next.get(b) ?? []), a]);
  }
  const start = Math.min(...next.keys());
  const order = [start];
  let previous = -1;
  let current = start;
  for (let guard = 0; guard < edges.size; guard += 1) {
    const step = (next.get(current) ?? []).find((atom) => atom !== previous && (atom !== start || order.length === edges.size));
    if (step === undefined || step === start) break;
    order.push(step);
    previous = current;
    current = step;
  }
  return order;
}

/* Lays a molecule out in two dimensions. Rings of up to eight atoms are regular polygons: the first one placed whole, a fused ring on the free side of the edge it shares, a ring reached through one atom outward from it. Chains leave each placed atom away from its placed neighbours, zigzagging 60 degrees either way, with branches spread evenly. A molecule without rings is then relaxed by springs on bonds (length 1) and on atoms two bonds apart (length root 3, the 120 degree angle), with a soft push between everything else; one with rings only has atoms that came too close pushed apart, which keeps its polygons regular. Deterministic to the last digit: only arithmetic and square roots, which IEEE 754 fixes exactly, so the server and the browser compute the same coordinates. */
function layout(molecule: Molecule) {
  const { atoms, bonds } = molecule;
  const count = atoms.length;
  const adjacent: number[][] = atoms.map(() => []);
  for (const bond of bonds) {
    adjacent[bond.a].push(bond.b);
    adjacent[bond.b].push(bond.a);
  }
  const rings = ringsOf(count, adjacent).filter((ring) => ring.length >= 3 && ring.length <= 8);
  const placed = new Array<boolean>(count).fill(false);
  const turn = new Array<number>(count).fill(1);
  const ringPlaced = rings.map(() => false);
  const put = (atom: number, x: number, y: number) => {
    atoms[atom].x = x;
    atoms[atom].y = y;
    placed[atom] = true;
  };
  /* The unit direction pointing away from an atom's placed neighbours. */
  const away = (atom: number): [number, number] => {
    let dx = 0;
    let dy = 0;
    for (const other of adjacent[atom]) {
      if (!placed[other] || other === atom) continue;
      const ux = atoms[atom].x - atoms[other].x;
      const uy = atoms[atom].y - atoms[other].y;
      const d = length(ux, uy) || 1;
      dx += ux / d;
      dy += uy / d;
    }
    const d = length(dx, dy);
    if (d < 1e-6) {
      const other = adjacent[atom].find((entry) => placed[entry]);
      if (other === undefined) return [1, 0];
      const ux = atoms[atom].x - atoms[other].x;
      const uy = atoms[atom].y - atoms[other].y;
      const e = length(ux, uy) || 1;
      return [-uy / e, ux / e];
    }
    return [dx / d, dy / d];
  };
  /* Walks a ring's polygon round its centre from vertex `from`, turning `sign` times 2π/n per step, placing the atoms not yet placed. */
  const walk = (ring: number[], from: number, cx: number, cy: number, sign: number) => {
    const shape = polygons[ring.length];
    let vx = atoms[ring[from]].x - cx;
    let vy = atoms[ring[from]].y - cy;
    for (let k = 1; k < ring.length; k += 1) {
      const nx = vx * shape.cos - vy * shape.sin * sign;
      const ny = vx * shape.sin * sign + vy * shape.cos;
      vx = nx;
      vy = ny;
      const atom = ring[(from + k) % ring.length];
      if (!placed[atom]) put(atom, cx + vx, cy + vy);
    }
  };
  const placeRing = (index: number): boolean => {
    const ring = rings[index];
    const n = ring.length;
    const shape = polygons[n];
    for (let i = 0; i < n; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      if (!placed[a] || !placed[b]) continue;
      /* A fused ring: its centre is off the shared edge on the side away from the atoms already round it. */
      const ex = atoms[b].x - atoms[a].x;
      const ey = atoms[b].y - atoms[a].y;
      const e = length(ex, ey) || 1;
      let px = -ey / e;
      let py = ex / e;
      const mx = (atoms[a].x + atoms[b].x) / 2;
      const my = (atoms[a].y + atoms[b].y) / 2;
      let sx = 0;
      let sy = 0;
      for (const atom of [a, b])
        for (const other of adjacent[atom])
          if (placed[other] && other !== a && other !== b) {
            sx += atoms[other].x - mx;
            sy += atoms[other].y - my;
          }
      if (px * sx + py * sy > 0) {
        px = -px;
        py = -py;
      }
      const cx = mx + px * shape.apothem;
      const cy = my + py * shape.apothem;
      const cross = (atoms[a].x - cx) * (atoms[b].y - cy) - (atoms[a].y - cy) * (atoms[b].x - cx);
      walk(ring, (i + 1) % n, cx, cy, cross >= 0 ? 1 : -1);
      return true;
    }
    const at = ring.findIndex((atom) => placed[atom]);
    if (at < 0) return false;
    /* A ring reached through one atom: its centre lies outward from that atom. */
    const [dx, dy] = away(ring[at]);
    walk(ring, at, atoms[ring[at]].x + dx * shape.radius, atoms[ring[at]].y + dy * shape.radius, 1);
    return true;
  };
  const placeChildren = (atom: number) => {
    const children = adjacent[atom].filter((other) => !placed[other]).slice(0, 4);
    if (children.length === 0) return false;
    const parents = adjacent[atom].filter((other) => placed[other]);
    let [dx, dy] = parents.length ? away(atom) : [1, 0];
    if (parents.length === 1 && children.length === 1) {
      /* A chain zigzags: the bond out turns 60 degrees from the bond in, alternately each way. */
      const sin = turn[atom] * SIN_60;
      [dx, dy] = [dx * 0.5 - dy * sin, dx * sin + dy * 0.5];
    }
    const turns: [number, number][] = children.length === 1 ? [[1, 0]] : parents.length >= 2 && children.length === 2 ? [[COS_30, -0.5], [COS_30, 0.5]] : spreads[children.length];
    children.forEach((child, position) => {
      const [cos, sin] = turns[position];
      put(child, atoms[atom].x + dx * cos - dy * sin, atoms[atom].y + dx * sin + dy * cos);
      turn[child] = -turn[atom];
    });
    return true;
  };
  let offset = 0;
  for (let start = 0; start < count; start += 1) {
    if (placed[start]) continue;
    const first = rings.findIndex((ring) => ring.includes(start));
    if (first >= 0) {
      const ring = rings[first];
      const shape = polygons[ring.length];
      put(ring[0], offset, 0);
      walk(ring, 0, offset + shape.radius, 0, 1);
      ringPlaced[first] = true;
    } else put(start, offset, 0);
    for (let guard = 0; guard < count * 4; guard += 1) {
      const ring = rings.findIndex((entry, index) => !ringPlaced[index] && entry.some((atom) => placed[atom]));
      if (ring >= 0) {
        ringPlaced[ring] = placeRing(ring);
        if (rings[ring].every((atom) => placed[atom])) ringPlaced[ring] = true;
        continue;
      }
      const from = atoms.findIndex((_, index) => placed[index] && adjacent[index].some((other) => !placed[other]));
      if (from < 0) break;
      placeChildren(from);
    }
    offset = Math.max(...atoms.filter((_, index) => placed[index]).map((entry) => entry.x)) + 3;
  }
  const near = new Set<string>(bonds.map((bond) => edgeKey(bond.a, bond.b)));
  const push = (a: number, b: number, rest: number, gain: number, force: { x: number; y: number }[]) => {
    const dx = atoms[b].x - atoms[a].x;
    const dy = atoms[b].y - atoms[a].y;
    const d = length(dx, dy) || 0.01;
    if (d > rest) return;
    const amount = (rest - d) * gain;
    force[a].x -= (dx / d) * amount;
    force[a].y -= (dy / d) * amount;
    force[b].x += (dx / d) * amount;
    force[b].y += (dy / d) * amount;
  };
  if (rings.length) {
    for (let step = 0; step < 60; step += 1) {
      const force = atoms.map(() => ({ x: 0, y: 0 }));
      for (let a = 0; a < count; a += 1) for (let b = a + 1; b < count; b += 1) if (!near.has(edgeKey(a, b))) push(a, b, 0.8, 0.3, force);
      atoms.forEach((entry, index) => {
        entry.x += force[index].x;
        entry.y += force[index].y;
      });
    }
    return;
  }
  const pairs: [number, number, number][] = bonds.map((bond) => [bond.a, bond.b, 1]);
  atoms.forEach((_, middle) => {
    const around = adjacent[middle];
    for (let p = 0; p < around.length; p += 1)
      for (let q = p + 1; q < around.length; q += 1) {
        const key = edgeKey(around[p], around[q]);
        if (near.has(key)) continue;
        near.add(key);
        pairs.push([around[p], around[q], Math.sqrt(3)]);
      }
  });
  for (let step = 0; step < 400; step += 1) {
    const force = atoms.map(() => ({ x: 0, y: 0 }));
    for (const [a, b, rest] of pairs) {
      const dx = atoms[b].x - atoms[a].x;
      const dy = atoms[b].y - atoms[a].y;
      const d = length(dx, dy) || 0.01;
      const pull = (d - rest) * 0.25;
      force[a].x += (dx / d) * pull;
      force[a].y += (dy / d) * pull;
      force[b].x -= (dx / d) * pull;
      force[b].y -= (dy / d) * pull;
    }
    for (let a = 0; a < count; a += 1) for (let b = a + 1; b < count; b += 1) if (!near.has(edgeKey(a, b))) push(a, b, 1.8, 0.15, force);
    atoms.forEach((entry, index) => {
      entry.x += force[index].x;
      entry.y += force[index].y;
    });
  }
}

export function parseMol(input: string): Molecule | null {
  const lines = input.replace(/\r/g, "").split("\n");
  if (lines.length < 5) return null;
  const counts = lines[3];
  const atomCount = Number(counts.slice(0, 3));
  const bondCount = Number(counts.slice(3, 6));
  if (!Number.isInteger(atomCount) || !Number.isInteger(bondCount) || atomCount < 1) return null;
  const atoms: MoleculeAtom[] = [];
  for (let n = 0; n < atomCount; n += 1) {
    const line = lines[4 + n];
    if (!line) return null;
    const x = Number(line.slice(0, 10));
    const y = Number(line.slice(10, 20));
    const symbol = line.slice(31, 34).trim();
    if (Number.isNaN(x) || Number.isNaN(y) || !symbol) return null;
    const next = atom(symbol);
    next.x = x;
    next.y = -y;
    atoms.push(next);
  }
  const bonds: MoleculeBond[] = [];
  for (let n = 0; n < bondCount; n += 1) {
    const line = lines[4 + atomCount + n];
    if (!line) return null;
    const a = Number(line.slice(0, 3)) - 1;
    const b = Number(line.slice(3, 6)) - 1;
    const type = Number(line.slice(6, 9));
    if (!atoms[a] || !atoms[b]) return null;
    bonds.push({ a, b, order: type === 2 ? 2 : type === 3 ? 3 : type === 4 ? 1.5 : 1 });
  }
  for (const line of lines.slice(4 + atomCount + bondCount)) {
    if (line.startsWith("M  CHG")) {
      const parts = line.trim().split(/\s+/).slice(3);
      for (let n = 0; n + 1 < parts.length; n += 2) {
        const target = atoms[Number(parts[n]) - 1];
        if (target) target.charge = Number(parts[n + 1]);
      }
    }
  }
  return { atoms, bonds };
}

/* Implicit hydrogens a label should show: the atom's usual valence less its bonds, never below zero. Bracket atoms state theirs. */
export function hydrogenCount(molecule: Molecule, index: number) {
  const entry = molecule.atoms[index];
  if (entry.hydrogens !== undefined) return entry.hydrogens;
  const valence = valences[entry.element];
  if (valence === undefined) return 0;
  const used = molecule.bonds.reduce((sum, bond) => (bond.a === index || bond.b === index ? sum + (bond.order) : sum), 0);
  return Math.max(0, Math.round(valence + entry.charge - used));
}

/* The drawing: atoms and bonds scaled to a bond length of 38 and centred in a box of padding 28. */
export type MoleculeDrawing = {
  width: number;
  height: number;
  atoms: { x: number; y: number; label: string | null; hydrogens: number; charge: number; element: string }[];
  bonds: { x1: number; y1: number; x2: number; y2: number; order: MoleculeBond["order"]; inner: { x: number; y: number } | null; a: number; b: number }[];
};

export function drawMolecule(molecule: Molecule): MoleculeDrawing {
  const unit = 38;
  const pad = 28;
  const lengths = molecule.bonds.map((bond) => length(molecule.atoms[bond.a].x - molecule.atoms[bond.b].x, molecule.atoms[bond.a].y - molecule.atoms[bond.b].y));
  const mean = lengths.length ? lengths.reduce((a, b) => a + b, 0) / lengths.length : 1;
  const scale = unit / (mean || 1);
  const minX = Math.min(...molecule.atoms.map((entry) => entry.x));
  const minY = Math.min(...molecule.atoms.map((entry) => entry.y));
  const maxX = Math.max(...molecule.atoms.map((entry) => entry.x));
  const maxY = Math.max(...molecule.atoms.map((entry) => entry.y));
  const point = (entry: MoleculeAtom) => ({ x: (entry.x - minX) * scale + pad, y: (entry.y - minY) * scale + pad });
  const neighbors = molecule.atoms.map(() => [] as number[]);
  for (const bond of molecule.bonds) {
    neighbors[bond.a].push(bond.b);
    neighbors[bond.b].push(bond.a);
  }
  const atoms = molecule.atoms.map((entry, index) => {
    const p = point(entry);
    const hydrogens = hydrogenCount(molecule, index);
    const plain = entry.element === "C" && entry.charge === 0 && neighbors[index].length > 0;
    return { ...p, label: plain ? null : entry.element, hydrogens: plain ? 0 : hydrogens, charge: entry.charge, element: entry.element };
  });
  const bonds = molecule.bonds.map((bond) => {
    const a = atoms[bond.a];
    const b = atoms[bond.b];
    const others = [...neighbors[bond.a].filter((n) => n !== bond.b), ...neighbors[bond.b].filter((n) => n !== bond.a)];
    let inner: { x: number; y: number } | null = null;
    if (others.length && bond.order !== 1 && bond.order !== 3) {
      const cx = others.reduce((sum, n) => sum + atoms[n].x, 0) / others.length;
      const cy = others.reduce((sum, n) => sum + atoms[n].y, 0) / others.length;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = length(dx, dy) || 1;
      const nx = -dy / d;
      const ny = dx / d;
      const side = (cx - (a.x + b.x) / 2) * nx + (cy - (a.y + b.y) / 2) * ny >= 0 ? 1 : -1;
      inner = { x: nx * side, y: ny * side };
    }
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, order: bond.order, inner, a: bond.a, b: bond.b };
  });
  return { width: (maxX - minX) * scale + pad * 2, height: (maxY - minY) * scale + pad * 2, atoms, bonds };
}

/* The molecular formula in Hill order (C, H, then alphabetical), counting implicit hydrogens. */
export function formulaOf(molecule: Molecule) {
  const counts = new Map<string, number>();
  molecule.atoms.forEach((entry, index) => {
    counts.set(entry.element, (counts.get(entry.element) ?? 0) + 1);
    const h = hydrogenCount(molecule, index);
    if (h) counts.set("H", (counts.get("H") ?? 0) + h);
  });
  const order = [...counts.keys()].sort((a, b) => {
    const rank = (el: string) => (el === "C" ? 0 : el === "H" ? 1 : 2);
    return rank(a) - rank(b) || a.localeCompare(b);
  });
  return order.map((el) => `${el}${counts.get(el)! > 1 ? counts.get(el) : ""}`).join("");
}
