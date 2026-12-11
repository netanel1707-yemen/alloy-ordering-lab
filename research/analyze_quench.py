"""
Analyze quench_ferro_*.npz : relaxation curves, crossings, arrival times.

Usage: python analyze_quench.py quench_ferro_L64_Tf1.0.npz [more files...]
"""
import sys
import numpy as np
import matplotlib.pyplot as plt

M_ORDERED = 0.95          # replica counts as "arrived" when |m| exceeds this


def label(T):
    return "T_s = inf" if T > 50 else f"T_s = {T:.2f}"


def analyze(fname):
    d = np.load(fname)
    t, Ts, E, M = d["t"], d["T_starts"], d["E"], d["M"]
    e_eq, m_eq, L, R, T_f = float(d["e_eq"]), float(d["m_eq"]), int(d["L"]), int(d["R"]), float(d["T_f"])
    tt = np.maximum(t, 0.5)                                   # so t=0 shows on log axis
    print(f"\n=== {fname}:  L={L}  R={R}  T_f={T_f}")

    dE = E.mean(axis=2) - e_eq                                # excess energy, mean over replicas
    dE_err = E.std(axis=2) / np.sqrt(R)
    absm = M.mean(axis=2)
    absm_err = M.std(axis=2) / np.sqrt(R)
    arrived = np.maximum.accumulate(M > M_ORDERED, axis=1).mean(axis=2)  # fraction ordered by t

    # --- crossings of the mean excess energy (significant at 3 sigma)
    print("Crossings of <e>(t) between pairs (hotter below colder, >3 sigma):")
    found = False
    for a in range(len(Ts)):
        for b in range(a + 1, len(Ts)):                       # Ts[b] hotter than Ts[a]
            diff = dE[b] - dE[a]
            sig = np.sqrt(dE_err[a] ** 2 + dE_err[b] ** 2)
            lead = np.where(diff < -3 * sig)[0]
            if len(lead):
                found = True
                print(f"  {label(Ts[b])} ahead of {label(Ts[a])} for t in "
                      f"[{t[lead[0]]}, {t[lead[-1]]}]  (max gap {(-diff/sig).max():.1f} sigma)")
    if not found:
        print("  none")

    # --- arrival-time statistics
    print(f"Fraction of replicas with |m| > {M_ORDERED} by time t:")
    for k in [np.searchsorted(t, x) for x in (100, 300, 1000, 3000, t[-1])]:
        k = min(k, len(t) - 1)
        row = "  ".join(f"{arrived[n, k]:.3f}" for n in range(len(Ts)))
        print(f"  t={t[k]:6d}:  {row}")
    print("  columns:", ", ".join(label(T) for T in Ts))

    # --- plots
    fig, ax = plt.subplots(1, 3, figsize=(17, 5))
    cols = plt.cm.coolwarm(np.linspace(0, 1, len(Ts)))
    for n, T in enumerate(Ts):
        ax[0].plot(tt, dE[n], color=cols[n], label=label(T))
        ax[0].fill_between(tt, dE[n] - dE_err[n], dE[n] + dE_err[n], color=cols[n], alpha=.25)
        ax[1].plot(tt, absm[n], color=cols[n], label=label(T))
        ax[1].fill_between(tt, absm[n] - absm_err[n], absm[n] + absm_err[n], color=cols[n], alpha=.25)
        ax[2].plot(tt, arrived[n], color=cols[n], label=label(T))
    ax[0].set(xscale="log", yscale="log", xlabel="t (MC sweeps)", ylabel=r"$\langle e\rangle(t)-e_{eq}$",
              title="Excess energy (distance from equilibrium)")
    ax[1].set(xscale="log", xlabel="t (MC sweeps)", ylabel=r"$\langle |m| \rangle (t)$",
              title="Order parameter")
    ax[1].axhline(m_eq, c="k", ls=":", lw=1)
    ax[2].set(xscale="log", xlabel="t (MC sweeps)", ylabel="fraction",
              title=f"Fraction of replicas already ordered (|m|>{M_ORDERED})")
    ax[0].legend(fontsize=8)
    fig.suptitle(f"Quench of 2D Ising ferromagnet to T_f={T_f}  (L={L}, {R} replicas per T_s, Glauber)")
    fig.tight_layout()
    out = fname.replace(".npz", ".png")
    fig.savefig(out, dpi=110)
    print("Saved", out)


if __name__ == "__main__":
    for f in sys.argv[1:]:
        analyze(f)
