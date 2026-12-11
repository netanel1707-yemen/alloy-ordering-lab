"""
Bragg–Williams (mean-field) theory of order–disorder in a binary alloy, solved numerically.

Each sublattice k has a uniform "magnetization" m_k = 2 c_k - 1 (c_k = fraction of A on k).
Every site has z nearest neighbours, spread equally over the other (nsub-1) sublattices
(true for square/bcc with 2 sublattices, triangular with 3, fcc with 4). Then per site

    e(m) = J * z / (nsub (nsub-1)) * sum_{k<l} m_k m_l
    s(m) = (1/nsub) * sum_k  s2(m_k),   s2(m) = -[(1+m)/2 ln((1+m)/2) + (1-m)/2 ln((1-m)/2)]
    f    = e - T s,  with the composition constraint  (1/nsub) sum_k m_k = M = 2 x_A - 1.

Ordered ansatz: ONE sublattice has m_1 = a, the other (nsub-1) share m = b
(B2, L1_2 and sqrt3 x sqrt3 are all of this form). We minimise f(a) on a fine grid,
so a first-order jump (two minima exchanging stability) is captured exactly.
"""
import numpy as np


def _s2(m):
    m = np.clip(m, -1 + 1e-15, 1 - 1e-15)
    p, q = (1 + m) / 2, (1 - m) / 2
    return -(p * np.log(p) + q * np.log(q))


def free_energy(a, T, nsub, z, M, J=1.0):
    b = (nsub * M - a) / (nsub - 1)
    pairs_ab = (nsub - 1) * a * b                      # pairs (1,l)
    pairs_bb = (nsub - 1) * (nsub - 2) / 2 * b * b     # pairs among the rest
    e = J * z / (nsub * (nsub - 1)) * (pairs_ab + pairs_bb)
    s = (_s2(a) + (nsub - 1) * _s2(b)) / nsub
    return e - T * s, e, b


def solve(Ts, nsub, z, xA, J=1.0, n_grid=20001):
    """Equilibrium mean-field e(T), psi(T) on a temperature grid."""
    M = 2 * xA - 1
    # allowed range of a so that |b| <= 1
    lo = max(-1.0, nsub * M - (nsub - 1))
    hi = min(1.0, nsub * M + (nsub - 1))
    a = np.linspace(lo, hi, n_grid)
    out_e, out_psi = [], []
    # normalisation of psi as in alloy_lattice.order_parameter
    c_perfect = np.zeros(nsub)
    left = xA * nsub
    for k in range(nsub):
        c_perfect[k] = min(1.0, left)
        left -= c_perfect[k]
    norm = np.sum((c_perfect - xA) ** 2)
    for T in Ts:
        f, e, b = free_energy(a, T, nsub, z, M, J)
        k = np.argmin(f)
        ca, cb = (1 + a[k]) / 2, (1 + b[k]) / 2
        psi = np.sqrt(((ca - xA) ** 2 + (nsub - 1) * (cb - xA) ** 2) / norm)
        out_e.append(e[k])
        out_psi.append(psi)
    return np.array(out_e), np.array(out_psi)


def transition_T(nsub, z, xA, J=1.0, Tlo=0.05, Thi=20.0):
    """Mean-field ordering temperature (where psi first vanishes), by bisection."""
    for _ in range(60):
        Tm = 0.5 * (Tlo + Thi)
        _, psi = solve([Tm], nsub, z, xA, J)
        if psi[0] > 1e-3:
            Tlo = Tm
        else:
            Thi = Tm
    return 0.5 * (Tlo + Thi)


SYSTEMS = {   # name: (nsub, z, xA)
    "square x=1/2 (c2x2)": (2, 4, 0.5),
    "bcc x=1/2 (B2, CuZn)": (2, 8, 0.5),
    "fcc x=1/4 (L1_2, Cu3Au)": (4, 12, 0.25),
    "triangular x=1/3 (sqrt3)": (3, 6, 1 / 3),
}

if __name__ == "__main__":
    for name, (nsub, z, xA) in SYSTEMS.items():
        Tc = transition_T(nsub, z, xA)
        _, psi_below = solve([Tc * (1 - 1e-5)], nsub, z, xA)
        print(f"{name:28s} T_c^BW = {Tc:.4f}   psi just below T_c = {psi_below[0]:.3f}"
              f"   -> {'FIRST order (jump)' if psi_below[0] > 0.05 else 'continuous'}")
