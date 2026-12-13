"""
Statistical strengthening of the main claims (used by export_web_data.py).

  latent      Cu3Au latent heat per site vs N, extrapolated to N -> infinity: dE = a + b/N
              (weighted least squares; error inflated by sqrt(chi2/dof) when chi2/dof > 1;
               the spread over the choice of T near Tc is reported as a systematic)
  exponents   bcc finite-size exponents: fit sensitivity to which sizes enter the fit
  binder_sq   square lattice Binder crossing 48 x 96 (long run), bootstrap over replicas
  hysteresis  loop width vs heating rate and lattice size, mean ± SE over replicas

Usage: python analyze_stats.py [latent|exponents|binder_sq|hysteresis|all]
"""
import glob
import os
import sys
import numpy as np
import analyze_stage1b as b

RNG = np.random.default_rng(12345)


def latent():
    res = b.first()
    if not res or len(res) < 3:
        return None
    out = dict(sizes=[], fits=[])
    for r in res:
        row = {f"{q['T']:.2f}": [q["dE"], q["dE_err"]] for q in r["rows"] if "dE" in q}
        out["sizes"].append(dict(L=r["L"], N=r["N"], dE=row))
    for Tsel in ("1.80", "1.81", "1.82"):
        pts = [(s["N"], *s["dE"][Tsel]) for s in out["sizes"] if Tsel in s["dE"]]
        if len(pts) < 3:
            continue
        N, y, s = (np.array(v, float) for v in zip(*pts))
        X = np.c_[np.ones_like(N), 1 / N]; W = np.diag(1 / s ** 2)
        cov = np.linalg.inv(X.T @ W @ X); p = cov @ X.T @ W @ y
        dof = len(y) - 2
        chi2 = float(np.sum(((y - X @ p) / s) ** 2))
        infl = max(1.0, np.sqrt(chi2 / dof)) if dof > 0 else 1.0
        out["fits"].append(dict(T=float(Tsel), a=float(p[0]), a_err=float(np.sqrt(cov[0, 0]) * infl),
                                b=float(p[1]), chi2=chi2, dof=dof, N=N.tolist(), y=y.tolist(), s=s.tolist()))
    a = np.array([f["a"] for f in out["fits"]])
    e = np.array([f["a_err"] for f in out["fits"]])
    main = [f for f in out["fits"] if abs(f["T"] - 1.81) < 1e-9][0]
    out.update(dE_inf=main["a"], stat=main["a_err"], sys=float((a.max() - a.min()) / 2),
               kJ_per_mol_atoms=main["a"] * 663 / 1.81 * 8.314462618 / 1000)
    print(f"\nlatent heat extrapolation: dE_inf = {out['dE_inf']:.4f} ± {out['stat']:.4f} (stat) ± {out['sys']:.4f} (choice of T)"
          f"  = {out['kJ_per_mol_atoms']:.2f} kJ/mol atoms")
    for f in out["fits"]:
        print(f"   T={f['T']:.2f}: a={f['a']:.4f} ± {f['a_err']:.4f}  chi2/dof={f['chi2']:.1f}/{f['dof']}")
    return out


def exponents():
    Ls_all = [L for L in (8, 12, 16, 20, 24) if b.have(f"fss_bcc_L{L}")]
    if len(Ls_all) < 4:
        return None
    rows = {}
    for L in Ls_all:
        s = b.load(f"fss_bcc_L{L}")
        p = s["PSI"].reshape(len(s["T"]), -1)
        rows[L] = (float(np.interp(b.TC_BCC, s["T"], s["psi"])),
                   float(np.interp(b.TC_BCC, s["T"], s["N"] * np.mean(p ** 2, 1) / s["T"])))
    sets = [("כל הגדלים", Ls_all), ("בלי הקטן ביותר", Ls_all[1:]), ("בלי הגדול ביותר", Ls_all[:-1])]
    out = []
    for name, Ls in sets:
        bn = b.fit_power(Ls, [rows[L][0] for L in Ls]); gn = b.fit_power(Ls, [rows[L][1] for L in Ls])
        out.append(dict(name=name, Ls=Ls, beta_nu=-bn[0], beta_nu_err=bn[1], gamma_nu=gn[0], gamma_nu_err=gn[1]))
        print(f"  {str(Ls):18s} beta/nu = {-bn[0]:.3f} ± {bn[1]:.3f}   gamma/nu = {gn[0]:.3f} ± {gn[1]:.3f}")
    return dict(fits=out, ref=b.EXP_3D)


def _binder(PSI):
    p = PSI.reshape(PSI.shape[0], -1)
    return 1 - np.mean(p ** 4, 1) / (3 * np.mean(p ** 2, 1) ** 2)


def _cross(T, a, c):
    d = a - c
    for k in range(len(T) - 1):
        if d[k] * d[k + 1] < 0:
            return T[k] + (T[k + 1] - T[k]) * d[k] / (d[k] - d[k + 1])
    return np.nan


