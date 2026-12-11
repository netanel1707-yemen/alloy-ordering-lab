"""
General lattices for the alloy model: neighbour tables (3 shells) and sublattices.

Supported:  2D  'square', 'triangular'
            3D  'sc', 'bcc', 'fcc'     (conventional cubic cell, L cells per side)

For every lattice we build
    nbr[s]   : int32 array (N, z_s), indices of the s-th shell neighbours (s = 0,1,2)
    sub      : int8 array (N,), sublattice index of every site
    nsub     : number of sublattices used for the order parameter
    pos      : float array (N, d), Cartesian positions (for 3D/2D drawing)

Sublattices (chosen so that the ordered structures of interest are
"one species per sublattice" patterns):
    square      2  checkerboard (x+y)%2                -> c(2x2), B2 analogue
    triangular  3  (i-j)%3   (needs L % 3 == 0)        -> sqrt3 x sqrt3 at 1/3 filling
    sc          2  (x+y+z)%2                           -> NaCl-type
    bcc         2  corner / body-centre                -> B2 (CuZn)
    fcc         4  the 4 simple-cubic sublattices      -> L1_2 (Cu3Au), L1_0 (CuAu)
"""
import itertools
import numpy as np

# ---------------------------------------------------------------- definitions
# Cubic lattices in "doubled" integer coordinates (cell edge = 2).
_CUBIC_BASIS = {
    "sc":  [(0, 0, 0)],
    "bcc": [(0, 0, 0), (1, 1, 1)],
    "fcc": [(0, 0, 0), (1, 1, 0), (1, 0, 1), (0, 1, 1)],
}
EXPECTED_Z = {                       # coordination numbers of shells 1,2,3
    "square": (4, 4, 4), "triangular": (6, 6, 6),
    "sc": (6, 12, 8), "bcc": (8, 6, 12), "fcc": (12, 6, 24),
}
DIM = {"square": 2, "triangular": 2, "sc": 3, "bcc": 3, "fcc": 3}


class Lattice:
    def __init__(self, kind, L):
        self.kind, self.L, self.dim = kind, L, DIM[kind]
        if kind == "square":
            self._build_2d(L, metric=lambda i, j: i * i + j * j,
                           to_xy=lambda i, j: (i, j),
                           sub_of=lambda i, j: (i + j) % 2, nsub=2)
        elif kind == "triangular":
            if L % 3:
                raise ValueError("triangular lattice needs L divisible by 3")
            self._build_2d(L, metric=lambda i, j: i * i + j * j + i * j,
                           to_xy=lambda i, j: (i + 0.5 * j, np.sqrt(3) / 2 * j),
                           sub_of=lambda i, j: (i - j) % 3, nsub=3)
        else:
            self._build_cubic(kind, L)
        self.N = len(self.sub)
        self.z = tuple(a.shape[1] for a in self.nbr)
        assert self.z == EXPECTED_Z[kind], (kind, self.z)

    # -- 2D Bravais lattices with integer coordinates (i, j)
    def _build_2d(self, L, metric, to_xy, sub_of, nsub):
        vecs = [(i, j) for i in range(-3, 4) for j in range(-3, 4) if (i, j) != (0, 0)]
        shells = sorted({metric(*v) for v in vecs})[:3]
        idx = lambda i, j: (i % L) * L + (j % L)
        self.nbr = []
        for d2 in shells:
            dv = [v for v in vecs if metric(*v) == d2]
            t = np.empty((L * L, len(dv)), dtype=np.int32)
            for i in range(L):
                for j in range(L):
                    t[idx(i, j)] = [idx(i + a, j + b) for a, b in dv]
            self.nbr.append(t)
        self.sub = np.array([sub_of(i, j) for i in range(L) for j in range(L)], dtype=np.int8)
        self.nsub = nsub
        self.pos = np.array([to_xy(i, j) for i in range(L) for j in range(L)], dtype=float)

    # -- cubic lattices with a basis
    def _build_cubic(self, kind, L):
        basis = _CUBIC_BASIS[kind]
        nb = len(basis)
        bset = {b: k for k, b in enumerate(basis)}
        n2 = 2 * L                                       # period in doubled coords

        def index(p):
            p = tuple(c % n2 for c in p)
            b = bset[tuple(c % 2 for c in p)]
            cx, cy, cz = (c // 2 for c in p)
            return ((cx * L + cy) * L + cz) * nb + b

        # lattice vectors = displacements from the origin site to any lattice site
        vecs = [v for v in itertools.product(range(-4, 5), repeat=3)
                if v != (0, 0, 0) and tuple(c % 2 for c in v) in bset]
        shells = sorted({sum(c * c for c in v) for v in vecs})[:3]
        sites = [(2 * cx + b[0], 2 * cy + b[1], 2 * cz + b[2])
                 for cx in range(L) for cy in range(L) for cz in range(L) for b in basis]
        self.nbr = []
        for d2 in shells:
            dv = [v for v in vecs if sum(c * c for c in v) == d2]
            t = np.empty((len(sites), len(dv)), dtype=np.int32)
            for n, p in enumerate(sites):
                t[n] = [index((p[0] + a, p[1] + b, p[2] + c)) for a, b, c in dv]
            self.nbr.append(t)
        if kind == "sc":
            self.sub = np.array([(p[0] + p[1] + p[2]) // 2 % 2 for p in sites], dtype=np.int8)
            self.nsub = 2
        else:
            self.sub = np.array([n % nb for n in range(len(sites))], dtype=np.int8)
            self.nsub = nb
        self.pos = np.array(sites, dtype=float) / 2.0     # in units of the cubic cell

    # ---------------------------------------------------------------- order parameter
    def order_norm(self, xA):
        """Largest possible sum_k (c_k - xA)^2 for equal-size sublattices:
        fill sublattices with A one after the other (perfectly ordered state)."""
        c = np.zeros(self.nsub)
        left = xA * self.nsub
        for k in range(self.nsub):
            c[k] = min(1.0, left)
            left -= c[k]
        return float(np.sum((c - xA) ** 2))

    def order_parameter(self, countsA, xA):
        """psi in [0,1] from per-sublattice counts of species A, shape (..., nsub)."""
        per = self.N / self.nsub
        c = countsA / per
        return np.sqrt(np.sum((c - xA) ** 2, axis=-1) / self.order_norm(xA))


if __name__ == "__main__":
    # self-test: coordination numbers and sublattice structure
    for kind, L in [("square", 6), ("triangular", 6), ("sc", 4), ("bcc", 4), ("fcc", 4)]:
        lat = Lattice(kind, L)
        same = [np.mean(lat.sub[lat.nbr[s]] == lat.sub[:, None]) for s in range(3)]
        sym = all(np.isin(np.arange(lat.N), lat.nbr[s][lat.nbr[s][:, 0]]).all() for s in range(3))
        print(f"{kind:10s} N={lat.N:5d} z={lat.z}  nsub={lat.nsub}  "
              f"frac. same-sublattice per shell={np.round(same, 2)}  symmetric={sym}")
