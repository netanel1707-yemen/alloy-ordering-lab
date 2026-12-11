"""
3D simple-cubic Ising model on the GPU (one thread per replica).

Same conventions as ising_gpu.py, but every site has 6 neighbours.
There is NO exact solution in 3D; reference values come from high-precision
Monte Carlo / bootstrap literature:
    T_c = 4.511528 J/k_B   (Ferrenberg, Xu & Landau, PRE 97, 043301 (2018))
    u_c = -0.990604 J per spin  (energy at T_c, ~ 3 * 0.330201 per bond)
"""
import math
import numpy as np
from numba import cuda, uint64, float32, int32

from ising_core import make_rng
from ising_gpu import _u01, THREADS

TC3D = 4.511528
UC3D = -0.990604
MAX_SWEEPS_PER_LAUNCH = 2


def glauber_table3d(T, J, h):
    """p_flip[s_idx, nb+6], nb = -6..6."""
    p = np.zeros((2, 13))
    for si, s in enumerate((-1, 1)):
        for nb in range(-6, 7):
            dE = 2.0 * s * (J * nb + h)
            if T == 0.0:
                p[si, nb + 6] = 1.0 if dE < 0 else (0.5 if dE == 0 else 0.0)
            else:
                x = dE / T
                p[si, nb + 6] = 0.0 if x > 700 else 1.0 / (1.0 + math.exp(x))
    return p


@cuda.jit(device=True, inline=True)
def _wrap(a, L):
    if a >= L:
        return a - L
    if a < 0:
        return a + L
    return a


@cuda.jit
def _glauber3d(spins, ptab, nsweeps, rng):
    r = cuda.grid(1)
    R, L = spins.shape[0], spins.shape[1]
    if r >= R:
        return
    N = L * L * L
    for _ in range(nsweeps):
        for _k in range(N):
            i = min(int32(_u01(rng, r) * L), L - 1)
            j = min(int32(_u01(rng, r) * L), L - 1)
            k = min(int32(_u01(rng, r) * L), L - 1)
            nb = (spins[r, _wrap(i + 1, L), j, k] + spins[r, _wrap(i - 1, L), j, k] +
                  spins[r, i, _wrap(j + 1, L), k] + spins[r, i, _wrap(j - 1, L), k] +
                  spins[r, i, j, _wrap(k + 1, L)] + spins[r, i, j, _wrap(k - 1, L)])
            s = spins[r, i, j, k]
            si = 1 if s > 0 else 0
            if _u01(rng, r) < ptab[si, nb + 6]:
                spins[r, i, j, k] = -s


@cuda.jit
def _wolff3d(spins, padd, nflips, rng, stack):
    r = cuda.grid(1)
    R, L = spins.shape[0], spins.shape[1]
    if r >= R:
        return
    LL = L * L
    for _ in range(nflips):
        i0 = min(int32(_u01(rng, r) * L), L - 1)
        j0 = min(int32(_u01(rng, r) * L), L - 1)
        k0 = min(int32(_u01(rng, r) * L), L - 1)
        seed_spin = spins[r, i0, j0, k0]
        spins[r, i0, j0, k0] = -seed_spin
        top = 0
        stack[r, top] = i0 * LL + j0 * L + k0
        top += 1
        while top > 0:
            top -= 1
            site = stack[r, top]
            i = site // LL
            j = (site - i * LL) // L
            k = site - i * LL - j * L
            for d in range(6):
                ni, nj, nk = i, j, k
                if d == 0:
                    ni = _wrap(i + 1, L)
                elif d == 1:
                    ni = _wrap(i - 1, L)
                elif d == 2:
                    nj = _wrap(j + 1, L)
                elif d == 3:
                    nj = _wrap(j - 1, L)
                elif d == 4:
                    nk = _wrap(k + 1, L)
                else:
                    nk = _wrap(k - 1, L)
                if spins[r, ni, nj, nk] == seed_spin and _u01(rng, r) < padd:
                    spins[r, ni, nj, nk] = -seed_spin
                    stack[r, top] = ni * LL + nj * L + nk
                    top += 1


@cuda.jit
def _measure3d(spins, J, h, e, m):
    r = cuda.grid(1)
    R, L = spins.shape[0], spins.shape[1]
    if r >= R:
        return
    bonds = 0
    mag = 0
    for i in range(L):
        for j in range(L):
            for k in range(L):
                s = spins[r, i, j, k]
                bonds += s * (spins[r, _wrap(i + 1, L), j, k] + spins[r, i, _wrap(j + 1, L), k]
                              + spins[r, i, j, _wrap(k + 1, L)])
                mag += s
    N = L * L * L
    e[r] = (-J * bonds - h * mag) / N
    m[r] = mag / N


class GPUIsing3D:
    """R replicas of an L x L x L cubic lattice on the GPU."""

    def __init__(self, R, L, seed, init="random"):
        self.R, self.L = R, L
        host = np.random.default_rng(seed)
        if init == "random":
            s = np.where(host.random((R, L, L, L)) < 0.5, 1, -1).astype(np.int8)
        else:
            s = np.ones((R, L, L, L), dtype=np.int8)
        self.spins = cuda.to_device(s)
        self.rng = cuda.to_device(make_rng(R, seed))
        self.blocks = (R + THREADS - 1) // THREADS
        self._e = cuda.device_array(R, dtype=np.float64)
        self._m = cuda.device_array(R, dtype=np.float64)
        self._stack = None

    def glauber(self, T, J, h, nsweeps):
        ptab = cuda.to_device(glauber_table3d(T, J, h).astype(np.float32))
        left = int(nsweeps)
        while left > 0:
            n = min(left, MAX_SWEEPS_PER_LAUNCH)
            _glauber3d[self.blocks, THREADS](self.spins, ptab, n, self.rng)
            cuda.synchronize()
            left -= n

    def wolff(self, T, J, nflips, per_launch=20):
        if self._stack is None:
            self._stack = cuda.device_array((self.R, self.L ** 3), dtype=np.int32)
        padd = np.float32(1.0 - math.exp(-2.0 * J / T))
        left = int(nflips)
        while left > 0:
            n = min(left, per_launch)
            _wolff3d[self.blocks, THREADS](self.spins, padd, n, self.rng, self._stack)
            cuda.synchronize()
            left -= n

    def measure(self, J, h):
        _measure3d[self.blocks, THREADS](self.spins, J, h, self._e, self._m)
        return self._e.copy_to_host(), self._m.copy_to_host()

    def snapshot(self, r=0):
        return self.spins[r].copy_to_host()
