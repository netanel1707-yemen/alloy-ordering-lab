"""
Equilibrium snapshots of the square-lattice alloy (x = 1/2) along the temperature axis,
for the "film strip" in the teaching tool.

For every T/Tc a few replicas are equilibrated (ordered start below Tc, random start above,
so no long-lived anti-phase domains from the start-up), and the replica whose order
parameter is closest to the median is kept: a typical picture, not a lucky one.

Each site is stored as its *staggered* value  sigma * (-1)^(i+j):
  0 / 1  =  which of the two checkerboard arrangements this site agrees with.
An ordered region is then one solid colour, two anti-phase domains are two colours,
and the disordered phase is salt-and-pepper.

Dense version (16 temperatures) for the hover read-out on the main graph.
Output: data/snapshots_dense.json  {L, Tc, frames: [{f, T, psi, psi_mean, bits(base64)}]}
"""
import base64
import json
import numpy as np
from alloy_lattice import Lattice
from alloy_gpu import AlloyGPU

TC = 2.269185
L = 128
# T/Tc of the frames. Not closer than 3-5% to Tc: there the correlation length exceeds a
# finite lattice and it looks ordered on both sides (seen with L=64 at 1.01 Tc).
PLAN = [0.3, 0.5, 0.65, 0.8, 0.88, 0.93, 0.96, 0.98, 1.0, 1.02, 1.05, 1.1, 1.2, 1.4, 1.7, 2.2]
SWEEPS = 40000          # > relaxation time at Tc for L=128 (~ L^2.2 ~ 4e4)
REPS = 8


def main():
    lat = Lattice("square", L)
    i, j = np.divmod(np.arange(lat.N), L)
    stag = np.where((i + j) % 2 == 0, 1, -1)
    frames = []
    # all frames in one GPU launch (one temperature per group of replicas)
    init = sum((["ordered" if f <= 1 else "random"] * REPS for f in PLAN), [])
    sim = AlloyGPU(lat, (1.0,), 0.5, REPS * len(PLAN), 100, init=init)
    sim.sweeps(np.repeat(np.array(PLAN) * TC, REPS), SWEEPS)
    _, psi_all = sim.measure()
    for k, f in enumerate(PLAN):
        T = f * TC
        psi = psi_all[k * REPS:(k + 1) * REPS]
        r = int(np.argmin(np.abs(psi - np.median(psi))))
        s = sim.snapshot(k * REPS + r).astype(int)
        bits = ((s * stag) > 0).astype(np.uint8)
        frames.append({"f": f, "T": round(T, 4), "psi": round(float(psi[r]), 3),
                       "psi_mean": round(float(psi.mean()), 3),
                       "bits": base64.b64encode(np.packbits(bits).tobytes()).decode()})
        print(f"T/Tc={f:<5} T={T:.3f}  psi(kept)={psi[r]:.3f}  psi(mean of 16)={psi.mean():.3f}", flush=True)
    with open("data/snapshots_dense.json", "w") as fh:
        json.dump({"L": L, "Tc": TC, "frames": frames}, fh)
    print("Saved data/snapshots_dense.json")


if __name__ == "__main__":
    main()
