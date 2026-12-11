"""
Stage 1b analysis: broader GPU experiments.

  fss     bcc (CuZn) finite-size scaling at T_c = 6.3544:
            psi(T_c) ~ L^(-beta/nu),  chi_max ~ L^(gamma/nu)     (3D Ising: 0.518, 1.964)
  first   fcc A3B (Cu3Au) first-order test with half ordered / half random starts:
            energy gap between the two phases (latent heat per site) vs L  -> must stay finite
  pd      T–x phase diagrams (fcc, bcc) from the specific-heat maximum
  tri     triangular 1/3: Binder crossings + heat/cool comparison for L = 24, 48, 72

Usage: python analyze_stage1b.py fss|first|pd|tri|all      (functions are also used by export_web_data.py)
"""
import os
import sys
import numpy as np
import matplotlib.pyplot as plt
from alloy_scan import stats

plt.rcParams.update({"figure.dpi": 110, "axes.grid": True, "grid.alpha": .3})
TC_BCC = 6.3544
EXP_3D = {"beta/nu": 0.5182, "gamma/nu": 1.9637}


def have(tag):
    return os.path.exists(f"data/{tag}.npz")


def load(tag):
    d = np.load(f"data/{tag}.npz", allow_pickle=True)
    s = stats(d["T"], d["E"], d["PSI"], int(d["N"]))
    s.update(T=d["T"], E=d["E"], PSI=d["PSI"], N=int(d["N"]), L=int(d["L"]), xA=float(d["xA"]))
    return s


def fit_power(L, y):
    """slope of log y vs log L, with a jackknife error over sizes."""
    L, y = np.log(np.asarray(L, float)), np.log(np.asarray(y, float))
    p = np.polyfit(L, y, 1)[0]
    jk = [np.polyfit(np.delete(L, i), np.delete(y, i), 1)[0] for i in range(len(L))] if len(L) > 2 else [p]
    n = len(jk)
    err = np.sqrt((n - 1) / n * np.sum((np.array(jk) - np.mean(jk)) ** 2)) if n > 1 else np.nan
    return float(p), float(err)


# ---------------------------------------------------------------------------- bcc FSS
def fss():
    Ls = [L for L in (8, 12, 16, 20, 24) if have(f"fss_bcc_L{L}")]
    if len(Ls) < 3:
        return None
    rows = []
    for L in Ls:
        s = load(f"fss_bcc_L{L}")
        psi_c = float(np.interp(TC_BCC, s["T"], s["psi"]))
        # chi' = N <psi^2> / T at T_c (finite-size magnitude, standard for FSS)
        p = s["PSI"].reshape(len(s["T"]), -1)
        chi_c = float(np.interp(TC_BCC, s["T"], s["N"] * np.mean(p ** 2, 1) / s["T"]))
        rows.append(dict(L=L, N=s["N"], psi_c=psi_c, chi_c=chi_c, chi_max=float(s["chi"].max()), C_max=float(s["C"].max())))
    bnu = fit_power(Ls, [r["psi_c"] for r in rows])
    gnu = fit_power(Ls, [r["chi_c"] for r in rows])
    out = dict(rows=rows, beta_nu=-bnu[0], beta_nu_err=bnu[1], gamma_nu=gnu[0], gamma_nu_err=gnu[1], ref=EXP_3D)
    print("\nbcc finite-size scaling at T_c = 6.3544")
    for r in rows:
        print(f"  L={r['L']:3d} N={r['N']:6d}  psi(Tc)={r['psi_c']:.4f}  chi'(Tc)={r['chi_c']:9.2f}  C_max={r['C_max']:.3f}")
    print(f"  beta/nu  = {out['beta_nu']:.3f} ± {out['beta_nu_err']:.3f}   (3D Ising 0.518, mean field 1)")
    print(f"  gamma/nu = {out['gamma_nu']:.3f} ± {out['gamma_nu_err']:.3f}   (3D Ising 1.964, mean field 2)")
    return out


