"""
Critical slowing down: integrated autocorrelation time of the order parameter vs temperature,
square-lattice alloy (x = 1/2), same Kawasaki dynamics (global swaps) as the teaching tool.

For each T, R replicas are equilibrated, then psi is recorded after every sweep for n_rec sweeps.
tau_int = 1/2 + sum_t rho(t), summed with Sokal's automatic window (stop at t >= 6 tau).
Output: data/autocorr.json  {Tc, runs: [{L, T: [...], tau_psi: [...], tau_e: [...]}]}
"""
import json, sys, time
import numpy as np
from alloy_lattice import Lattice
from alloy_gpu import AlloyGPU

TC = 2.269185
FR = [0.7, 0.8, 0.88, 0.94, 0.97, 1.0, 1.03, 1.06, 1.12, 1.2, 1.35, 1.6]


def tau_int(x):
    """x: (R, n) time series -> replica-averaged integrated autocorrelation time (sweeps)."""
    x = x - x.mean(axis=1, keepdims=True)
    n = x.shape[1]
    f = np.fft.rfft(x, 2 * n, axis=1)
    ac = np.fft.irfft(f * np.conj(f), axis=1)[:, :n].mean(axis=0)
    if ac[0] <= 0:
        return float('nan')
    rho = ac / ac[0]
    tau = 0.5
    for t in range(1, n):
        tau += rho[t]
        if t >= 6 * tau:
            break
    return float(tau)


def run(L, R, n_eq, n_rec):
    lat = Lattice("square", L)
    Ts = np.array(FR) * TC
    nT = len(Ts)
    sim = AlloyGPU(lat, (1.0,), 0.5, R * nT, 11, init=["ordered"] * (R * nT))
    Trep = np.repeat(Ts, R)
    t0 = time.time()
    sim.sweeps(Trep, n_eq)
    P = np.empty((nT, R, n_rec)); E = np.empty((nT, R, n_rec))
    for m in range(n_rec):
        sim.sweeps(Trep, 1)
        e, p = sim.measure()
        P[:, :, m] = p.reshape(nT, R); E[:, :, m] = e.reshape(nT, R)
    tp = [tau_int(P[k]) for k in range(nT)]
    te = [tau_int(E[k]) for k in range(nT)]
    for k in range(nT):
        print(f"  L={L} T/Tc={FR[k]:<5} tau_psi={tp[k]:8.1f}  tau_e={te[k]:7.1f}", flush=True)
    print(f"  L={L} done in {time.time()-t0:.0f}s", flush=True)
    return {"L": L, "T": [round(float(t), 4) for t in Ts], "f": FR,
            "tau_psi": [round(v, 2) for v in tp], "tau_e": [round(v, 2) for v in te]}


if __name__ == "__main__":
    runs = [run(32, 128, 20000, 6000), run(64, 64, 40000, 8000)]
    with open("data/autocorr.json", "w") as fh:
        json.dump({"Tc": TC, "dynamics": "Kawasaki, global swaps", "runs": runs}, fh)
    print("Saved data/autocorr.json")