def binder_sq(nboot=400):
    if not (b.have("sq_L48") and b.have("sq_L96_long_heat")):
        return None
    A, B = np.load("data/sq_L48.npz"), np.load("data/sq_L96_long_heat.npz")
    T = A["T"]
    Pa, Pb = A["PSI"], B["PSI"]
    t0 = _cross(T, _binder(Pa), _binder(Pb))
    bs = []
    for _ in range(nboot):
        ia = RNG.integers(0, Pa.shape[1], Pa.shape[1]); ib = RNG.integers(0, Pb.shape[1], Pb.shape[1])
        bs.append(_cross(T, _binder(Pa[:, ia]), _binder(Pb[:, ib])))
    bs = np.array(bs); bs = bs[np.isfinite(bs)]
    out = dict(Tc=float(t0), err=float(bs.std()), lo=float(np.percentile(bs, 2.5)), hi=float(np.percentile(bs, 97.5)),
               exact=2.2692, grid=float(T[1] - T[0]))
    print(f"\nsquare Binder 48x96: Tc = {t0:.4f} ± {out['err']:.4f}  95% [{out['lo']:.4f}, {out['hi']:.4f}]  (exact 2.2692)")
    return out


def _cross_first(T, y, thr, down):
    """First T where y crosses thr (downward if down, else upward), linear interpolation."""
    for i in range(1, len(y)):
        a, c = y[i - 1], y[i]
        if (down and a >= thr > c) or (not down and a < thr <= c):
            return T[i - 1] + (thr - a) * (T[i] - T[i - 1]) / (c - a)
    return np.nan


def _ms(x):
    x = np.asarray(x, float); x = x[np.isfinite(x)]
    return (float(x.mean()), float(x.std() / np.sqrt(len(x))), float(x.std()), int(len(x))) if len(x) else (None, None, None, 0)


def hysteresis():
    """Two criteria per replica:
       psi    : psi crosses 1/2 (blind to domains: several ordered domains cancel in psi)
       energy : the energy crosses the midpoint between its values at the two ends of the loop
                (domain walls cost little energy, so this also sees a multi-domain ordered state)"""
    files = sorted(glob.glob("data/hyst_*_L*_r*.npz"))
    if not files:
        return None
    runs = []
    for f in files:
        d = np.load(f, allow_pickle=True)
        T, P, E = d["T"], d["PSI"], d["E"]; n = len(T) // 2
        up, Pu, Pd, Eu, Ed = T[:n], P[:n], P[n:][::-1], E[:n], E[n:][::-1]
        R = P.shape[1]
        thr = 0.5 * (Eu[0].mean() + Eu[-1].mean())
        res = dict(kind=str(d["kind"]), L=int(d["L"]), N=int(d["N"]), rate=float(d["rate"]), R=R,
                   T=np.round(up, 4).tolist(),
                   psi_up=np.round(Pu.mean(1), 4).tolist(), psi_dn=np.round(Pd.mean(1), 4).tolist(),
                   e_up=np.round(Eu.mean(1), 4).tolist(), e_dn=np.round(Ed.mean(1), 4).tolist())

        # crossing of the replica-AVERAGED curve (a per-replica first crossing is biased by thermal noise
        # near Tc, most of all for the continuous transition); SE by bootstrap over replicas
        def loop_of(idx):
            h = _cross_first(up, Eu[:, idx].mean(1), thr, False)
            c = _cross_first(up[::-1], Ed[::-1][:, idx].mean(1), thr, True)
            return h, c
        h0, c0 = loop_of(np.arange(R))
        bs = np.array([loop_of(RNG.integers(0, R, R)) for _ in range(300)])
        se = lambda a: float(np.nanstd(a)) if np.isfinite(a).sum() > 20 else None
        fin = lambda v: float(v) if np.isfinite(v) else None
        res["e"] = dict(heat=(fin(h0), se(bs[:, 0])), cool=(fin(c0), se(bs[:, 1])),
                        width=(fin(h0 - c0), se(bs[:, 0] - bs[:, 1])),
                        reordered=int((Ed[0] < thr).sum()))          # energy back below the midpoint at 0.8 Tc
        runs.append(res)
    print("\nhysteresis loops: width = T(heat) - T(cool), mean ± SE over replicas  [n re-ordered / R]")
    for r in sorted(runs, key=lambda r: (r["kind"], r["L"], r["rate"])):
        e = r["e"]; w = e["width"]
        ws = f"{w[0]:.4f} ± {w[1]:.4f}" if w[0] is not None and w[1] is not None else "never re-ordered"
        print(f"  {r['kind']} L={r['L']:2d} rate={r['rate']:5.0f}:  heat {e['heat'][0]:.4f}  width {ws:22s} re-ordered {e['reordered']}/{r['R']}")
    return dict(runs=runs)


if __name__ == "__main__":
    what = sys.argv[1] if len(sys.argv) > 1 else "all"
    for name, f in (("latent", latent), ("exponents", exponents), ("binder_sq", binder_sq), ("hysteresis", hysteresis)):
        if what in (name, "all"):
            f()
