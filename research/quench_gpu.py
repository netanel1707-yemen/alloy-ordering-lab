"""
GPU version of quench_ferro.py (same experiment, same output format).

Usage:  python quench_gpu.py [L] [R] [T_f] [t_max] [tag] [T_s list, comma separated]
"""
import sys
import time
import numpy as np
from ising_core import onsager_energy, yang_m, TC
from ising_gpu import GPUIsing

L = int(sys.argv[1]) if len(sys.argv) > 1 else 64
R = int(sys.argv[2]) if len(sys.argv) > 2 else 4096
T_F = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
T_MAX = int(sys.argv[4]) if len(sys.argv) > 4 else 10000
TAG = sys.argv[5] if len(sys.argv) > 5 else "gpu"
J, H = 1.0, 0.0
T_STARTS = ([float(x) for x in sys.argv[6].split(",")] if len(sys.argv) > 6
            else [2.30, 2.40, 2.60, 3.0, 4.0, 1e6])

t_rec = np.unique(np.concatenate([[0], np.round(np.logspace(0, np.log10(T_MAX), 60))])).astype(int)


def prepare(T, seed):
    sim = GPUIsing(R, L, seed)
    if T < 50:
        sim.wolff(T, J, 4000)
    sim.glauber(T, J, H, 200)
    return sim


def quench(sim):
    E = np.empty((len(t_rec), R))
    M = np.empty((len(t_rec), R))
    snaps = {}
    t_now = 0
    for k, t in enumerate(t_rec):
        sim.glauber(T_F, J, H, t - t_now)
        t_now = t
        e, m = sim.measure(J, H)
        E[k], M[k] = e, np.abs(m)
        if t in (0, 10, 100, 1000, T_MAX):
            snaps[int(t)] = sim.snapshot(0)
    return E, M, snaps


if __name__ == "__main__":
    print(f"[GPU] L={L}  R={R}  T_f={T_F}  t_max={T_MAX}  (T_c={TC:.4f})")
    e_eq, m_eq = (-2.0, 1.0) if T_F == 0 else (float(onsager_energy(T_F)), float(yang_m(T_F)))
    print(f"Equilibrium at T_f (Onsager/Yang): e={e_eq:.5f}  |m|={m_eq:.5f}\n")
    Es, Ms, SN = [], [], []
    for n, Ts in enumerate(T_STARTS):
        t0 = time.time()
        sim = prepare(Ts, seed=5000 + 17 * n + L)
        e, m = sim.measure(J, H)
        e_ex = float(onsager_energy(Ts)) if Ts < 50 else 0.0
        print(f"  T_s={Ts:8.2f}  e={e.mean():+.4f} +- {e.std()/np.sqrt(R):.4f}   exact={e_ex:+.4f}"
              f"   <|m|>={np.abs(m).mean():.3f}   ({time.time()-t0:.1f}s)", flush=True)
        E, M, snaps = quench(sim)
        Es.append(E); Ms.append(M); SN.append(snaps)
        print(f"     quench done ({time.time()-t0:.1f}s); final |m|={M[-1].mean():.3f}, "
              f"stuck (|m|<0.5)={np.mean(M[-1] < 0.5):.3f}", flush=True)

    out = f"quench_ferro_L{L}_Tf{T_F}_{TAG}.npz"
    snap_t = sorted(SN[0].keys())
    np.savez(out, t=t_rec, T_starts=np.array(T_STARTS), E=np.array(Es), M=np.array(Ms),
             e_eq=e_eq, m_eq=m_eq, L=L, R=R, T_f=T_F,
             snap_t=np.array(snap_t), snaps=np.array([[sn[t] for t in snap_t] for sn in SN]))
    print("\nSaved", out)
