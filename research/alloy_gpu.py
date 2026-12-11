"""
GPU Monte Carlo engine for binary alloys on a general lattice (one thread per replica).
Every replica has its own temperature, so many temperatures run in ONE kernel launch
(fills the GPU: thousands of threads instead of a few hundred).

Model (Ising form of a binary alloy, A -> sigma=+1, B -> sigma=-1):
    H = sum_{s=1..3} J_s sum_{<ij>_s} sigma_i sigma_j
    J_s > 0 : unlike atoms prefer to be neighbours -> ORDERING  (Cu-Zn, Cu-Au)
    J_s < 0 : like atoms prefer to be neighbours   -> PHASE SEPARATION
    J = (V_AA + V_BB - 2 V_AB) / 4  for alloy pair energies V.

Composition is conserved (atoms do not appear or disappear): Kawasaki dynamics.
    'global' : swap two random A/B atoms anywhere   -> fast equilibrium sampling
    'local'  : swap with a random nearest neighbour  -> physical diffusion kinetics
Acceptance: Metropolis, min(1, exp(-dE/T)).

The energy change of a swap is computed exactly by flipping i, measuring,
then flipping j in the updated configuration (handles i-j being neighbours).
"""
import math
import numpy as np
from numba import cuda, int32, float32

from ising_core import make_rng
from ising_gpu import _u01, THREADS

MAX_ATTEMPTS_PER_LAUNCH = 4_000_000        # per replica
LAUNCH_BUDGET = 1_000_000_000              # attempts per launch over all replicas: keeps kernels under the WDDM watchdog


@cuda.jit(device=True, inline=True)
def _field(s, r, i, n1, n2, n3, J1, J2, J3):
    """S_i = sum_s J_s sum_{nbrs} sigma  (flip energy of i is -2 sigma_i S_i)."""
    acc = float32(0.0)
    if J1 != 0:
        t = 0
        for k in range(n1.shape[1]):
            t += s[r, n1[i, k]]
        acc += J1 * t
    if J2 != 0:
        t = 0
        for k in range(n2.shape[1]):
            t += s[r, n2[i, k]]
        acc += J2 * t
    if J3 != 0:
        t = 0
        for k in range(n3.shape[1]):
            t += s[r, n3[i, k]]
        acc += J3 * t
    return acc


@cuda.jit
def _kawasaki(s, n1, n2, n3, J1, J2, J3, beta, attempts, local, rng):
    # beta: per-replica inverse temperature, shape (R,)
    r = cuda.grid(1)
    if r >= s.shape[0]:
        return
    N = s.shape[1]
    z1 = n1.shape[1]
    for _ in range(attempts):
        i = min(int32(_u01(rng, r) * N), N - 1)
        if local:
            j = n1[i, min(int32(_u01(rng, r) * z1), z1 - 1)]
        else:
            j = min(int32(_u01(rng, r) * N), N - 1)
        si = s[r, i]
        sj = s[r, j]
        if si == sj:
            continue
        dE = -2.0 * si * _field(s, r, i, n1, n2, n3, J1, J2, J3)
        s[r, i] = -si
        dE += -2.0 * sj * _field(s, r, j, n1, n2, n3, J1, J2, J3)
        if dE <= 0 or _u01(rng, r) < math.exp(-beta[r] * dE):
            s[r, j] = -sj                    # complete the swap
        else:
            s[r, i] = si                     # undo


@cuda.jit
def _measure(s, n1, n2, n3, J1, J2, J3, sub, nsub, e, counts):
    r = cuda.grid(1)
    if r >= s.shape[0]:
        return
    N = s.shape[1]
    for k in range(nsub):
        counts[r, k] = 0
    tot = 0.0
    for i in range(N):
        si = s[r, i]
        tot += si * _field(s, r, i, n1, n2, n3, J1, J2, J3)
        if si > 0:
            counts[r, sub[i]] += 1
    e[r] = 0.5 * tot / N


class AlloyGPU:
    """R replicas of a binary alloy with fixed composition xA on a Lattice."""

    def __init__(self, lat, J, xA, R, seed, init="random"):
        """init: "random", "ordered", or a sequence of those, one per replica."""
        self.lat, self.R, self.xA = lat, R, xA
        self.J = tuple(float(v) for v in (list(J) + [0, 0, 0])[:3])
        N = lat.N
        nA = int(round(xA * N))
        host = np.random.default_rng(seed)
        s = np.empty((R, N), dtype=np.int8)
        kinds = [init] * R if isinstance(init, str) else list(init)
        if len(kinds) != R or set(kinds) - {"random", "ordered"}:
            raise ValueError(init)
        base = np.r_[np.ones(nA, np.int8), -np.ones(N - nA, np.int8)]
        ordered = self.ordered_config(nA)
        for r, k in enumerate(kinds):
            s[r] = ordered if k == "ordered" else host.permutation(base)
        self.s = cuda.to_device(s)
        self.n = [cuda.to_device(np.ascontiguousarray(a)) for a in lat.nbr]
        self.sub = cuda.to_device(lat.sub)
        self.rng = cuda.to_device(make_rng(R, seed))
        self.blocks = (R + THREADS - 1) // THREADS
        self._e = cuda.device_array(R, dtype=np.float64)
        self._c = cuda.device_array((R, lat.nsub), dtype=np.int32)

    def ordered_config(self, nA):
        """Perfectly ordered state: fill sublattices with A one by one."""
        cfg = -np.ones(self.lat.N, dtype=np.int8)
        left = nA
        for k in range(self.lat.nsub):
            idx = np.where(self.lat.sub == k)[0]
            take = min(left, len(idx))
            cfg[idx[:take]] = 1
            left -= take
        return cfg

    def sweeps(self, T, nsweeps, local=False):
        """nsweeps Monte Carlo sweeps = nsweeps * N swap attempts per replica.
        T: one temperature for all replicas, or an array with one temperature per replica."""
        total = int(nsweeps * self.lat.N)
        Tr = np.broadcast_to(np.asarray(T, dtype=np.float64), (self.R,))
        beta = cuda.to_device((1.0 / Tr).astype(np.float32))
        J1, J2, J3 = (np.float32(v) for v in self.J)
        per_launch = max(10_000, min(MAX_ATTEMPTS_PER_LAUNCH, LAUNCH_BUDGET // self.R))
        while total > 0:
            n = min(total, per_launch)
            _kawasaki[self.blocks, THREADS](self.s, self.n[0], self.n[1], self.n[2],
                                            J1, J2, J3, beta, n, local, self.rng)
            cuda.synchronize()
            total -= n

    def measure(self):
        """Returns energy per site (R,) and order parameter psi (R,)."""
        J1, J2, J3 = (np.float32(v) for v in self.J)
        _measure[self.blocks, THREADS](self.s, self.n[0], self.n[1], self.n[2],
                                       J1, J2, J3, self.sub, self.lat.nsub, self._e, self._c)
        e = self._e.copy_to_host()
        psi = self.lat.order_parameter(self._c.copy_to_host().astype(float), self.xA)
        return e, psi

    def snapshot(self, r=0):
        return self.s[r].copy_to_host()
