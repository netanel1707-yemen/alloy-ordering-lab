"""
Analysis of stage-1 alloy scans: Binder crossings, mean-field comparison, hysteresis.

Usage:  python analyze_alloy.py validate | fcc | tri
"""
import sys
import numpy as np
import matplotlib.pyplot as plt
from alloy_scan import stats
from bragg_williams import solve as bw_solve, transition_T as bw_Tc
from ising_core import yang_m, onsager_energy, TC

plt.rcParams.update({"figure.dpi": 110, "axes.grid": True, "grid.alpha": .3})


def load(tag):
    d = np.load(f"data/{tag}.npz", allow_pickle=True)
    s = stats(d["T"], d["E"], d["PSI"], int(d["N"]))
    s.update(T=d["T"], E=d["E"], PSI=d["PSI"], N=int(d["N"]), L=int(d["L"]))
    return s


def crossing(T, Ua, Ub):
    d = Ua - Ub
    for k in range(len(T) - 1):
        if d[k] * d[k + 1] < 0:
            return T[k] + (T[k + 1] - T[k]) * d[k] / (d[k] - d[k + 1])
    return np.nan


def binder_table(runs, name, ref):
    print(f"\n{name}: Binder-cumulant crossings (reference T_c = {ref})")
    Ls = sorted(runs)
    for a, b in zip(Ls[:-1], Ls[1:]):
        Tx = crossing(runs[a]["T"], runs[a]["U"], runs[b]["U"])
        print(f"   L={a:3d} x L={b:3d}:  T* = {Tx:.4f}   ({100*(Tx-ref)/ref:+.2f}%)")


def validate():
    sq = {L: load(f"sq_L{L}") for L in (24, 48, 96)}
    bcc = {L: load(f"bcc_L{L}") for L in (8, 12, 16)}
    binder_table(sq, "square x=1/2", round(TC, 4))
    binder_table(bcc, "bcc x=1/2", 6.3544)

    fig, ax = plt.subplots(2, 3, figsize=(15, 8.5))
    Tf = np.linspace(2.15, 2.40, 300)
    for L, s in sq.items():
        ax[0, 0].errorbar(s["T"], s["psi"], s["psi_err"], fmt="o-", ms=4, label=f"L={L}")
        ax[0, 1].plot(s["T"], s["U"], "o-", ms=4, label=f"L={L}")
        ax[0, 2].plot(s["T"], s["C"], "o-", ms=4, label=f"L={L}")
    ax[0, 0].plot(Tf, yang_m(Tf), "k-", lw=1.5, label="exact (Onsager/Yang)")
    for a in ax[0]:
        a.axvline(TC, c="k", ls=":", lw=1)
    ax[0, 0].set(title="2D square, x=1/2: order parameter", xlabel="T / J", ylabel=r"$\psi$")
    ax[0, 1].set(title="Binder cumulant: crossing = T_c", xlabel="T / J", ylabel="U")
    ax[0, 2].set(title="Specific heat (grows with L: divergence)", xlabel="T / J", ylabel="C / N")

    Tb = np.linspace(6.05, 8.2, 300)
    _, psi_bw = bw_solve(Tb, 2, 8, 0.5)
    for L, s in bcc.items():
        ax[1, 0].errorbar(s["T"], s["psi"], s["psi_err"], fmt="o-", ms=4, label=f"L={L}")
        ax[1, 1].plot(s["T"], s["U"], "o-", ms=4, label=f"L={L}")
        ax[1, 2].plot(s["T"], s["C"], "o-", ms=4, label=f"L={L}")
    ax[1, 0].plot(Tb, psi_bw, "k--", lw=1.5, label="Bragg–Williams")
    for a in ax[1]:
        a.axvline(6.3544, c="k", ls=":", lw=1)
    ax[1, 0].set(title="3D bcc (CuZn, B2): order parameter", xlabel="T / J", ylabel=r"$\psi$")
    ax[1, 1].set(title="Binder cumulant", xlabel="T / J", ylabel="U")
    ax[1, 2].set(title="Specific heat", xlabel="T / J", ylabel="C / N")
    for a in ax.ravel():
        a.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig("results/alloy_validate_square_bcc.png")
    print("saved results/alloy_validate_square_bcc.png")


def fcc():
    fig, ax = plt.subplots(1, 3, figsize=(16, 5))
    Tf = np.linspace(1.5, 3.4, 400)
    e_bw, psi_bw = bw_solve(Tf, 4, 12, 0.25)
    for L, c in ((8, "C0"), (12, "C3")):
        h, k = load(f"fcc_L{L}_heat"), load(f"fcc_L{L}_cool")
        ax[0].plot(h["T"], h["psi"], "o-", c=c, ms=4, label=f"L={L} heating")
        ax[0].plot(k["T"], k["psi"], "s--", c=c, ms=4, mfc="none", label=f"L={L} cooling")
        ax[1].plot(h["T"], h["e"], "o-", c=c, ms=4, label=f"L={L} heating")
        ax[1].plot(k["T"], k["e"], "s--", c=c, ms=4, mfc="none", label=f"L={L} cooling")
        ax[2].plot(h["T"], h["C"], "o-", c=c, ms=4, label=f"L={L} heating")
        print(f"L={L}: heating jump near T where psi falls below 0.4: "
              f"{h['T'][np.argmax(h['psi'] < 0.4)]:.3f};  cooling: "
              f"{k['T'][::-1][np.argmax(k['psi'][::-1] > 0.4)]:.3f}")
    ax[0].plot(Tf, psi_bw, "k--", lw=1.2, label=f"Bragg–Williams (T_c={bw_Tc(4, 12, 0.25):.2f})")
    for a in ax:
        a.axvline(1.81, c="gray", ls=":", lw=1)
    ax[0].set(title="fcc x=1/4 (Cu3Au, L1$_2$): order parameter JUMPS", xlabel="T / J", ylabel=r"$\psi$", xlim=(1.5, 3.4))
    ax[1].set(title="Energy jumps = latent heat; hysteresis", xlabel="T / J", ylabel="e / J", xlim=(1.5, 2.1))
    ax[2].set(title="Specific heat", xlabel="T / J", ylabel="C / N", xlim=(1.5, 2.1))
    for a in ax:
        a.legend(fontsize=8)
    fig.tight_layout()
    fig.savefig("results/alloy_fcc_hysteresis.png")
    print("saved results/alloy_fcc_hysteresis.png")


def tri():
    s = load("tri_L48_coarse")
    Tf = np.linspace(1.0, 3.0, 400)
    _, psi_bw = bw_solve(Tf, 3, 6, 1 / 3)
    fig, ax = plt.subplots(1, 2, figsize=(11, 4.5))
    ax[0].errorbar(s["T"], s["psi"], s["psi_err"], fmt="o-", ms=4, label="Monte Carlo L=48")
    ax[0].plot(Tf, psi_bw, "k--", label=f"Bragg–Williams (jump at {bw_Tc(3, 6, 1/3):.2f})")
    ax[1].plot(s["T"], s["C"], "o-", ms=4)
    ax[0].set(title="triangular x=1/3: order parameter", xlabel="T / J", ylabel=r"$\psi$")
    ax[1].set(title="Specific heat", xlabel="T / J", ylabel="C / N")
    ax[0].legend()
    fig.tight_layout()
    fig.savefig("results/alloy_tri_coarse.png")
    print("saved results/alloy_tri_coarse.png")


if __name__ == "__main__":
    {"validate": validate, "fcc": fcc, "tri": tri}[sys.argv[1]]()
