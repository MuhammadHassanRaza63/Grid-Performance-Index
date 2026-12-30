
"""Build the executive cross-KPI layer from the supplied source workbooks."""
import numpy as np
import pandas as pd

from monthly_update import sources

LABELS = sources.MON[:min(10, sources.month_no("grid"))]     # the availability file ends in Oct-26
MONTHS = [m.lower() for m in LABELS]

def build_executive(rcto_xlsx, ofc_xlsx, availability_xlsx):
    av_cols = ["site_id","sub_region"] + [f"{p}_{m}_{y}" for p in ("avail","ls") for y in (2025,2026) for m in MONTHS]
    av = pd.read_excel(availability_xlsx, usecols=av_cols)
    from grid_report.tracker import apply_grid_ls   # Aug-26 load shedding from the Grid Tracker
    apply_grid_ls(av)
    ofc_cols = ["Year","Date","Month","Duration","OFC / Non OFC","RCA","Delay Reason","Sub-Region","OFC Vendor"]
    ofc = pd.read_excel(ofc_xlsx, usecols=ofc_cols)
    crr_cols = ["ACCEPTTIME","Routing Team","Resolution Status","Site ID","MSISDN","Closure State","SN","ServiceTitle"]
    crr = pd.read_excel(rcto_xlsx, sheet_name="CRR - E2E & REGIONS", usecols=crr_cols)
    crs = pd.read_excel(rcto_xlsx, sheet_name="CRS - E2E & REGIONS", usecols=["SN"])
    crr_nomc = pd.read_excel(rcto_xlsx, sheet_name="CRR - NOMC", usecols=["SN"])
    cpm = pd.read_excel(rcto_xlsx, sheet_name="CPM - NOMC-E2E-REGIONS", usecols=["SN"])
    availability, load_shedding = {}, {}
    for year in [2025, 2026]:
        availability[str(year)] = []
        load_shedding[str(year)] = []
        for m, label in zip(MONTHS, LABELS):
            a, l = f"avail_{m}_{year}", f"ls_{m}_{year}"
            availability[str(year)].append({"month":label,"mean":round(float(av[a].mean()),3),"sites":int(av[a].notna().sum())})
            load_shedding[str(year)].append({"month":label,"mean":round(float(av[l].mean()),3),"sites":int(av[l].notna().sum())})
    av_overall = {y: round(float(np.mean([x["mean"] for x in availability[y]])),3) for y in ["2025","2026"]}
    ls_overall = {y: round(float(np.mean([x["mean"] for x in load_shedding[y]])),3) for y in ["2025","2026"]}
    from cross_analysis.analysis import LC, LO, MON, ofc_month
    ofc["month_num"] = ofc_month(ofc)   # Date month
    ofc["duration_num"] = pd.to_numeric(ofc["Duration"],errors="coerce")
    ofc_yoy = []
    ofc_frames = {}
    for year in [2025,2026]:
        q = ofc[(ofc["Year"]==year)&(ofc["month_num"]<=LO)].copy()
        ofc_frames[year] = q
        cl = q["OFC / Non OFC"].astype(str).str.strip().str.upper()
        ofc_yoy.append({"year":year,"events":int(len(q)),
            "ofc_classified":int(cl.eq("OFC").sum()),
            "non_ofc_classified":int(cl.isin(["NON OFC","NON-OFC"]).sum()),
            "unknown_classification":int(cl.str.contains("RCA NOT",na=False).sum()),
            "duration_total_hours":round(float(q["duration_num"].sum()/60),1),
            "duration_median_min":round(float(q["duration_num"].median()),1),
            "records_with_duration":int(q["duration_num"].notna().sum()),
            "missing_rca":int(q["RCA"].isna().sum()),
            "missing_delay_reason":int(q["Delay Reason"].isna().sum()),
            "monthly":[int((q["month_num"]==i).sum()) for i in range(1,LO+1)],
            # OFC-classified cuts only, by month: the same basis as the "Fiber cuts" KPI (ofc.monthly), used for its YoY
            "ofc_monthly":[int(((q["month_num"]==i)&cl.eq("OFC")).sum()) for i in range(1,LO+1)]})
    site_counts = av.groupby("sub_region")["site_id"].nunique().to_dict()
    subs = []
    for sub,g in av.groupby("sub_region"):
        a25=float(np.mean([g[f"avail_{m}_2025"].mean() for m in MONTHS]))
        a26=float(np.mean([g[f"avail_{m}_2026"].mean() for m in MONTHS]))
        l25=float(np.mean([g[f"ls_{m}_2025"].mean() for m in MONTHS]))
        l26=float(np.mean([g[f"ls_{m}_2026"].mean() for m in MONTHS]))
        subs.append({"sub_region":str(sub),"sites":int(g["site_id"].nunique()),
            "availability_2025":round(a25,3),"availability_2026":round(a26,3),"availability_delta":round(a26-a25,3),
            "load_shedding_2025":round(l25,3),"load_shedding_2026":round(l26,3),"load_shedding_delta":round(l26-l25,3)})
    subs.sort(key=lambda x:x["availability_2026"])
    crr["month_num"] = pd.to_datetime(crr["ACCEPTTIME"],errors="coerce").dt.month
    crr["routing"] = crr["Routing Team"].fillna("Unassigned")
    teams=[]
    for i in range(1,7):
        sub=f"Central-{i}"; team=f"FOPs C{i}"
        c=crr[crr["routing"]==team]
        o=ofc_frames[2026][ofc_frames[2026]["Sub-Region"].astype(str).str.strip()==sub]
        avrow=next(x for x in subs if x["sub_region"]==sub)
        n=int(site_counts.get(sub,0)); resolved=int(c["Resolution Status"].eq("Resolved").sum())
        teams.append({"team":team,"sub_region":sub,"sites":n,"complaints":int(len(c)),
            "complaints_per_1000_sites":round(len(c)/n*1000,1) if n else None,
            "ofc_register_events":int(len(o)),"ofc_events_per_100_sites":round(len(o)/n*100,1) if n else None,
            "availability_2026":avrow["availability_2026"],"availability_delta":avrow["availability_delta"],
            "load_shedding_2026":avrow["load_shedding_2026"],"load_shedding_delta":avrow["load_shedding_delta"],
            "resolved":resolved,"future_resolved":int(c["Resolution Status"].eq("Future Resolved").sum()),
            "pending_or_not_resolved":int(c["Resolution Status"].isin(["Pending Resolution","Not Resolved"]).sum()),
            "resolved_pct":round(resolved/len(c)*100,1) if len(c) else None})
    ids=set(crr["SN"].dropna().astype(str)); nomc=set(crr_nomc["SN"].dropna().astype(str)); cpmids=set(cpm["SN"].dropna().astype(str))
    missing_site=crr["Site ID"].astype(str).str.strip().isin(["","-","nan","None","0"])
    status={str(k):int(v) for k,v in crr["Resolution Status"].value_counts(dropna=False).items()}
    vendors=[{"name":str(k),"count":int(v)} for k,v in ofc_frames[2026]["OFC Vendor"].value_counts().head(8).items()]
    subtop=[{"name":str(k),"count":int(v)} for k,v in ofc_frames[2026]["Sub-Region"].value_counts().items()]
    subtop.sort(key=lambda x:x["count"],reverse=True)
    flags=[
      {"severity":"High","area":"OFC concentration","finding":f"Central-1 and Central-5 account for most 2026 Jan-{MON[LO-1].capitalize()} OFC register events.","evidence":f"{subtop[0]['count']:,} and {subtop[1]['count']:,} events; geographic concentration, not direct team fault."},
      {"severity":"High","area":"Load shedding","finding":"The overall LS metric worsened despite a small availability gain.","evidence":f"Monthly mean {ls_overall['2025']:.3f} to {ls_overall['2026']:.3f}; Central-6 is the highest 2026 sub-region."},
      {"severity":"High","area":"Complaint burden","finding":"FOPs C1 and C5 carry the highest routed complaint volume.","evidence":"Compare ticket mix, severity, site count and closure quality before accountability decisions."},
      {"severity":"Medium","area":"Complaint site linkage","finding":"Some complaints cannot be linked to a network site.","evidence":f"{int(missing_site.sum()):,} of {len(crr):,} records have missing or placeholder Site ID."},
      {"severity":"Medium","area":"OFC RCA completeness","finding":"RCA and delay fields are incomplete in the OFC register.","evidence":f"2026 Jan-{MON[LO-1].capitalize()} RCA missing {int(ofc_frames[2026]['RCA'].isna().sum()):,}; Delay Reason missing {int(ofc_frames[2026]['Delay Reason'].isna().sum()):,}."},
      {"severity":"Medium","area":"OFC grid mapping","finding":"Some OFC sections cannot be mapped to a grid using the supplied site register.","evidence":"See repeat-analysis unmapped-grid count in metadata."},
      {"severity":"Medium","area":"Duplicate RCTO views","finding":"CRR E2E and CRR NOMC contain overlapping ticket IDs and must not be added together.","evidence":f"{len(ids & nomc):,} shared ticket IDs; use one canonical view."},
      {"severity":"Medium","area":"Historical lifecycle","finding":"The supplied workbook is a ticket snapshot, not a complete issue-event history.","evidence":"It supports ticket status and re-open indicators, but not verified month-by-month persistence from opening to final restoration."}
    ]
    return {"period":f"Jan-{LABELS[-1]} 2025 vs Jan-{LABELS[-1]} 2026","availability_monthly":availability,"load_shedding_monthly":load_shedding,
      "overall":{"availability_2025":av_overall["2025"],"availability_2026":av_overall["2026"],"availability_delta":round(av_overall["2026"]-av_overall["2025"],3),
        "load_shedding_2025":ls_overall["2025"],"load_shedding_2026":ls_overall["2026"],"load_shedding_delta":round(ls_overall["2026"]-ls_overall["2025"],3),
        "ofc_events_2025":ofc_yoy[0]["events"],"ofc_events_2026":ofc_yoy[1]["events"],
        "ofc_events_change_pct":round((ofc_yoy[1]["events"]/ofc_yoy[0]["events"]-1)*100,1),
        "ofc_classified_2025":ofc_yoy[0]["ofc_classified"],"ofc_classified_2026":ofc_yoy[1]["ofc_classified"],
        "ofc_classified_change_pct":round((ofc_yoy[1]["ofc_classified"]/ofc_yoy[0]["ofc_classified"]-1)*100,1),
        "complaints_2026":int(len(crr)),"complaints_site_mapped_2026":int((~missing_site).sum()),"crs_service_requests_2026":int(len(crs))},
      "subregions":subs,"teams":teams,"ofc_yoy":ofc_yoy,"ofc_vendors_2026":vendors,"ofc_subregions_2026":subtop,
      "rcto":{"complaints_total":int(len(crr)),"complaints_with_site_id":int((~missing_site).sum()),"complaints_missing_site_id":int(missing_site.sum()),
        "unique_sites":int(crr.loc[~missing_site,"Site ID"].nunique()),"unique_customers":int(crr["MSISDN"].nunique()),
        "repeat_customers":int((crr["MSISDN"].value_counts()>1).sum()),"reopened":int(crr["Closure State"].eq("Re-Opened").sum()),
        "resolution_status":status,"monthly":[int((crr["month_num"]==i).sum()) for i in range(1,LC+1)],
        "service_top":[{"name":str(k),"count":int(v)} for k,v in crr["ServiceTitle"].value_counts().head(8).items()],
        "crs_service_requests":int(len(crs)),"crr_nomc_shared_ticket_ids":int(len(ids&nomc)),
        "cpm_shared_ticket_ids":int(len(ids&cpmids)),"crr_unique_ticket_ids":int(len(ids))},
      "audit_flags":flags}
