"""
Validate the GPU code:
 1. equilibrium energy and |m| vs exact Onsager/Yang (L=64)
 2. speed (spin-flip attempts per second)
"""
import time
import numpy as np
from ising_core import onsager_energy, yang_m
from ising_gpu import GPUIsing

L, R, J = 64, 1024, 1.0
print(f"Equilibrium check, L={L}, {R} replicas (Wolff + Glauber):")
print("   T     e_GPU            e_exact    |m|_GPU   |m|_exact")
for n, T in enumerate([1.5, 2.0, 2.2, 2.5, 3.0, 4.0]):
    sim = GPUIsing(R, L, seed=77 + n, init="ordered" if T < 2.27 else "random")
    sim.wolff(T, J, 2000)
    sim.glauber(T, J, 0.0, 300)
    e, m = sim.measure(J, 0.0)
    print(f"  {T:.1f}   {e.mean():+.4f}+-{e.std()/np.sqrt(R):.4f}   {float(onsager_energy(T)):+.4f}"
          f"    {np.abs(m).mean():.4f}    {float(yang_m(T)):.4f}")

print("\nSpeed test (Glauber, T=1):")
for R in (1024, 4096, 8192):
    sim = GPUIsing(R, L, seed=1)
    sim.glauber(1.0, J, 0.0, 2)                    # warm-up / compile
    t0 = time.time()
    sim.glauber(1.0, J, 0.0, 50)
    dt = time.time() - t0
    print(f"  R={R:5d}: {R*L*L*50/dt/1e9:.2f} x 10^9 flip attempts / s")
