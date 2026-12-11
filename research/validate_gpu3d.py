"""
Validate the 3D GPU code against literature values (no exact solution in 3D):
 1. energy per spin at T_c vs u_c = -0.9906
 2. Binder cumulant U4 = 1 - <m^4>/(3<m^2>^2) for several L:
    the curves must cross near T_c = 4.5115
"""
import time
import numpy as np
from ising_gpu3d import GPUIsing3D, TC3D, UC3D

J = 1.0
print(f"Reference (literature): T_c = {TC3D},  u_c = {UC3D}\n")

Ts = [4.40, 4.45, 4.48, 4.50, 4.51, 4.52, 4.54, 4.57, 4.62]
res = {}
for L in (8, 12, 16, 24):
    R = 4096 if L <= 16 else 2048
    row = []
    t0 = time.time()
    for n, T in enumerate(Ts):
        sim = GPUIsing3D(R, L, seed=900 + 31 * n + L, init="ordered")
        sim.wolff(T, J, 600)
        sim.glauber(T, J, 0.0, 20)
        sim.wolff(T, J, 200)
        e, m = sim.measure(J, 0.0)
        U4 = 1 - np.mean(m ** 4) / (3 * np.mean(m ** 2) ** 2)
        row.append((T, e.mean(), e.std() / np.sqrt(R), U4))
    res[L] = row
    print(f"L={L:3d} ({time.time()-t0:.0f}s)")
    for T, e, de, U4 in row:
        print(f"   T={T:.2f}  e={e:+.4f}+-{de:.4f}  U4={U4:.4f}")

# crossing of U4(L=12) and U4(L=24) by linear interpolation
def crossing(La, Lb):
    a = np.array([r[3] for r in res[La]]); b = np.array([r[3] for r in res[Lb]])
    d = a - b
    for k in range(len(Ts) - 1):
        if d[k] * d[k + 1] < 0:
            return Ts[k] + (Ts[k + 1] - Ts[k]) * d[k] / (d[k] - d[k + 1])
    return None

print()
for La, Lb in ((8, 16), (12, 24), (16, 24)):
    print(f"Binder crossing L={La} vs L={Lb}:  T* = {crossing(La, Lb)}")
