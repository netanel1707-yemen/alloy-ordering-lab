"""
Quench experiment, 2D Ising ferromagnet (J=1, h=0)  --  Mpemba test.

1. Prepare R replicas in equilibrium at each start temperature T_s
   (Wolff clusters + Glauber sweeps), and CHECK them against Onsager.
2. At t=0 put all of them in a bath at T_f < T_c (Glauber dynamics).
3. Record energy e(t) and |m|(t) on a log-spaced time grid.
4. Compare relaxation curves of different T_s: do they cross?

Usage:  python quench_ferro.py  [L] [R] [T_f] [t_max]
"""
import sys
import time
import numpy as np
from ising_core import (make_rng, glauber_sweeps, wolff_flips, measure,
                        onsager_energy, yang_m, TC)

L = int(sys.argv[1]) if len(sys.argv) > 1 else 64
R = int(sys.argv[2]) if len(sys.argv) > 2 else 512
T_F = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
T_MAX = int(sys.argv[4]) if len(sys.argv) > 4 else 3000
J, H = 1.0, 0.0
T_STARTS = [2.30, 2.40, 2.60, 3.0, 4.0, 1e6]      # 1e6 ~ infinite temperature

# log-spaced record times (in Monte Carlo sweeps), including t=0
t_rec = np.unique(np.concatenate([[0], np.round(np.logspace(0, np.log10(T_MAX), 60))])).astype(int)


def prepare(T, seed):
    rng = make_rng(R, seed)
    spins = np.where(np.random.default_rng(seed).random((R, L, L)) < 0.5, 1, -1).astype(np.int8)
    if T < 50:
        wolff_flips(spins, T, J, 4000, rng)          # fast decorrelation near T_c
    glauber_sweeps(spins, T, J, H, 200, rng)        # finish with the same dynamics
    return spins, rng


def quench(spins, rng):
    E = np.empty((len(t_rec), R))
    M = np.empty((len(t_rec), R))
    t_now = 0
    for k, t in enumerate(t_rec):
        glauber_sweeps(spins, T_F, J, H, t - t_now, rng)
        t_now = t
        e, m = measure(spins, J, H)
        E[k], M[k] = e, np.abs(m)
    return E, M


if __name__ == "__main__":
    print(f"L={L}  R={R}  T_f={T_F}  t_max={T_MAX}  (T_c={TC:.4f})")
    e_eq = float(onsager_energy(T_F))
    m_eq = float(yang_m(T_F))
    print(f"Equilibrium at T_f (Onsager/Yang): e={e_eq:.5f}  |m|={m_eq:.5f}\n")

    print("Check of initial states vs exact infinite-lattice values:")
    results = {}
    for n, Ts in enumerate(T_STARTS):
        t0 = time.time()
        spins, rng = prepare(Ts, seed=1000 + n)
        e, m = measure(spins, J, H)
        e_ex = float(onsager_energy(Ts)) if Ts < 50 else 0.0
        print(f"  T_s={Ts:8.2f}  e={e.mean():+.4f} +- {e.std()/np.sqrt(R):.4f}"
              f"   exact={e_ex:+.4f}   <|m|>={np.abs(m).mean():.3f}"
              f"   ({time.time()-t0:.1f}s)")
        E, M = quench(spins, rng)
        results[Ts] = (E, M)
        print(f"     quench done ({time.time()-t0:.1f}s); final |m|={M[-1].mean():.3f}, "
              f"stuck (|m|<0.5) fraction={np.mean(M[-1] < 0.5):.3f}")

    np.savez(f"quench_ferro_L{L}_Tf{T_F}.npz", t=t_rec, T_starts=np.array(T_STARTS),
             E=np.array([results[T][0] for T in T_STARTS]),
             M=np.array([results[T][1] for T in T_STARTS]),
             e_eq=e_eq, m_eq=m_eq, L=L, R=R, T_f=T_F)
    print(f"\nSaved quench_ferro_L{L}_Tf{T_F}.npz")
