"""
Simple Monte Carlo (Metropolis) simulation of the 2D Ising model.

    H = -J * sum_<ij> s_i s_j  -  h * sum_i s_i ,   s_i = +1 / -1

Units: k_B = 1, energies in units of |J| (or of h when J = 0).

Two experiments:
  1. J = 0 (no interactions): ideal paramagnet, compare to exact m = tanh(h/T).
  2. J = 1, h = 0 (ferromagnet): phase transition, compare to Onsager/Yang.
"""
import numpy as np
import matplotlib.pyplot as plt

rng = np.random.default_rng(seed=1)


# ---------------------------------------------------------------- physics
def neighbor_sum(s):
    """Sum of the 4 nearest neighbours of every site (periodic boundaries)."""
    return (np.roll(s, 1, 0) + np.roll(s, -1, 0) +
            np.roll(s, 1, 1) + np.roll(s, -1, 1))


def energy(s, J, h):
    """Total energy. Each bond counted once (factor 1/2)."""
    return -0.5 * J * np.sum(s * neighbor_sum(s)) - h * np.sum(s)


def metropolis_sweep(s, T, J, h, masks):
    """
    One Monte Carlo sweep = on average one flip attempt per spin.

    Metropolis rule for flipping spin i:
        dE = 2 s_i (J * sum_neighbours + h)
        accept if dE <= 0, otherwise accept with probability exp(-dE/T).

    Checkerboard trick: spins of the same colour (black/white squares)
    are not neighbours, so all of one colour can be updated at once.
    """
    for mask in masks:
        dE = 2 * s * (J * neighbor_sum(s) + h)
        accept = (dE <= 0) | (rng.random(s.shape) < np.exp(-dE / T))
        s[mask & accept] *= -1
    return s


def simulate(T, J, h, s, n_equil=500, n_measure=2000):
    """Equilibrate, then measure averages. Returns dict of per-spin quantities."""
    L = s.shape[0]
    N = L * L
    ii, jj = np.indices(s.shape)
    masks = [(ii + jj) % 2 == 0, (ii + jj) % 2 == 1]

    for _ in range(n_equil):                      # let the system "forget" its start
        metropolis_sweep(s, T, J, h, masks)

    E, M = np.empty(n_measure), np.empty(n_measure)
    for k in range(n_measure):
        metropolis_sweep(s, T, J, h, masks)
        E[k] = energy(s, J, h)
        M[k] = s.sum()

    return {
        "e":    E.mean() / N,                         # energy per spin
        "m":    M.mean() / N,                         # magnetization per spin
        "absm": np.abs(M).mean() / N,                 # |m| (sign-free order parameter)
        "C":    E.var() / (N * T**2),                 # specific heat per spin
        "chi":  (np.mean(M**2) - np.mean(np.abs(M))**2) / (N * T),  # susceptibility
    }


# ---------------------------------------------------------------- exact results
def onsager_m(T, J=1.0):
    """Yang's exact spontaneous magnetization of the 2D square Ising model."""
    Tc = 2 * J / np.log(1 + np.sqrt(2))
    m = np.zeros_like(T)
    below = T < Tc
    m[below] = (1 - np.sinh(2 * J / T[below]) ** -4) ** 0.125
    return m


# ---------------------------------------------------------------- experiments
def scan(Ts, J, h, L):
    """Scan temperatures from low to high, reusing the last configuration."""
    s = np.ones((L, L), dtype=int)                 # start fully ordered
    out = []
    for T in Ts:
        r = simulate(T, J, h, s)
        out.append(r)
        print(f"  T={T:5.2f}  m={r['m']:+.3f}  |m|={r['absm']:.3f}  "
              f"e={r['e']:+.3f}  C={r['C']:.3f}")
    return {k: np.array([r[k] for r in out]) for k in out[0]}


if __name__ == "__main__":
    L = 32
    Tc = 2 / np.log(1 + np.sqrt(2))

    print("Experiment 1: no interactions (J=0, h=1)")
    Ts1 = np.linspace(0.3, 5, 15)
    r1 = scan(Ts1, J=0.0, h=1.0, L=L)

    print("\nExperiment 2: ferromagnet (J=1, h=0)")
    Ts2 = np.concatenate([np.linspace(1.0, 2.0, 5),
                          np.linspace(2.1, 2.5, 9),
                          np.linspace(2.7, 4.0, 5)])
    r2 = scan(Ts2, J=1.0, h=0.0, L=L)

    # snapshots of the lattice below, at and above Tc
    snaps = []
    for T in [1.5, Tc, 3.5]:
        s = rng.choice([-1, 1], size=(64, 64))
        simulate(T, 1.0, 0.0, s, n_equil=1500, n_measure=1)
        snaps.append((T, s.copy()))

    # ---------------------------------------------------------------- plots
    fig, ax = plt.subplots(2, 3, figsize=(14, 8.5))
    Tf = np.linspace(0.2, 5, 300)

    a = ax[0, 0]
    a.plot(Tf, np.tanh(1.0 / Tf), "k-", label=r"exact $\tanh(h/T)$")
    a.plot(Ts1, r1["m"], "o", color="C0", label="Monte Carlo")
    a.set(title="1. No interactions (J=0, h=1)", xlabel="T", ylabel="m")
    a.legend()

    a = ax[0, 1]
    Tf2 = np.linspace(1.0, 4.0, 400)
    a.plot(Tf2, onsager_m(Tf2), "k-", label="exact (Onsager/Yang, L=inf)")
    a.plot(Ts2, r2["absm"], "o", color="C3", label=f"Monte Carlo, L={L}")
    a.axvline(Tc, ls="--", c="gray")
    a.set(title="2. Ferromagnet (J=1, h=0): order parameter", xlabel="T", ylabel="|m|")
    a.legend()

    a = ax[0, 2]
    a.plot(Ts2, r2["C"], "o-", color="C2")
    a.axvline(Tc, ls="--", c="gray", label=r"$T_c=2.269$")
    a.set(title="Specific heat peaks at T_c", xlabel="T", ylabel="C per spin")
    a.legend()

    for a, (T, s) in zip(ax[1], snaps):
        a.imshow(s, cmap="gray", interpolation="nearest")
        a.set(title=f"Snapshot T={T:.2f}" + ("  (= T_c)" if abs(T - Tc) < 1e-6 else ""),
              xticks=[], yticks=[])

    fig.tight_layout()
    fig.savefig("ising_simple.png", dpi=120)
    print("\nSaved ising_simple.png")
