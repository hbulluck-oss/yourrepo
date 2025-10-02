import React, { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, AlertTriangle, XCircle, Info, Download, Printer, ExternalLink, Upload, Save, Trash2, Copy, Plus, FolderOpen } from "lucide-react";

// ========================= Conversions =========================
const mmolLtoMgDl = {
  cholesterol: (mmol: number) => mmol * 38.67,
  glucose: (mmol: number) => mmol * 18.0,
};
const mgDlToMmolL = {
  cholesterol: (mg: number) => mg / 38.67,
  glucose: (mg: number) => mg / 18.0,
};
const ifccToNgsp = (mmolmol: number) => 0.09148 * mmolmol + 2.152; // %
const ngspToIfcc = (percent: number) => (percent - 2.152) / 0.09148; // mmol/mol

const cmToIn = (cm: number) => cm / 2.54;
const inToCm = (inch: number) => inch * 2.54;
const kgToLb = (kg: number) => kg * 2.2046226218;
const lbToKg = (lb: number) => lb / 2.2046226218;

const toNumber = (v: string) => (v === "" || Number.isNaN(Number(v)) ? undefined : Number(v));

// ========================= UI Bits =========================
function StatusBadge({ status }: { status: "good" | "borderline" | "high" | "missing" }) {
  const map = {
    good: { text: "In range", icon: <CheckCircle2 className="w-4 h-4" />, cls: "bg-green-100 text-green-800 border-green-200" },
    borderline: { text: "Borderline", icon: <AlertTriangle className="w-4 h-4" />, cls: "bg-amber-100 text-amber-800 border-amber-200" },
    high: { text: "Out of range", icon: <XCircle className="w-4 h-4" />, cls: "bg-red-100 text-red-800 border-red-200" },
    missing: { text: "—", icon: <Info className="w-4 h-4" />, cls: "bg-slate-100 text-slate-700 border-slate-200" },
  } as const;
  const m = map[status];
  return <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs border ${m.cls}`}>{m.icon}{m.text}</span>;
}

function Card({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="rounded-2xl border bg-white p-5 shadow-sm break-inside-avoid">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {right}
      </div>
      {children}
    </div>
  );
}

function LabeledInput(props: React.InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string }) {
  const { label, hint, error, ...rest } = props;
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm text-slate-700">{label}</label>
      <input {...rest} className={`w-full rounded-xl border px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 ${error? 'border-red-300 focus:ring-rose-200' : 'focus:ring-blue-200'}`} />
      {hint && <small className="text-xs text-slate-500">{hint}</small>}
      {error && <small className="text-xs text-rose-600">{error}</small>}
    </div>
  );
}

function LabeledSelect({ label, options, ...rest }: { label: string; options: { label: string; value: any }[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-sm text-slate-700">{label}</label>
      <select {...rest} className="w-full rounded-xl border px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-200">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

// ========================= Types =========================
 type Sex = "male" | "female" | "other" | "";
 type Ethnicity = "europid" | "south_east_asian" | "black" | "middle_eastern" | "other" | "";
 type EscRegion = "low" | "moderate" | "high" | "very_high" | undefined;
 type RaceAsc = "white_other" | "black" | ""; // ASCVD categories

 type Units = {
  lipids: "mmol" | "mg";        // mmol/L vs mg/dL
  glucose: "mmol" | "mg";        // mmol/L vs mg/dL (fasting glucose)
  hba1c: "ifcc" | "ngsp";        // mmol/mol vs %
  body: "metric" | "imperial";   // cm/kg vs in/lb
};

 type FormData = {
  sex: Sex; ethnicity: Ethnicity;
  age?: number;
  sbp?: number; dbp?: number; rhr?: number;
  heightCm?: number; weightKg?: number; waistCm?: number;
  tc?: number; hdl?: number; ldl?: number; tg?: number; // mmol/L internally
  hba1c?: number; // mmol/mol internally
  fpg?: number;   // mmol/L internally
  weeklyMinutes?: number; smoker?: boolean; alcoholUnits?: number;
  // ESC SCORE2
  escRegion?: EscRegion;
  diabetes?: boolean;
  // ASCVD
  raceAsc?: RaceAsc; treatedBP?: boolean;
};

 type EvalResult = { label: string; value: string; status: "good" | "borderline" | "high" | "missing"; note?: string };

// ========================= Validation =========================
function validate(d: FormData){
  const e: Record<string,string|undefined> = {};
  if (d.age!==undefined && (d.age<18 || d.age>90)) e.age = "Age should be between 18 and 90.";
  if (d.sbp!==undefined && (d.sbp<80 || d.sbp>240)) e.sbp = "SBP should be 80–240 mmHg.";
  if (d.dbp!==undefined && (d.dbp<40 || d.dbp>140)) e.dbp = "DBP should be 40–140 mmHg.";
  if (d.heightCm!==undefined && (d.heightCm<120 || d.heightCm>230)) e.heightCm = "Height should be 120–230 cm.";
  if (d.weightKg!==undefined && (d.weightKg<30 || d.weightKg>250)) e.weightKg = "Weight should be 30–250 kg.";
  if (d.waistCm!==undefined && (d.waistCm<40 || d.waistCm>200)) e.waistCm = "Waist should be 40–200 cm.";
  if (d.tc!==undefined && (d.tc<2 || d.tc>15)) e.tc = "Total cholesterol should be 2–15 mmol/L.";
  if (d.hdl!==undefined && (d.hdl<0.3 || d.hdl>3)) e.hdl = "HDL should be 0.3–3.0 mmol/L.";
  if (d.ldl!==undefined && (d.ldl<0.5 || d.ldl>10)) e.ldl = "LDL should be 0.5–10 mmol/L.";
  if (d.tg!==undefined && (d.tg<0.3 || d.tg>10)) e.tg = "Triglycerides should be 0.3–10 mmol/L.";
  if (d.fpg!==undefined && (d.fpg<3 || d.fpg>20)) e.fpg = "Fasting glucose should be 3–20 mmol/L.";
  if (d.hba1c!==undefined && (d.hba1c<20 || d.hba1c>140)) e.hba1c = "HbA1c should be 20–140 mmol/mol.";
  return e;
}

// ========================= Engines: ESC, ASCVD (local), QRISK3 (loader) =========================

// ---- ESC (as in v6) ----
 type Score2Model = {
  model: "SCORE2" | "SCORE2-OP";
  sex: "male" | "female";
  region: "low" | "moderate" | "high" | "very_high";
  age_min: number; age_max: number;
  s0_10: number; mean_lp: number; coefs: Record<string, number>;
};
 type Score2Bundle = Score2Model[];
 function computeScore2(bundle: Score2Bundle | null, input: {age:number; sex:"male"|"female"; region:EscRegion; sbp:number; nonhdl:number; smoker:boolean; diabetes:boolean;}){
  if (!bundle) return { note: "ESC coefficients not loaded." } as {risk10?:number; note:string};
  const { age, sex, region, sbp, nonhdl, smoker, diabetes } = input;
  if (!region) return { note: "Select ESC region." };
  const row = bundle.find(r => r.sex===sex && r.region===region && age>=r.age_min && age<=r.age_max);
  if (!row) return { note: "No matching SCORE2 row for this age/sex/region." };
  const lnAge = Math.log(age), lnSBP = Math.log(sbp), lnNonHDL = Math.log(nonhdl);
  const x: Record<string, number> = { Intercept:1, lnAge, lnSBP, lnNonHDL, smoker: smoker?1:0, diabetes: diabetes?1:0, lnAge_lnSBP: lnAge*lnSBP, lnAge_lnNonHDL: lnAge*lnNonHDL, lnAge_smoker: lnAge*(smoker?1:0), lnAge_diabetes: lnAge*(diabetes?1:0) };
  let lp = 0; Object.keys(x).forEach(k => { if (row.coefs[k]!==undefined) lp += row.coefs[k]*x[k]; });
  const risk10 = 1 - Math.pow(row.s0_10, Math.exp(lp - row.mean_lp));
  return { risk10, note: `${row.model} (sex=${sex}, region=${region}, ${row.age_min}-${row.age_max})` };
 }
 function escCategory(age:number, risk10:number){
  let bands: [number,number,number];
  if (age < 50) bands = [0.025, 0.075, 0.10];
  else if (age <= 69) bands = [0.05, 0.10, 0.15];
  else bands = [0.075, 0.15, 0.25];
  if (risk10 < bands[0]) return {label:"Low", color:"green"};
  if (risk10 < bands[1]) return {label:"Moderate", color:"amber"};
  if (risk10 < bands[2]) return {label:"High", color:"red"};
  return {label:"Very high", color:"purple"};
 }

// ---- ASCVD (Pooled Cohort Equations) ----
 type PceModelRow = {
  sex: "male"|"female"; race: "white_other"|"black";
  s0_10: number; mean_lp: number; // baseline survival and mean LP
  coefs: Record<string, number>; // variables are lnAge, lnTC, lnHDL, lnSBP, treatedBP(0/1), smoker(0/1), diabetes(0/1), and interactions e.g. lnAge_lnTC, lnAge_lnSBP, etc.
};
 type PceBundle = PceModelRow[];
 function computeASCVD(bundle: PceBundle | null, input: {age:number; sex:"male"|"female"; race:RaceAsc; tc:number; hdl:number; sbp:number; treated:boolean; smoker:boolean; diabetes:boolean;}){
  if (!bundle) return { note: "ASCVD coefficients not loaded." } as {risk10?:number; note:string};
  const { age, sex, race, tc, hdl, sbp, treated, smoker, diabetes } = input;
  const row = bundle.find(r => r.sex===sex && r.race===race);
  if (!row) return { note: "No PCE row for this sex/race." };
  const lnAge = Math.log(age), lnTC = Math.log(tc), lnHDL = Math.log(hdl), lnSBP = Math.log(sbp);
  const x: Record<string, number> = { Intercept:1, lnAge, lnTC, lnHDL, lnSBP, treatedBP: treated?1:0, smoker: smoker?1:0, diabetes: diabetes?1:0,
    lnAge_lnTC: lnAge*lnTC, lnAge_lnHDL: lnAge*lnHDL, lnAge_lnSBP: lnAge*lnSBP, lnAge_smoker: lnAge*(smoker?1:0), lnAge_diabetes: lnAge*(diabetes?1:0) };
  let lp=0; Object.keys(x).forEach(k=>{ if (row.coefs[k]!==undefined) lp += row.coefs[k]*x[k]; });
  const risk10 = 1 - Math.pow(row.s0_10, Math.exp(lp - row.mean_lp));
  return { risk10, note: `ASCVD PCE (sex=${sex}, race=${race})` };
 }

// ---- QRISK3 (generic loader) ----
 type QRisk3Model = {
  // logistic or survival-based; we implement survival-based common pattern
  s0_10: number; // baseline 10y survivor
  coefs: Record<string, number>; // arbitrary variables; user JSON must match our variable names in input
  mean_lp?: number; // optional
  // We will compute lp = sum(beta_i * x_i). Variables we expose in UI below.
};
 function computeQRISK3(model: QRisk3Model | null, x: Record<string, number>){
  if (!model) return { note: "QRISK3 coefficients not loaded." } as {risk10?:number; note:string};
  const lp = Object.entries(model.coefs).reduce((acc,[k,b]) => acc + (b * (x[k] ?? 0)), 0);
  const risk10 = 1 - Math.pow(model.s0_10, Math.exp(model.mean_lp ? (lp - model.mean_lp) : lp));
  return { risk10, note: "QRISK3 (custom coefficients)" };
 }

// ========================= App =========================
export default function HeartHealthCheckerApp() {
  const [data, setData] = useState<FormData>({ sex: "", ethnicity: "", escRegion: undefined, diabetes: undefined, raceAsc: "", treatedBP: undefined });
  const [units, setUnits] = useState<Units>({ lipids: "mmol", glucose: "mmol", hba1c: "ifcc", body: "metric" });
  const [profiles, setProfiles] = useState<Record<string, any>>({});

  // Load persisted
  useEffect(()=>{
    try{ const p = localStorage.getItem('hh_profiles'); if(p) setProfiles(JSON.parse(p)); }catch{}
    try{ const s = localStorage.getItem('esc_score2_bundle'); if(s) setScore2Bundle(JSON.parse(s)); }catch{}
    try{ const s = localStorage.getItem('ascvd_pce_bundle'); if(s) setPceBundle(JSON.parse(s)); }catch{}
    try{ const s = localStorage.getItem('qrisk3_model'); if(s) setQRiskModel(JSON.parse(s)); }catch{}
  },[]);

  const { results, derived } = useMemo(() => evaluate(data), [data]);
  const errors = useMemo(()=>validate(data), [data]);

  // Coefficient bundles
  const [score2Bundle, setScore2Bundle] = useState<Score2Bundle | null>(null);
  const [pceBundle, setPceBundle] = useState<PceBundle | null>(null);
  const [qRiskModel, setQRiskModel] = useState<QRisk3Model | null>(null);

  // Coefficient textareas
  const [escTxt, setEscTxt] = useState("");
  const [pceTxt, setPceTxt] = useState("");
  const [qriskTxt, setQRiskTxt] = useState("");

  const loadCoeffs = (kind: 'esc'|'pce'|'qrisk') => {
    try{
      if(kind==='esc'){ const v=JSON.parse(escTxt); setScore2Bundle(v); localStorage.setItem('esc_score2_bundle', JSON.stringify(v)); alert('ESC coefficients loaded.'); }
      if(kind==='pce'){ const v=JSON.parse(pceTxt); setPceBundle(v); localStorage.setItem('ascvd_pce_bundle', JSON.stringify(v)); alert('ASCVD PCE coefficients loaded.'); }
      if(kind==='qrisk'){ const v=JSON.parse(qriskTxt); setQRiskModel(v); localStorage.setItem('qrisk3_model', JSON.stringify(v)); alert('QRISK3 model loaded.'); }
    }catch(e:any){ alert('Parse error: '+e.message); }
  };

  // Unit formatting for inputs
  const showLip = (v?: number) => (v === undefined ? "" : (units.lipids === "mmol" ? v : mmolLtoMgDl.cholesterol(v)).toFixed(units.lipids === "mmol" ? 2 : 0));
  const showGlu = (v?: number) => (v === undefined ? "" : (units.glucose === "mmol" ? v : mmolLtoMgDl.glucose(v)).toFixed(units.glucose === "mmol" ? 1 : 0));
  const showA1c = (v?: number) => (v === undefined ? "" : (units.hba1c === "ifcc" ? v.toFixed(0) : ifccToNgsp(v).toFixed(1)));
  const showHeight = (cm?: number) => cm === undefined ? "" : (units.body === "metric" ? cm.toFixed(1) : cmToIn(cm).toFixed(1));
  const showWeight = (kg?: number) => kg === undefined ? "" : (units.body === "metric" ? kg.toFixed(1) : kgToLb(kg).toFixed(1));
  const showWaist  = (cm?: number) => cm === undefined ? "" : (units.body === "metric" ? cm.toFixed(1) : cmToIn(cm).toFixed(1));

  // Parse from UI back to internal base units
  const setField = (k: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const t = (e.target as HTMLInputElement).type;
    const raw = t === "checkbox" ? (e.target as HTMLInputElement).checked : (e.target as HTMLInputElement).value;
    let val: any = raw;

    const numericKeys = ["age","sbp","dbp","rhr","heightCm","weightKg","waistCm","tc","hdl","ldl","tg","hba1c","fpg","weeklyMinutes","alcoholUnits"] as const;
    if ((numericKeys as readonly string[]).includes(k as string)) val = toNumber(String(raw));

    if (val !== undefined) {
      if (["tc","hdl","ldl","tg"].includes(k as string)) { if (units.lipids === "mg") val = mgDlToMmolL.cholesterol(val); }
      else if (k === "fpg") { if (units.glucose === "mg") val = mgDlToMmolL.glucose(val); }
      else if (k === "hba1c") { if (units.hba1c === "ngsp") val = ngspToIfcc(val); }
      else if (k === "heightCm" || k === "waistCm") { if (units.body === "imperial") val = inToCm(val); }
      else if (k === "weightKg") { if (units.body === "imperial") val = lbToKg(val); }
    }

    setData((d) => ({ ...d, [k]: val }));
  };

  // Profiles
  const saveProfile = () => {
    const name = prompt('Profile name');
    if(!name) return;
    const next = { ...profiles, [name]: { data, units } };
    setProfiles(next); localStorage.setItem('hh_profiles', JSON.stringify(next));
  };
  const loadProfile = (name: string) => { const p = profiles[name]; if(!p) return; setData(p.data); setUnits(p.units); };
  const deleteProfile = (name: string) => { const { [name]:_, ...rest } = profiles; setProfiles(rest); localStorage.setItem('hh_profiles', JSON.stringify(rest)); };

  // Scenario compare (what‑if): simple UI—adjust SBP/non‑HDL and show delta
  const [deltaSBP, setDeltaSBP] = useState<number>(-10);
  const [deltaNonHDL, setDeltaNonHDL] = useState<number>(-0.5);

  const baseNonHDL = (data.tc!==undefined && data.hdl!==undefined) ? data.tc - data.hdl : undefined;
  const scenario = useMemo(()=>{
    if (!baseNonHDL || !data.sbp) return null;
    const sbp = Math.max(80, Math.min(240, data.sbp + deltaSBP));
    const nonhdl = Math.max(0.5, (baseNonHDL + deltaNonHDL));
    return { sbp, nonhdl };
  }, [baseNonHDL, data.sbp, deltaSBP, deltaNonHDL]);

  // Exports
  const downloadCsv = () => {
    const rows: Array<[string, string]> = [];
    Object.values(results).forEach((r) => rows.push([r.label, r.value]));
    if (derived.bmi !== undefined) rows.push(["BMI (calc)", derived.bmi.toFixed(1)]);
    if (derived.whtr !== undefined) rows.push(["Waist/Height (calc)", derived.whtr.toFixed(2)]);
    rows.push(["ESC Region", escRegionLabel(data.escRegion) || ""]); 
    rows.push(["Diabetes", data.diabetes===undefined?"":(data.diabetes?"Yes":"No")]);
    rows.push(["ASCVD Race", data.raceAsc || ""]);
    rows.push(["BP treated", data.treatedBP===undefined?"":(data.treatedBP?"Yes":"No")]);
    const csv = ["Metric,Value"].concat(rows.map(([k,v]) => `${k.replace(/,/g,';')},${v}`)).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" }); const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'heart-health-summary.csv'; a.click(); URL.revokeObjectURL(url);
  };
  const printPdf = () => window.print();

  // Risk calculations (if bundles loaded and inputs complete)
  const escOut = useMemo(()=>{
    if (!derived.nonHDL || !data.age || !data.sex || !data.escRegion || !data.sbp) return null;
    return computeScore2(score2Bundle, { age: data.age, sex: data.sex as any, region: data.escRegion, sbp: data.sbp, nonhdl: derived.nonHDL!, smoker: !!data.smoker, diabetes: !!data.diabetes });
  }, [score2Bundle, data, derived.nonHDL]);
  const pceOut = useMemo(()=>{
    if (!data.age || !data.sex || !data.raceAsc || !data.tc || !data.hdl || !data.sbp) return null;
    return computeASCVD(pceBundle, { age: data.age, sex: data.sex as any, race: data.raceAsc as any, tc: data.tc, hdl: data.hdl, sbp: data.sbp, treated: !!data.treatedBP, smoker: !!data.smoker, diabetes: !!data.diabetes });
  }, [pceBundle, data]);

  const qriskOut = useMemo(()=>{
    if (!qRiskModel || !data.age || !data.sbp || derived.nonHDL===undefined) return null;
    const x = { age: data.age, male: data.sex==='male'?1:0, female: data.sex==='female'?1:0, sbp: data.sbp!, smoker: data.smoker?1:0, diabetes: data.diabetes?1:0, nonhdl: derived.nonHDL! };
    return computeQRISK3(qRiskModel, x);
  }, [qRiskModel, data, derived.nonHDL]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 print:bg-white">
      <div className="max-w-6xl mx-auto p-6 print:p-4">
        <header className="flex items-center justify-between print:block print:space-y-2">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold">Heart Health Range Checker</h1>
            <p className="text-sm md:text-base text-slate-600 mt-1">Educational tool—does not diagnose. Use official calculators to verify absolute risk.</p>
          </div>
          <div className="flex items-center gap-2 print:hidden">
            <button onClick={downloadCsv} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 bg-white border shadow-sm text-sm hover:bg-slate-50"><Download className="w-4 h-4"/>CSV</button>
            <button onClick={printPdf} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 bg-white border shadow-sm text-sm hover:bg-slate-50"><Printer className="w-4 h-4"/>PDF</button>
            <button onClick={saveProfile} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 bg-white border shadow-sm text-sm hover:bg-slate-50"><Save className="w-4 h-4"/>Save profile</button>
          </div>
        </header>

        {/* Profiles */}
        <Card title="Profiles" right={<span className="text-xs text-slate-500">Stored in your browser</span>}>
          {Object.keys(profiles).length===0 ? (
            <p className="text-sm text-slate-600">No profiles yet. Enter data and click <em>Save profile</em>.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {Object.keys(profiles).map(name => (
                <div key={name} className="inline-flex items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm">
                  <span className="font-medium">{name}</span>
                  <button onClick={()=>loadProfile(name)} className="inline-flex items-center gap-1 text-blue-700"><FolderOpen className="w-4 h-4"/>Load</button>
                  <button onClick={()=>deleteProfile(name)} className="inline-flex items-center gap-1 text-rose-700"><Trash2 className="w-4 h-4"/>Delete</button>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* About you */}
        <div className="grid md:grid-cols-2 gap-6 mt-6">
          <Card title="About you" right={
            <div className="flex items-center gap-2 text-sm">
              <span>Body units</span>
              <select value={units.body} onChange={(e)=>setUnits(u=>({...u, body: e.target.value as Units["body"]}))} className="rounded border px-2 py-1 text-sm">
                <option value="metric">cm / kg</option>
                <option value="imperial">in / lb</option>
              </select>
            </div>
          }>
            <div className="grid grid-cols-2 gap-3">
              <LabeledSelect label="Sex" value={data.sex} onChange={setField("sex")} options={[{ label: "Select…", value: "" }, { label: "Female", value: "female" }, { label: "Male", value: "male" }, { label: "Other", value: "other" }]} />
              <LabeledSelect label="Ethnicity (waist cut‑offs)" value={data.ethnicity} onChange={setField("ethnicity")} options={[{ label: "Select…", value: "" },{ label: "White/Europid", value: "europid" },{ label: "South/East Asian", value: "south_east_asian" },{ label: "Black", value: "black" },{ label: "Middle Eastern", value: "middle_eastern" },{ label: "Other/Not sure", value: "other" }]} />
              <LabeledInput label="Age" placeholder="years" type="number" value={data.age ?? ""} onChange={setField("age")} error={errors.age as any} />
            </div>
          </Card>

          <Card title="Blood pressure & pulse">
            <div className="grid grid-cols-3 gap-3">
              <LabeledInput label="Systolic" placeholder="mmHg" type="number" value={data.sbp ?? ""} onChange={setField("sbp")} error={errors.sbp as any} />
              <LabeledInput label="Diastolic" placeholder="mmHg" type="number" value={data.dbp ?? ""} onChange={setField("dbp")} error={errors.dbp as any} />
              <LabeledInput label="Resting HR" placeholder="bpm" type="number" value={data.rhr ?? ""} onChange={setField("rhr")} />
            </div>
          </Card>

          <Card title="Body measurements">
            <div className="grid grid-cols-3 gap-3">
              <LabeledInput label={`Height (${units.body==="metric"?"cm":"in"})`} type="number" value={showHeight(data.heightCm)} onChange={setField("heightCm")} error={errors.heightCm as any} />
              <LabeledInput label={`Weight (${units.body==="metric"?"kg":"lb"})`} type="number" value={showWeight(data.weightKg)} onChange={setField("weightKg")} error={errors.weightKg as any} />
              <LabeledInput label={`Waist (${units.body==="metric"?"cm":"in"})`} type="number" value={showWaist(data.waistCm)} onChange={setField("waistCm")} error={errors.waistCm as any} />
            </div>
          </Card>

          <Card title="Cholesterol" right={<div className="flex items-center gap-2 text-sm"><span>Units</span><select value={units.lipids} onChange={(e)=>setUnits(u=>({...u, lipids: e.target.value as Units["lipids"]}))} className="rounded border px-2 py-1 text-sm"><option value="mmol">mmol/L</option><option value="mg">mg/dL</option></select></div>}>
            <div className="grid grid-cols-4 gap-3">
              <LabeledInput label={`Total (${units.lipids==="mmol"?"mmol/L":"mg/dL"})`} type="number" value={data.tc===undefined?"":showLip(data.tc)} onChange={setField("tc")} error={errors.tc as any} />
              <LabeledInput label={`HDL (${units.lipids==="mmol"?"mmol/L":"mg/dL"})`} type="number" value={data.hdl===undefined?"":showLip(data.hdl)} onChange={setField("hdl")} error={errors.hdl as any} />
              <LabeledInput label={`LDL (${units.lipids==="mmol"?"mmol/L":"mg/dL"})`} type="number" value={data.ldl===undefined?"":showLip(data.ldl)} onChange={setField("ldl")} error={errors.ldl as any} />
              <LabeledInput label={`Trig (${units.lipids==="mmol"?"mmol/L":"mg/dL"})`} type="number" value={data.tg===undefined?"":showLip(data.tg)} onChange={setField("tg")} error={errors.tg as any} />
            </div>
            {data.tc!==undefined && data.hdl!==undefined && (
              <p className="text-sm text-slate-600 mt-2">Calculated non‑HDL: <strong>{units.lipids==="mmol" ? (data.tc - data.hdl).toFixed(2) + " mmol/L" : Math.round(mmolLtoMgDl.cholesterol(data.tc - data.hdl)) + " mg/dL"}</strong></p>
            )}
          </Card>

          <Card title="Glucose" right={<div className="flex items-center gap-3 text-sm"><div className="flex items-center gap-2"><span>FPG</span><select value={units.glucose} onChange={(e)=>setUnits(u=>({...u, glucose: e.target.value as Units["glucose"]}))} className="rounded border px-2 py-1 text-sm"><option value="mmol">mmol/L</option><option value="mg">mg/dL</option></select></div><div className="flex items-center gap-2"><span>HbA1c</span><select value={units.hba1c} onChange={(e)=>setUnits(u=>({...u, hba1c: e.target.value as Units["hba1c"]}))} className="rounded border px-2 py-1 text-sm"><option value="ifcc">mmol/mol</option><option value="ngsp">% (NGSP)</option></select></div></div>}>
            <div className="grid grid-cols-2 gap-3">
              <LabeledInput label={`HbA1c (${units.hba1c==="ifcc"?"mmol/mol":"%"})`} type="number" value={data.hba1c===undefined?"":showA1c(data.hba1c)} onChange={setField("hba1c")} error={errors.hba1c as any} />
              <LabeledInput label={`Fasting glucose (${units.glucose==="mmol"?"mmol/L":"mg/dL"})`} type="number" value={data.fpg===undefined?"":showGlu(data.fpg)} onChange={setField("fpg")} error={errors.fpg as any} />
            </div>
          </Card>

          <Card title="Lifestyle">
            <div className="grid grid-cols-3 gap-3">
              <LabeledInput label="Activity" placeholder="min/week" type="number" value={data.weeklyMinutes ?? ""} onChange={setField("weeklyMinutes")} />
              <LabeledInput label="Alcohol" placeholder="UK units/week" type="number" value={data.alcoholUnits ?? ""} onChange={setField("alcoholUnits")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm text-slate-700">Smoking</label>
                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-sm"><input type="radio" name="smoke" onChange={()=>setData(d=>({...d, smoker: false}))} checked={data.smoker===false}/> Non‑smoker</label>
                  <label className="inline-flex items-center gap-2 text-sm"><input type="radio" name="smoke" onChange={()=>setData(d=>({...d, smoker: true}))} checked={data.smoker===true}/> Smoker</label>
                </div>
              </div>
            </div>
          </Card>
        </div>

        {/* Risk engines */}
        <div className="grid md:grid-cols-2 gap-6 mt-6">
          {/* ESC */}
          <Card title="ESC SCORE2 / SCORE2‑OP (on‑device)" right={<span className="text-xs text-slate-500">Experimental—verify on official tools</span>}>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <LabeledSelect label="Region" value={data.escRegion ?? ""} onChange={setField("escRegion")} options={[{ label: "Select…", value: "" },{ label: "Low‑risk", value: "low" },{ label: "Moderate‑risk", value: "moderate" },{ label: "High‑risk", value: "high" },{ label: "Very‑high‑risk", value: "very_high" }]} />
              <LabeledSelect label="Smoking" value={data.smoker===undefined?"":(data.smoker?"yes":"no")} onChange={(e:any)=>setData(d=>({...d, smoker: e.target.value==='yes'}))} options={[{label:"Select…",value:""},{label:"Yes",value:"yes"},{label:"No",value:"no"}]} />
              <LabeledSelect label="Diabetes" value={data.diabetes===undefined?"":(data.diabetes?"yes":"no")} onChange={(e:any)=>setData(d=>({...d, diabetes: e.target.value==='yes'}))} options={[{label:"Select…",value:""},{label:"Yes",value:"yes"},{label:"No",value:"no"}]} />
            </div>
            <div className="mt-3 p-3 rounded-xl border bg-slate-50 text-sm">
              {escOut ? (
                escOut.risk10!==undefined ? <RiskBadge label="ESC 10‑year CVD risk" value={escOut.risk10}/> : <span className="text-amber-700">{escOut.note}</span>
              ) : <span className="text-slate-600">Enter age, sex, SBP, non‑HDL and region.</span>}
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium">Load ESC coefficients (JSON)</summary>
              <textarea value={escTxt} onChange={(e)=>setEscTxt(e.target.value)} rows={6} className="w-full rounded-xl border p-2 text-xs font-mono" placeholder='[ { "model":"SCORE2","sex":"male","region":"low","age_min":40,"age_max":49,"s0_10":0.99,"mean_lp":-0.1,"coefs":{ "Intercept":0.0, "lnAge":0.0, "lnSBP":0.0, "lnNonHDL":0.0, "smoker":0.0, "diabetes":0.0, "lnAge_lnSBP":0.0, "lnAge_lnNonHDL":0.0, "lnAge_smoker":0.0, "lnAge_diabetes":0.0 } } ]'></textarea>
              <div className="mt-2"><button onClick={()=>loadCoeffs('esc')} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 bg-white border shadow-sm text-sm hover:bg-slate-50"><Upload className="w-4 h-4"/>Load ESC</button> <span className="text-xs text-slate-500">Status: {score2Bundle? 'loaded' : 'not loaded'}</span></div>
            </details>
          </Card>

          {/* ASCVD */}
          <Card title="ASCVD Pooled Cohort (on‑device)" right={<span className="text-xs text-slate-500">Experimental—verify on official tools</span>}>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <LabeledSelect label="Race" value={data.raceAsc ?? ""} onChange={setField("raceAsc")} options={[{label:"Select…",value:""},{label:"White/Other",value:"white_other"},{label:"Black",value:"black"}]} />
              <LabeledSelect label="BP treated" value={data.treatedBP===undefined?"":(data.treatedBP?"yes":"no")} onChange={(e:any)=>setData(d=>({...d, treatedBP: e.target.value==='yes'}))} options={[{label:"Select…",value:""},{label:"Yes",value:"yes"},{label:"No",value:"no"}]} />
            </div>
            <div className="mt-3 p-3 rounded-xl border bg-slate-50 text-sm">
              {pceOut ? (
                pceOut.risk10!==undefined ? <RiskBadge label="ASCVD 10‑year risk" value={pceOut.risk10}/> : <span className="text-amber-700">{pceOut.note}</span>
              ) : <span className="text-slate-600">Enter age, sex, race, TC, HDL, SBP (treated?), smoking, diabetes.</span>}
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium">Load ASCVD PCE coefficients (JSON)</summary>
              <textarea value={pceTxt} onChange={(e)=>setPceTxt(e.target.value)} rows={6} className="w-full rounded-xl border p-2 text-xs font-mono" placeholder='[ { "sex":"male", "race":"white_other", "s0_10":0.95, "mean_lp":0.0, "coefs": { "Intercept":0.0, "lnAge":0.0, "lnTC":0.0, "lnHDL":0.0, "lnSBP":0.0, "treatedBP":0.0, "smoker":0.0, "diabetes":0.0, "lnAge_lnTC":0.0, "lnAge_lnHDL":0.0, "lnAge_lnSBP":0.0, "lnAge_smoker":0.0, "lnAge_diabetes":0.0 } } ]'></textarea>
              <div className="mt-2"><button onClick={()=>loadCoeffs('pce')} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 bg-white border shadow-sm text-sm hover:bg-slate-50"><Upload className="w-4 h-4"/>Load ASCVD</button> <span className="text-xs text-slate-500">Status: {pceBundle? 'loaded' : 'not loaded'}</span></div>
            </details>
          </Card>
        </div>

        {/* QRISK3 */}
        <Card title="QRISK3 (loader‑based)" right={<span className="text-xs text-slate-500">Use official QRISK3 to verify</span>}>
          <p className="text-sm text-slate-600 mb-3">This app can compute QRISK3 if you load a compatible JSON with baseline survival and coefficients. We expose common variables (age, male/female, SBP, smoker, diabetes, non‑HDL). Map any additional variables as needed in your JSON.</p>
          <div className="p-3 rounded-xl border bg-slate-50 text-sm">
            {qriskOut ? (qriskOut.risk10!==undefined ? <RiskBadge label="QRISK3 10‑year risk" value={qriskOut.risk10}/> : <span className="text-amber-700">{qriskOut.note}</span>) : <span className="text-slate-600">Provide coefficients to compute locally.</span>}
          </div>
          <details className="mt-3">
            <summary className="cursor-pointer text-sm font-medium">Load QRISK3 model (JSON)</summary>
            <textarea value={qriskTxt} onChange={(e)=>setQRiskTxt(e.target.value)} rows={6} className="w-full rounded-xl border p-2 text-xs font-mono" placeholder='{ "s0_10": 0.97, "mean_lp": 0.0, "coefs": { "age": 0.0, "male": 0.0, "sbp": 0.0, "smoker": 0.0, "diabetes": 0.0, "nonhdl": 0.0 } }'></textarea>
            <div className="mt-2"><button onClick={()=>loadCoeffs('qrisk')} className="inline-flex items-center gap-2 rounded-xl px-3 py-2 bg-white border shadow-sm text-sm hover:bg-slate-50"><Upload className="w-4 h-4"/>Load QRISK3</button> <span className="text-xs text-slate-500">Status: {qRiskModel? 'loaded' : 'not loaded'}</span></div>
          </details>
          <div className="mt-3 flex flex-wrap gap-2">
            <a className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border text-sm hover:bg-slate-50" href="https://qrisk.org/three/" target="_blank" rel="noreferrer">Open QRISK3 <ExternalLink className="w-4 h-4"/></a>
          </div>
        </Card>

        {/* What‑if scenario compare */}
        <Card title="What‑if: effect of lowering SBP and non‑HDL" right={<span className="text-xs text-slate-500">For guidance only</span>}>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <LabeledInput label="Δ SBP (mmHg)" type="number" value={deltaSBP} onChange={(e)=>setDeltaSBP(Number((e.target as HTMLInputElement).value||0))} hint="e.g., −10 mmHg" />
            <LabeledInput label={`Δ non‑HDL (${units.lipids==="mmol"?"mmol/L":"mg/dL"})`} type="number" value={units.lipids==="mmol"?deltaNonHDL: Number((mmolLtoMgDl.cholesterol(deltaNonHDL)).toFixed(1))} onChange={(e)=>{
              const v = toNumber((e.target as HTMLInputElement).value);
              setDeltaNonHDL(units.lipids==="mmol"? (v ?? 0) : mgDlToMmolL.cholesterol(v ?? 0));
            }} hint="e.g., −0.5 mmol/L (~−19 mg/dL)" />
          </div>
          <div className="mt-3 grid md:grid-cols-3 gap-3 text-sm">
            <div className="rounded-xl border p-3">
              <div className="font-medium">Current</div>
              <ul className="mt-1 text-slate-700">
                <li>SBP: {data.sbp ?? '—'} mmHg</li>
                <li>non‑HDL: {baseNonHDL!==undefined ? (units.lipids==='mmol'? baseNonHDL.toFixed(2)+' mmol/L' : Math.round(mmolLtoMgDl.cholesterol(baseNonHDL))+' mg/dL') : '—'}</li>
              </ul>
              <div className="mt-2 text-slate-600">
                {escOut && escOut.risk10!==undefined && <RiskBadge label="ESC" value={escOut.risk10}/>} {pceOut && pceOut.risk10!==undefined && <div className="mt-1"><RiskBadge label="ASCVD" value={pceOut.risk10}/></div>}
              </div>
            </div>
            <div className="rounded-xl border p-3">
              <div className="font-medium">Scenario</div>
              <ul className="mt-1 text-slate-700">
                <li>SBP: {scenario? scenario.sbp : '—'} mmHg</li>
                <li>non‑HDL: {scenario? (units.lipids==='mmol'? scenario.nonhdl.toFixed(2)+' mmol/L' : Math.round(mmolLtoMgDl.cholesterol(scenario.nonhdl))+' mg/dL') : '—'}</li>
              </ul>
              <div className="mt-2 text-slate-600">
                {scenario && data.age && data.sex && data.escRegion && score2Bundle && <RiskBadge label="ESC" value={computeScore2(score2Bundle,{age: data.age!, sex: data.sex as any, region: data.escRegion!, sbp: scenario.sbp, nonhdl: scenario.nonhdl, smoker: !!data.smoker, diabetes: !!data.diabetes}).risk10}/>}
                {scenario && data.age && data.sex && data.raceAsc && pceBundle && <div className="mt-1"><RiskBadge label="ASCVD" value={computeASCVD(pceBundle,{age: data.age!, sex: data.sex as any, race: data.raceAsc as any, tc: (data.tc??0), hdl: (data.hdl??1), sbp: scenario.sbp, treated: !!data.treatedBP, smoker: !!data.smoker, diabetes: !!data.diabetes}).risk10}/></div>}
              </div>
            </div>
            <div className="rounded-xl border p-3">
              <div className="font-medium">Difference</div>
              <div className="mt-2 text-slate-700">
                {escOut && escOut.risk10!==undefined && scenario && score2Bundle && data.age && data.sex && data.escRegion && (
                  (()=>{ const newR = computeScore2(score2Bundle,{age:data.age!, sex:data.sex as any, region:data.escRegion!, sbp:scenario.sbp, nonhdl:scenario.nonhdl, smoker:!!data.smoker, diabetes:!!data.diabetes}).risk10; return <DeltaRow label="ESC" base={escOut.risk10!} next={newR!}/> })()
                )}
                {pceOut && pceOut.risk10!==undefined && scenario && pceBundle && data.age && data.sex && data.raceAsc && (
                  (()=>{ const newR = computeASCVD(pceBundle,{age:data.age!, sex:data.sex as any, race:data.raceAsc as any, tc:(data.tc??0), hdl:(data.hdl??1), sbp:scenario.sbp, treated:!!data.treatedBP, smoker:!!data.smoker, diabetes:!!data.diabetes}).risk10; return <div className="mt-1"><DeltaRow label="ASCVD" base={pceOut.risk10!} next={newR!}/></div>; })()
                )}
              </div>
            </div>
          </div>
        </Card>

        {/* Summary */}
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="mt-8">
          <div className="rounded-2xl border bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold">Your Summary</h2>
                <StatusBadge status={ (()=>{ const statuses = Object.values(results).map((r:any)=>r.status).filter((s:any)=>s!=="missing"); if(!statuses.length) return 'missing'; if(statuses.includes('high')) return 'high'; if(statuses.includes('borderline')) return 'borderline'; return 'good'; })() as any } />
              </div>
              <small className="text-slate-500">Educational use only</small>
            </div>
            <div className="mt-4 grid md:grid-cols-2 gap-5">
              {[
                { title: "Vitals & Body", keys: ["bp", "rhr", "bmi", "waist", "whtr"]},
                { title: "Cholesterol", keys: ["ldl", "hdl", "nonhdl", "tg"]},
                { title: "Glucose", keys: ["hba1c", "fpg"]},
                { title: "Lifestyle", keys: ["activity", "alcohol", "smoking"]},
              ].map((sec) => (
                <div key={sec.title}>
                  <h3 className="text-sm font-semibold text-slate-700 mb-2">{sec.title}</h3>
                  <ul className="space-y-2">
                    {sec.keys.map((k:any) => {
                      const r = (results as any)[k] as EvalResult;
                      return (
                        <li key={k} className="flex items-start justify-between gap-4 rounded-xl border bg-slate-50 p-3">
                          <div>
                            <div className="font-medium text-sm">{r.label}</div>
                            <div className="text-xs text-slate-600">{r.value || "—"}</div>
                            {r.note && <div className="text-xs text-slate-500 mt-1">{r.note}</div>}
                          </div>
                          <StatusBadge status={r.status} />
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </motion.div>

        <footer className="mt-6 text-xs text-slate-500 leading-relaxed">
          Validation ranges applied. Risk engines are experimental; load official coefficient packs for ESC, ASCVD and QRISK3 to compute locally. Always confirm results on official calculators before making decisions.
        </footer>
      </div>
    </div>
  );
}

function RiskBadge({ label, value }:{label:string; value?:number}){
  if (value===undefined) return null;
  const pct = (100*value).toFixed(1)+"%";
  let cls = "bg-slate-100 text-slate-800 border-slate-200";
  const p = value;
  if (p<0.05) cls = "bg-green-100 text-green-800 border-green-200"; else if (p<0.10) cls = "bg-amber-100 text-amber-800 border-amber-200"; else if (p<0.20) cls = "bg-red-100 text-red-800 border-red-200"; else cls = "bg-purple-100 text-purple-800 border-purple-200";
  return <span className={`inline-flex items-center gap-2 px-2 py-1 rounded-full text-xs border ${cls}`}>{label}: <strong>{pct}</strong></span>;
}

function DeltaRow({label, base, next}:{label:string; base:number; next:number}){
  const diff = (next - base);
  const sign = diff>0?'+':'';
  const pct = (100*next).toFixed(1)+'%';
  const deltaPct = (100*diff).toFixed(1)+'%';
  return <div className="inline-flex items-center gap-2"><span className="text-slate-700">{label}:</span> <span className="font-medium">{pct}</span> <span className={`text-xs ${diff<=0? 'text-green-700':'text-rose-700'}`}>({sign}{deltaPct})</span></div>;
}

// ===== Range evaluation (reused from previous versions) =====
function evaluate(d: FormData) {
  const results: Record<string, EvalResult> = {};
  const bmi = d.heightCm && d.weightKg ? d.weightKg / Math.pow(d.heightCm / 100, 2) : undefined;
  const nonHDL = d.tc !== undefined && d.hdl !== undefined ? d.tc - d.hdl : undefined;
  const whtr = d.waistCm !== undefined && d.heightCm ? d.waistCm / d.heightCm : undefined;

  // BP
  if (d.sbp !== undefined && d.dbp !== undefined) {
    const high = d.sbp >= 140 || d.dbp >= 90; const borderline = (d.sbp >= 130 && d.sbp < 140) || (d.dbp >= 80 && d.dbp < 90);
    results.bp = { label: "Blood pressure", value: `${d.sbp}/${d.dbp} mmHg`, status: high ? "high" : borderline ? "borderline" : "good", note: "Target <140/90 mmHg (most adults)." };
  } else { results.bp = { label: "Blood pressure", value: "", status: "missing", note: "Enter both systolic & diastolic." }; }

  // RHR
  if (d.rhr !== undefined) {
    const high = d.rhr > 90 || d.rhr < 50; const borderline = (d.rhr >= 80 && d.rhr <= 90) || (d.rhr >= 50 && d.rhr < 60);
    results.rhr = { label: "Resting heart rate", value: `${d.rhr} bpm`, status: high ? "high" : borderline ? "borderline" : "good", note: "Typical resting 60–100 bpm; 50–70 common in active people." };
  } else { results.rhr = { label: "Resting heart rate", value: "", status: "missing" }; }

  // BMI
  if (bmi !== undefined) {
    const high = bmi >= 30 || bmi < 18.5; const borderline = (bmi >= 25 && bmi < 30) || (bmi >= 18.5 && bmi < 20);
    results.bmi = { label: "Body mass index", value: `${bmi.toFixed(1)}`, status: high ? "high" : borderline ? "borderline" : "good", note: "Healthy BMI 18.5–24.9 for most adults." };
  } else { results.bmi = { label: "Body mass index", value: "", status: "missing", note: "Add height & weight." }; }

  // Waist (ethnicity/sex)
  if (d.waistCm !== undefined && d.sex) {
    const cat = d.ethnicity || "europid"; const male = d.sex === "male"; let hi = 0, very = 0;
    if (male) { if (cat === "south_east_asian") { hi = 90; very = 100; } else { hi = 94; very = 102; } } else { hi = 80; very = 88; }
    const high = d.waistCm >= very; const borderline = d.waistCm >= hi && d.waistCm < very;
    const note = male ? (cat === "south_east_asian" ? "Aim <90 cm (very high ≥100 cm) for South/East Asian men." : "Aim <94 cm (very high ≥102 cm) for most men.") : "Aim <80 cm (very high ≥88 cm).";
    results.waist = { label: "Waist circumference", value: `${d.waistCm} cm`, status: high ? "high" : borderline ? "borderline" : "good", note };
  } else { results.waist = { label: "Waist circumference", value: "", status: "missing", note: "Add sex, ethnicity & waist size." }; }

  // WHtR
  if (whtr !== undefined) {
    const high = whtr >= 0.60; const borderline = !high && whtr >= 0.50;
    results.whtr = { label: "Waist-to-height ratio", value: whtr.toFixed(2), status: high ? "high" : borderline ? "borderline" : "good", note: "Aim <0.50 (keep waist less than half your height)." };
  } else { results.whtr = { label: "Waist-to-height ratio", value: "", status: "missing", note: "Add waist & height." }; }

  // Lipids
  if (d.ldl !== undefined) {
    const high = d.ldl >= 3.0; const borderline = !high && d.ldl >= 2.6; results.ldl = { label: "LDL cholesterol", value: `${d.ldl.toFixed(2)} mmol/L`, status: high ? "high" : borderline ? "borderline" : "good", note: "General target <3.0 mmol/L (may be lower if high-risk)." };
  } else { results.ldl = { label: "LDL cholesterol", value: "", status: "missing" }; }
  if (d.hdl !== undefined && d.sex) {
    const lowCut = d.sex === "female" ? 1.2 : 1.0; const low = d.hdl < lowCut; const borderline = !low && d.hdl < 1.5;
    results.hdl = { label: "HDL cholesterol", value: `${d.hdl.toFixed(2)} mmol/L`, status: low ? "high" : (borderline ? "borderline" : "good"), note: d.sex === "female" ? ">=1.2 mmol/L desirable." : ">=1.0 mmol/L desirable." };
  } else { results.hdl = { label: "HDL cholesterol", value: "", status: "missing", note: "Add HDL & sex." }; }
  if (nonHDL !== undefined) {
    const high = nonHDL >= 3.8; const borderline = !high && nonHDL >= 3.4; results.nonhdl = { label: "Non-HDL cholesterol", value: `${nonHDL.toFixed(2)} mmol/L`, status: high ? "high" : borderline ? "borderline" : "good", note: "Target <3.8 mmol/L (general)." };
  } else { results.nonhdl = { label: "Non-HDL cholesterol", value: "", status: "missing", note: "Calculated as Total − HDL." }; }
  if (d.tg !== undefined) {
    const high = d.tg >= 1.7; const borderline = !high && d.tg >= 1.2; results.tg = { label: "Triglycerides", value: `${d.tg.toFixed(2)} mmol/L`, status: high ? "high" : borderline ? "borderline" : "good", note: "Aim <1.7 mmol/L." };
  } else { results.tg = { label: "Triglycerides", value: "", status: "missing" }; }

  // Glycaemia
  if (d.hba1c !== undefined) {
    const high = d.hba1c >= 48; const borderline = !high && d.hba1c >= 42; results.hba1c = { label: "HbA1c (IFCC)", value: `${d.hba1c} mmol/mol`, status: high ? "high" : borderline ? "borderline" : "good", note: "Normal <42; 42–47 prediabetes; ≥48 diabetes (context needed)." };
  } else { results.hba1c = { label: "HbA1c", value: "", status: "missing", note: "Add HbA1c." }; }
  if (d.fpg !== undefined) {
    const high = d.fpg >= 7.0; const borderline = !high && d.fpg >= 5.6; results.fpg = { label: "Fasting glucose", value: `${d.fpg.toFixed(1)} mmol/L`, status: high ? "high" : borderline ? "borderline" : "good", note: "Normal <5.6; 5.6–6.9 impaired; ≥7.0 diabetes (context)." };
  } else { results.fpg = { label: "Fasting glucose", value: "", status: "missing" }; }

  // Lifestyle
  if (d.weeklyMinutes !== undefined) {
    const good = d.weeklyMinutes >= 150; const borderline = d.weeklyMinutes >= 60 && d.weeklyMinutes < 150; results.activity = { label: "Weekly activity", value: `${d.weeklyMinutes} min/wk`, status: good ? "good" : borderline ? "borderline" : "high", note: "Aim ≥150 min moderate or ≥75 min vigorous per week." };
  } else { results.activity = { label: "Weekly activity", value: "", status: "missing" }; }
  if (d.alcoholUnits !== undefined) {
    const high = d.alcoholUnits > 14; const borderline = !high && d.alcoholUnits > 0; results.alcohol = { label: "Alcohol (UK units)", value: `${d.alcoholUnits} units/wk`, status: high ? "high" : borderline ? "borderline" : "good", note: "Keep ≤14 units/week, spread over ≥3 days." };
  } else { results.alcohol = { label: "Alcohol (UK units)", value: "", status: "missing" }; }
  if (d.smoker !== undefined) { results.smoking = { label: "Smoking status", value: d.smoker ? "Smoker" : "Non-smoker", status: d.smoker ? "high" : "good", note: d.smoker ? "Stopping smoking rapidly lowers risk." : "Great—keep it up!" };
  } else { results.smoking = { label: "Smoking status", value: "", status: "missing" }; }

  return { results, derived: { bmi, nonHDL, whtr } };
}

function escRegionLabel(v?: EscRegion){ if (!v) return ""; if (v === "very_high") return "very‑high"; return v; }