# ---------------------------------------------------------------------------- fcc first order
def first():
    Ls = [L for L in (8, 12, 16, 20) if have(f"first_fcc_L{L}")]
    if not Ls:
        return None
    res = []
    for L in Ls:
        s = load(f"first_fcc_L{L}")
        E = s["E"]                      # (nT, R, n_meas): first half ordered start, second half random start
        R = E.shape[1]; h = R // 2
        eo = E[:, :h].mean((1, 2)); ed = E[:, h:].mean((1, 2))
        # classify every replica by its time-averaged energy relative to the gap midpoint
        mid = 0.5 * (eo + ed)
        er = E.mean(2)
        f_ord = (er < mid[:, None]).mean(1)             # fraction of replicas in the ordered phase
        res.append(dict(L=L, N=s["N"], T=s["T"].tolist(), e_ord=eo.tolist(), e_dis=ed.tolist(),
                        gap=(ed - eo).tolist(), f_ord=f_ord.tolist(),
                        psi_ord=s["PSI"][:, :h].mean((1, 2)).tolist(), psi_dis=s["PSI"][:, h:].mean((1, 2)).tolist()))
    print("\nfcc A3B: energy gap between ordered-start and random-start replicas (latent heat per site)")
    for r in res:
        T = np.array(r["T"]); g = np.array(r["gap"])
        k = int(np.argmin(abs(T - 1.82)))
        print(f"  L={r['L']:3d} N={r['N']:6d}  gap(T={T[k]:.3f}) = {g[k]:.4f}   f_ord: " +
              " ".join(f"{f:.2f}" for f in r["f_ord"]))
    return res


# ---------------------------------------------------------------------------- phase diagrams
def pd():
    out = {}
    for lat, xs in (("fcc", (0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.45, 0.50)), ("bcc", (0.20, 0.30, 0.40, 0.50))):
        pts = []
        for x in xs:
            tag = f"pd_{lat}_x{x:.2f}"
            if not have(tag):
                continue
            s = load(tag)
            k = int(np.argmax(s["C"]))
            pts.append(dict(x=x, Tc=float(s["T"][k]), dT=float(s["T"][1] - s["T"][0]), T=s["T"].tolist(), psi=s["psi"].tolist(), C=s["C"].tolist()))
        if pts:
            out[lat] = pts
            print(f"\n{lat} phase diagram (T at C_max, grid step {pts[0]['dT']:.2f}):")
            for p in pts:
                print(f"  x={p['x']:.2f}  Tc ≈ {p['Tc']:.2f}")
    return out or None


# ---------------------------------------------------------------------------- triangular
def tri():
    runs = {}
    for L in (24, 48, 72):
        if have(f"tri_L{L}_heat"):
            runs[L] = {m: load(f"tri_L{L}_{m}") for m in ("heat", "cool") if have(f"tri_L{L}_{m}")}
    if not runs:
        return None
    out = dict(sizes={})
    print("\ntriangular x=1/3:")
    for L, d in runs.items():
        h = d["heat"]
        entry = dict(T=h["T"].tolist(), psi_heat=h["psi"].tolist(), U=h["U"].tolist(), C=h["C"].tolist(), e_heat=h["e"].tolist())
        if "cool" in d:
            entry.update(psi_cool=d["cool"]["psi"].tolist(), e_cool=d["cool"]["e"].tolist())
            gap = np.max(np.abs(d["cool"]["e"] - h["e"]))
            entry["max_heat_cool_gap"] = float(gap)
        out["sizes"][L] = entry
        print(f"  L={L}: C_max={h['C'].max():.2f} at T={h['T'][np.argmax(h['C'])]:.3f}" +
              (f"   max|e_heat - e_cool| = {entry['max_heat_cool_gap']:.4f}" if "cool" in d else ""))
    Ls = sorted(runs)
    cr = []
    for a, b in zip(Ls[:-1], Ls[1:]):
        Ta, Ua, Ub = runs[a]["heat"]["T"], runs[a]["heat"]["U"], runs[b]["heat"]["U"]
        d = Ua - Ub
        for k in range(len(Ta) - 1):
            if d[k] * d[k + 1] < 0:
                Tx = Ta[k] + (Ta[k + 1] - Ta[k]) * d[k] / (d[k] - d[k + 1]); cr.append((a, b, float(Tx)))
                print(f"  Binder crossing L={a} x L={b}: T* = {Tx:.4f}")
                break
    out["crossings"] = cr
    return out


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    for name, f in (("fss", fss), ("first", first), ("pd", pd), ("tri", tri)):
        if what in (name, "all"):
            f()
