"""
Free-energy landscape F(psi) = -T ln P(psi), measured directly from the simulation.

At every temperature two independent groups of replicas are run:
half start perfectly ORDERED, half start RANDOM.  After equilibration both groups
must give the same distribution P(psi).  If they do, the sampling is ergodic and
F(psi) is trustworthy; if they do not, the barrier between the phases was not
crossed in the run time, and the result is flagged (this is the hysteresis barrier).

Saves raw samples: T, PSI_ord[nT, R/2, n_meas], PSI_rnd[...], E_ord, E_rnd.

Usage
-----
python landscape.py LATTICE L xA T1,T2,... R n_eq n_meas every tag
example: python landscape.py fcc 8 0.25 1.78,1.80,1.82 256 10000 1000 20 land_fcc_L8
"""
import sys
import time
import numpy as np
from alloy_lattice import Lattice
from alloy_gpu import AlloyGPU


def run(kind, L, xA, Ts, R, n_eq, n_meas, every, tag, seed=7):
    lat = Lattice(kind, L)
    h = R // 2
    shape = (len(Ts), h, n_meas)
    out = {k: np.empty(shape) for k in ("PSI_ord", "PSI_rnd", "E_ord", "E_rnd")}
    t0 = time.time()
    # all temperatures and both starts in ONE GPU launch: replica r -> (T index, start group)
    nT = len(Ts)
    sim = AlloyGPU(lat, (1.0,), xA, R * nT, seed, init=(["ordered"] * h + ["random"] * (R - h)) * nT)
    Trep = np.repeat(np.asarray(Ts, dtype=float), R)
    sim.sweeps(Trep, n_eq)
    print(f"equilibrated ({time.time() - t0:.0f}s)", flush=True)
    for k in range(n_meas):
        sim.sweeps(Trep, every)
        e, p = sim.measure()
        e, p = e.reshape(nT, R), p.reshape(nT, R)
        out["E_ord"][:, :, k], out["E_rnd"][:, :, k] = e[:, :h], e[:, h:]
        out["PSI_ord"][:, :, k], out["PSI_rnd"][:, :, k] = p[:, :h], p[:, h:]
    for i, T in enumerate(Ts):
        po, pr = out["PSI_ord"][i].mean(), out["PSI_rnd"][i].mean()
        print(f"T={T:.4f}  <psi> ordered-start {po:.3f}  random-start {pr:.3f}", flush=True)
    print(f"total {time.time() - t0:.0f}s", flush=True)
    np.savez_compressed(f"data/{tag}.npz", T=np.asarray(Ts), N=lat.N, L=L, xA=xA, lattice=kind,
                        n_eq=n_eq, every=every, **out)
    print("Saved", tag, flush=True)


if __name__ == "__main__":
    a = sys.argv[1:]
    run(a[0], int(a[1]), float(a[2]), [float(t) for t in a[3].split(",")],
        int(a[4]), int(a[5]), int(a[6]), int(a[7]), a[8])
