"""
GPU (CUDA) Ising kernels - same physics and conventions as ising_core.py.

Parallelisation: ONE GPU THREAD PER REPLICA.
Each thread runs the exact same random-sequential Glauber dynamics as the CPU
version on its own lattice, so the physical dynamics is unchanged (no
checkerboard approximation). The parallelism comes from the many replicas.

Notes
-----
* Probabilities and uniform randoms are float32 (consumer GPUs are slow in
  float64). 24-bit uniforms are far finer than any probability we compare to.
* Windows kills GPU kernels that run longer than ~2 s (WDDM watchdog), so
  sweeps are launched in small chunks.
"""
import math
import numpy as np
from numba import cuda, uint64, float32, int32

from ising_core import make_rng, _glauber_table

THREADS = 64
MAX_SWEEPS_PER_LAUNCH = 10


@cuda.jit(device=True, inline=True)
def _u01(rng, r):
    x = rng[r]
    x ^= x >> uint64(12)
    x ^= x << uint64(25)
    x ^= x >> uint64(27)
    rng[r] = x
    y = x * uint64(2685821657736338717)
    return float32(y >> uint64(40)) * float32(5.9604645e-08)      # 2^-24


@cuda.jit
def _glauber_kernel(spins, ptab, nsweeps, rng):
    r = cuda.grid(1)
    R, L = spins.shape[0], spins.shape[1]
    if r >= R:
        return
    N = L * L
    for _ in range(nsweeps):
        for _k in range(N):
            i = int32(_u01(rng, r) * L)
            j = int32(_u01(rng, r) * L)
            if i >= L:
                i = L - 1
            if j >= L:
                j = L - 1
            ip = i + 1 if i + 1 < L else 0
            im = i - 1 if i > 0 else L - 1
            jp = j + 1 if j + 1 < L else 0
            jm = j - 1 if j > 0 else L - 1
            nb = spins[r, ip, j] + spins[r, im, j] + spins[r, i, jp] + spins[r, i, jm]
            s = spins[r, i, j]
            si = 1 if s > 0 else 0
            if _u01(rng, r) < ptab[si, nb + 4]:
                spins[r, i, j] = -s


@cuda.jit
def _wolff_kernel(spins, padd, nflips, rng, stack):
    r = cuda.grid(1)
    R, L = spins.shape[0], spins.shape[1]
    if r >= R:
        return
    for _ in range(nflips):
        i0 = min(int32(_u01(rng, r) * L), L - 1)
        j0 = min(int32(_u01(rng, r) * L), L - 1)
        seed_spin = spins[r, i0, j0]
        spins[r, i0, j0] = -seed_spin
        top = 0
        stack[r, top] = i0 * L + j0
        top += 1
        while top > 0:
            top -= 1
            site = stack[r, top]
            i = site // L
            j = site - i * L
            for d in range(4):
                ni, nj = i, j
                if d == 0:
                    ni = i + 1 if i + 1 < L else 0
                elif d == 1:
                    ni = i - 1 if i > 0 else L - 1
                elif d == 2:
                    nj = j + 1 if j + 1 < L else 0
                else:
                    nj = j - 1 if j > 0 else L - 1
                if spins[r, ni, nj] == seed_spin and _u01(rng, r) < padd:
                    spins[r, ni, nj] = -seed_spin
                    stack[r, top] = ni * L + nj
                    top += 1


@cuda.jit
def _measure_kernel(spins, J, h, e, m):
    r = cuda.grid(1)
    R, L = spins.shape[0], spins.shape[1]
    if r >= R:
        return
    bonds = 0
    mag = 0
    for i in range(L):
        ip = i + 1 if i + 1 < L else 0
        for j in range(L):
            jp = j + 1 if j + 1 < L else 0
            s = spins[r, i, j]
            bonds += s * (spins[r, ip, j] + spins[r, i, jp])
            mag += s
    N = L * L
    e[r] = (-J * bonds - h * mag) / N
    m[r] = mag / N


class GPUIsing:
    """R replicas of an L x L lattice living on the GPU."""

    def __init__(self, R, L, seed, init="random"):
        self.R, self.L = R, L
        host = np.random.default_rng(seed)
        if init == "random":
            s = np.where(host.random((R, L, L)) < 0.5, 1, -1).astype(np.int8)
        else:
            s = np.ones((R, L, L), dtype=np.int8)
        self.spins = cuda.to_device(s)
        self.rng = cuda.to_device(make_rng(R, seed))
        self.blocks = (R + THREADS - 1) // THREADS
        self._e = cuda.device_array(R, dtype=np.float64)
        self._m = cuda.device_array(R, dtype=np.float64)
        self._stack = None

    def glauber(self, T, J, h, nsweeps):
        ptab = cuda.to_device(_glauber_table(T, J, h).astype(np.float32))
        left = int(nsweeps)
        while left > 0:
            n = min(left, MAX_SWEEPS_PER_LAUNCH)
            _glauber_kernel[self.blocks, THREADS](self.spins, ptab, n, self.rng)
            left -= n
        cuda.synchronize()

    def wolff(self, T, J, nflips, per_launch=50):
        assert J > 0
        if self._stack is None:
            self._stack = cuda.device_array((self.R, self.L * self.L), dtype=np.int32)
        padd = np.float32(1.0 - math.exp(-2.0 * J / T))
        left = int(nflips)
        while left > 0:
            n = min(left, per_launch)
            _wolff_kernel[self.blocks, THREADS](self.spins, padd, n, self.rng, self._stack)
            left -= n
        cuda.synchronize()

    def measure(self, J, h):
        _measure_kernel[self.blocks, THREADS](self.spins, J, h, self._e, self._m)
        return self._e.copy_to_host(), self._m.copy_to_host()

    def snapshot(self, r=0):
        return self.spins[r].copy_to_host()
