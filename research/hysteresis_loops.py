"""
Hysteresis loops with statistics (GPU).

R independent replicas start perfectly ordered at T_lo, are heated in small steps to T_hi,
then cooled back at the same rate. After every step psi and the energy are measured for
every replica, so every replica gives its own loop.

Per replica:  T_heat = where psi first drops below 1/2 on heating,
              T_cool = where psi first rises above 1/2 on cooling (NaN if it never does),
              width  = T_heat - T_cool.
Reported: mean, standard error and SD over replicas, and how many replicas re-ordered.

The rate is given as sweeps (MCS) per 0.01*Tc, the same unit the browser loop uses.

Usage:
  python hysteresis_loops.py LATTICE L xA Tc RATE [R] [tag]
  python hysteresis_loops.py fcc 12 0.25 1.81 100 256 hyst_fcc_L12_r100
"""
import sys
import time
import numpy as np
from alloy_lattice import Lattice
from alloy_gpu import AlloyGPU

LO, HI, STEP = 0.80, 1.25, 0.005          # in units of Tc


def crossing(tr, y, up):
    """First temperature where y crosses 1/2 (downward if up, else upward); linear interpolation."""
    for i in range(1, len(y)):
        a, b = y[i - 1], y[i]
        if (up and a >= 0.5 > b) or (not up and a < 0.5 <= b):
            return tr[i - 1] + (0.5 - a) * (tr[i] - tr[i - 1]) / (b - a)
    return np.nan


def main():
    a = sys.argv[1:]
    kind, L, xA, Tc, rate = a[0], int(a[1]), float(a[2]), float(a[3]), float(a[4])
    R = int(a[5]) if len(a) > 5 else 256
    tag = a[6] if len(a) > 6 else f"hyst_{kind}_L{L}_r{int(rate)}"
    lat = Lattice(kind, L)
    sim = AlloyGPU(lat, [1.0], xA, R, seed=int(1000 * rate) + L, init="ordered")
    up = np.round(np.arange(LO, HI + 1e-9, STEP), 4)
    tr = np.r_[up, up[::-1]]                          # heating leg, then cooling leg
    per_step = max(1, int(round(rate * STEP / 0.01)))
    PSI = np.empty((len(tr), R)); E = np.empty((len(tr), R))
    t0 = time.time()
    sim.sweeps(LO * Tc, 4 * per_step)                 # settle at the start temperature
    for k, t in enumerate(tr):
        sim.sweeps(t * Tc, per_step)
        E[k], PSI[k] = sim.measure()
    n = len(up)
    th = np.array([crossing(up, PSI[:n, r], True) for r in range(R)])
    tc = np.array([crossing(up[::-1], PSI[n:, r], False) for r in range(R)])
    w = th - tc
    ok = np.isfinite(w)
    print(f"[hyst] {kind} L={L} N={lat.N} xA={xA} rate={rate} MCS/0.01Tc ({per_step}/step) R={R} "
          f"{time.time()-t0:.0f}s")
    print(f"  heat: {np.nanmean(th):.4f} ± {np.nanstd(th)/np.sqrt(np.isfinite(th).sum()):.4f}  "
          f"cool: {np.nanmean(tc):.4f} ± {np.nanstd(tc)/np.sqrt(np.isfinite(tc).sum()):.4f}  "
          f"width: {np.nanmean(w):.4f} ± {np.nanstd(w)/np.sqrt(ok.sum()):.4f} (SD {np.nanstd(w):.4f})  "
          f"re-ordered {ok.sum()}/{R}", flush=True)
    np.savez(f"data/{tag}.npz", T=tr, PSI=PSI, E=E, th=th, tc=tc, rate=rate, L=L, N=lat.N,
             kind=kind, xA=xA, Tc=Tc, per_step=per_step)


if __name__ == "__main__":
    main()
