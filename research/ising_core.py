"""
Fast Ising Monte Carlo kernels (Numba), shared by the research scripts.

Conventions
-----------
H = -J sum_<ij> s_i s_j - h sum_i s_i ,  k_B = 1, square lattice, periodic BC.
spins : int8 array of shape (R, L, L)  -> R independent replicas.
rng   : uint64 array of shape (R,)     -> one independent random stream per replica.

Random numbers
--------------
Each replica has its own xorshift64* generator, seeded through splitmix64
from (base_seed, replica index). Streams are therefore reproducible and
independent of how threads are scheduled.

Dynamics
--------
glauber_sweeps : random-sequential single-spin-flip Glauber (heat-bath) dynamics.
                 One sweep = N = L*L attempts at randomly chosen sites.
                 Flip probability  p = 1 / (1 + exp(dE / T)).
                 This is the physical "time" used in relaxation / Mpemba studies.
wolff_flips    : Wolff cluster algorithm (h = 0 only), used only to PREPARE
                 equilibrium initial states quickly near T_c.
"""
import numpy as np
from numba import njit, prange

# ---------------------------------------------------------------- RNG
_M64 = np.uint64(0xFFFFFFFFFFFFFFFF)


@njit(cache=True)
def _splitmix64(x):
    x = (x + np.uint64(0x9E3779B97F4A7C15))
    z = x
    z = (z ^ (z >> np.uint64(30))) * np.uint64(0xBF58476D1CE4E5B9)
    z = (z ^ (z >> np.uint64(27))) * np.uint64(0x94D049BB133111EB)
    return z ^ (z >> np.uint64(31))


def make_rng(R, seed):
    """One independent stream per replica."""
    out = np.empty(R, dtype=np.uint64)
    mask = (1 << 64) - 1
    for r in range(R):
        x = (seed * 0x100000001B3 + r * 0x9E3779B97F4A7C15) & mask   # exact 64-bit wrap
        v = _splitmix64(np.uint64(x))
        out[r] = v if v != 0 else np.uint64(1)
    return out


@njit(cache=True, inline="always")
def _u01(rng, r):
    x = rng[r]
    x ^= x >> np.uint64(12)
    x ^= x << np.uint64(25)
    x ^= x >> np.uint64(27)
    rng[r] = x
    y = x * np.uint64(2685821657736338717)
    return (y >> np.uint64(11)) * (1.0 / 9007199254740992.0)


# ---------------------------------------------------------------- dynamics
def _glauber_table(T, J, h):
    """p_flip[s_idx, nb_idx]; s_idx: 0 -> s=-1, 1 -> s=+1 ; nb = -4..4 -> idx nb+4."""
    p = np.zeros((2, 9))
    for si, s in enumerate((-1, 1)):
        for nb in range(-4, 5):
            dE = 2.0 * s * (J * nb + h)
            if T == 0.0:
                p[si, nb + 4] = 1.0 if dE < 0 else (0.5 if dE == 0 else 0.0)
            else:
                x = dE / T
                p[si, nb + 4] = 0.0 if x > 700 else 1.0 / (1.0 + np.exp(x))
    return p


@njit(parallel=True, cache=True)
def _glauber_kernel(spins, ptab, nsweeps, rng):
    R, L, _ = spins.shape
    N = L * L
    for r in prange(R):
        s = spins[r]
        for _ in range(nsweeps):
            for _k in range(N):
                i = int(_u01(rng, r) * L)
                j = int(_u01(rng, r) * L)
                nb = (s[(i + 1) % L, j] + s[(i - 1) % L, j] +
                      s[i, (j + 1) % L] + s[i, (j - 1) % L])
                si = 1 if s[i, j] > 0 else 0
                if _u01(rng, r) < ptab[si, nb + 4]:
                    s[i, j] = -s[i, j]


def glauber_sweeps(spins, T, J, h, nsweeps, rng):
    if nsweeps > 0:
        _glauber_kernel(spins, _glauber_table(T, J, h), nsweeps, rng)


@njit(parallel=True, cache=True)
def _wolff_kernel(spins, padd, nflips, rng):
    R, L, _ = spins.shape
    N = L * L
    for r in prange(R):
        s = spins[r]
        stack = np.empty(N, dtype=np.int64)
        for _ in range(nflips):
            i0 = int(_u01(rng, r) * L)
            j0 = int(_u01(rng, r) * L)
            seed_spin = s[i0, j0]
            s[i0, j0] = -seed_spin            # flip on adding: acts as "visited"
            top = 0
            stack[top] = i0 * L + j0
            top += 1
            while top > 0:
                top -= 1
                site = stack[top]
                i = site // L
                j = site % L
                for d in range(4):
                    if d == 0:
                        ni, nj = (i + 1) % L, j
                    elif d == 1:
                        ni, nj = (i - 1) % L, j
                    elif d == 2:
                        ni, nj = i, (j + 1) % L
                    else:
                        ni, nj = i, (j - 1) % L
                    if s[ni, nj] == seed_spin and _u01(rng, r) < padd:
                        s[ni, nj] = -seed_spin
                        stack[top] = ni * L + nj
                        top += 1


def wolff_flips(spins, T, J, nflips, rng):
    """Wolff cluster updates, ferromagnet (J>0) with h=0 only."""
    assert J > 0
    padd = 1.0 - np.exp(-2.0 * J / T)
    _wolff_kernel(spins, padd, nflips, rng)


# ---------------------------------------------------------------- measurement
@njit(parallel=True, cache=True)
def measure(spins, J, h):
    """Energy per spin and magnetization per spin of every replica."""
    R, L, _ = spins.shape
    N = L * L
    e = np.empty(R)
    m = np.empty(R)
    for r in prange(R):
        s = spins[r]
        bonds = 0
        mag = 0
        for i in range(L):
            for j in range(L):
                bonds += s[i, j] * (s[(i + 1) % L, j] + s[i, (j + 1) % L])
                mag += s[i, j]
        e[r] = (-J * bonds - h * mag) / N
        m[r] = mag / N
    return e, m


# ---------------------------------------------------------------- exact results
def onsager_energy(T, J=1.0):
    """Exact internal energy per spin of the infinite 2D square Ising ferromagnet (h=0)."""
    from scipy.special import ellipk
    b = J / np.asarray(T, dtype=float)
    k = 2 * np.sinh(2 * b) / np.cosh(2 * b) ** 2
    K = ellipk(k ** 2)
    return -J / np.tanh(2 * b) * (1 + 2 / np.pi * (2 * np.tanh(2 * b) ** 2 - 1) * K)


def yang_m(T, J=1.0):
    Tc = 2 * J / np.log(1 + np.sqrt(2))
    T = np.asarray(T, dtype=float)
    return np.where(T < Tc, np.abs(1 - np.sinh(2 * J / T) ** -4) ** 0.125, 0.0)


TC = 2 / np.log(1 + np.sqrt(2))
