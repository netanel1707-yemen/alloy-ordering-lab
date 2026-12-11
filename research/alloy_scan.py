"""
Temperature scan of a binary alloy (GPU, fixed composition, Kawasaki swaps).

Modes
-----
heat   : start perfectly ordered at the lowest T, step UP in T, carrying the configuration
cool   : start random at the highest T, step DOWN in T, carrying the configuration
indep  : every T independent; half the replicas start ordered, half random
         (shows both phases / double peaks near a first-order transition)
pheat / pcool / pindep : ALL temperatures run at once in one GPU launch (fills the GPU).
         pheat = every T starts ordered, pcool = every T starts random,
         pindep = half ordered / half random at every T. Same statistics as running each T
         separately from that start; no configuration is carried from one T to the next.

Saves raw samples to <tag>.npz: T, E[nT, R, nmeas], PSI[nT, R, nmeas] (+ metadata),
and prints a summary table: <e>, C, <psi>, chi, Binder U.

Usage
-----
python alloy_scan.py LATTICE L xA J1[,J2,J3] Tmin Tmax nT MODE [R] [n_eq] [n_meas] [every] [tag]
example:  python alloy_scan.py bcc 12 0.5 1 5.8 7.0 13 indep 512 800 100 4 bcc_L12
"""
import sys
import time
import numpy as np
from alloy_lattice import Lattice
from alloy_gpu import AlloyGPU


def stats(T, E, PSI, N):
    """Per-temperature averages over replicas and time samples."""
    e = E.reshape(len(T), -1)
    p = PSI.reshape(len(T), -1)
    out = {
        "e": e.mean(1),
        "e_err": e.std(1) / np.sqrt(E.shape[1]),            # replicas are independent
        "C": N * e.var(1) / T ** 2,
        "psi": p.mean(1),
        "psi_err": p.std(1) / np.sqrt(E.shape[1]),
        "chi": N * p.var(1) / T,
        "U": 1 - np.mean(p ** 4, 1) / (3 * np.mean(p ** 2, 1) ** 2),
    }
    return out


def run(kind, L, xA, J, Ts, mode, R=512, n_eq=800, n_meas=100, every=4, seed=1, verbose=True):
    lat = Lattice(kind, L)
    Ts = np.asarray(Ts, dtype=float)
    order = np.argsort(Ts) if mode != "cool" else np.argsort(Ts)[::-1]
    E = np.empty((len(Ts), R, n_meas))
    PSI = np.empty((len(Ts), R, n_meas))
    sim = None
    if mode in ("pheat", "pcool", "pindep"):
        nT = len(Ts)
        start = {"pheat": ["ordered"] * R, "pcool": ["random"] * R,
                 "pindep": ["ordered"] * (R // 2) + ["random"] * (R - R // 2)}[mode]
        sim = AlloyGPU(lat, J, xA, R * nT, seed, init=start * nT)
        Trep = np.repeat(Ts, R)                       # replica r -> temperature Ts[r // R]
        t0 = time.time()
        sim.sweeps(Trep, n_eq)
        for m in range(n_meas):
            sim.sweeps(Trep, every)
            e, p = sim.measure()
            E[:, :, m] = e.reshape(nT, R)
            PSI[:, :, m] = p.reshape(nT, R)
        if verbose:
            for k, T in enumerate(Ts):
                e, p = E[k].ravel(), PSI[k].ravel()
                print(f"  T={T:7.4f}  <e>={e.mean():+.5f}  C={lat.N*e.var()/T**2:8.3f}  "
                      f"<psi>={p.mean():.4f}  chi={lat.N*p.var()/T:9.3f}  "
                      f"U={1-np.mean(p**4)/(3*np.mean(p**2)**2):.4f}", flush=True)
            print(f"  all {nT} temperatures together: {time.time()-t0:.1f}s", flush=True)
        return lat, Ts, E, PSI
    if mode == "heat":
        sim = AlloyGPU(lat, J, xA, R, seed, init="ordered")
    elif mode == "cool":
        sim = AlloyGPU(lat, J, xA, R, seed, init="random")
    for n, k in enumerate(order):
        T = Ts[k]
        t0 = time.time()
        if mode == "indep":
            half = R // 2
            a = AlloyGPU(lat, J, xA, half, seed + 7919 * n, init="ordered")
            b = AlloyGPU(lat, J, xA, R - half, seed + 7919 * n + 1, init="random")
            parts = []
            for s in (a, b):
                s.sweeps(T, n_eq)
                parts.append(s)
            for m in range(n_meas):
                es, ps = [], []
                for s in parts:
                    s.sweeps(T, every)
                    e, p = s.measure()
                    es.append(e); ps.append(p)
                E[k, :, m] = np.concatenate(es)
                PSI[k, :, m] = np.concatenate(ps)
        else:
            sim.sweeps(T, n_eq)
            for m in range(n_meas):
                sim.sweeps(T, every)
                E[k, :, m], PSI[k, :, m] = sim.measure()
        if verbose:
            e, p = E[k].ravel(), PSI[k].ravel()
            print(f"  T={T:7.4f}  <e>={e.mean():+.5f}  C={lat.N*e.var()/T**2:8.3f}  "
                  f"<psi>={p.mean():.4f}  chi={lat.N*p.var()/T:9.3f}  "
                  f"U={1-np.mean(p**4)/(3*np.mean(p**2)**2):.4f}  ({time.time()-t0:.1f}s)", flush=True)
    return lat, Ts, E, PSI


if __name__ == "__main__":
    a = sys.argv[1:]
    kind, L, xA = a[0], int(a[1]), float(a[2])
    J = [float(v) for v in a[3].split(",")]
    Ts = np.linspace(float(a[4]), float(a[5]), int(a[6]))
    mode = a[7]
    R = int(a[8]) if len(a) > 8 else 512
    n_eq = int(a[9]) if len(a) > 9 else 800
    n_meas = int(a[10]) if len(a) > 10 else 100
    every = int(a[11]) if len(a) > 11 else 4
    tag = a[12] if len(a) > 12 else f"{kind}_L{L}_x{xA}_{mode}"
    print(f"[alloy] {kind} L={L} xA={xA} J={J} mode={mode} R={R} n_eq={n_eq} "
          f"n_meas={n_meas}x{every}")
    lat, Ts, E, PSI = run(kind, L, xA, J, Ts, mode, R, n_eq, n_meas, every)
    print(f"  N={lat.N}")
    np.savez(f"data/{tag}.npz", T=Ts, E=E, PSI=PSI, N=lat.N, L=L, xA=xA, J=np.array(J),
             kind=kind, mode=mode)
    print(f"Saved data/{tag}.npz")
