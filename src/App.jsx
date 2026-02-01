import { useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import L from "leaflet";
import { MapContainer, TileLayer, Marker } from "react-leaflet";

// =====================
// Helpers
// =====================
function googleUrl(lat, lng) {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}

function normalizeStatus(row) {
  const raw = (row?.visit_status ?? row?.status ?? "UNVISITED") + "";
  const s = raw.toUpperCase();
  if (s === "COMPLIANT") return "COMPLIANT";
  if (s === "NON_COMPLIANT") return "NON_COMPLIANT";
  return "UNVISITED";
}

function colorForStatus(status) {
  const s = (status || "UNVISITED").toUpperCase();
  if (s === "COMPLIANT") return "#22c55e"; // Green
  if (s === "NON_COMPLIANT") return "#ef4444"; // Red
  return "#9ca3af"; // Gray for unvisited
}

function pinIcon(color = "#cd853f") {
  const svg = `
  <svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur in="SourceAlpha" stdDeviation="1.5" />
        <feOffset dx="0" dy="1" result="offsetblur" />
        <feComponentTransfer>
          <feFuncA type="linear" slope="0.3" />
        </feComponentTransfer>
        <feMerge>
          <feMergeNode />
          <feMergeNode in="SourceGraphic" />
        </feMerge>
      </filter>
    </defs>
    <path d="M17 43C17 43 2 27.8 2 16.5C2 8.5 8.7 2 17 2C25.3 2 32 8.5 32 16.5C32 27.8 17 43 17 43Z"
      fill="${color}" stroke="rgba(57, 32, 21, 0.2)" stroke-width="1.5" filter="url(#shadow)"/>
    <circle cx="17" cy="16.5" r="6.5" fill="white" fill-opacity="0.9"/>
  </svg>
  `;
  return L.divIcon({
    className: "pin-icon",
    html: svg,
    iconSize: [34, 44],
    iconAnchor: [17, 42],
  });
}

function useIsMobile(bp = 768) {
  const [m, setM] = useState(() => window.innerWidth < bp);
  useEffect(() => {
    const on = () => setM(window.innerWidth < bp);
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, [bp]);
  return m;
}

// =====================
// App
// =====================
export default function App() {
  useEffect(() => {
    console.log("APP VERSION FINAL 🔥");
    document.title = "APP VERSION FINAL 🔥";
  }, []);

  const isMobile = useIsMobile(768);

  const [pin, setPin] = useState("");
  const [authedPin, setAuthedPin] = useState(""); // PIN بعد الدخول
  const [points, setPoints] = useState([]);
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState(null);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const center = useMemo(() => {
    const p = points?.[0];
    if (!p) return [24.7136, 46.6753]; // default
    return [Number(p.lat), Number(p.lng)];
  }, [points]);

  const stats = useMemo(() => {
    const displayedCount = points.length;

    // Use real counts from summary if available, otherwise fall back to displayed data
    const totalFromDB = summary?.total_points ?? displayedCount;
    const visitedFromDB = summary?.visited_points ?? 0;
    const compliantFromDB = summary?.compliant_points ?? 0;
    const nonCompliantFromDB = summary?.non_compliant_points ?? 0;

    const percent = totalFromDB ? Math.round((visitedFromDB / totalFromDB) * 100) : 0;
    const inspectorName = summary?.inspector_name || points[0]?.inspector_name || "---";
    const zoneName = summary?.zone_name || points[0]?.zone_name || "---";

    return {
      displayedCount,
      total: totalFromDB,
      done: visitedFromDB,
      ok: compliantFromDB,
      bad: nonCompliantFromDB,
      percent,
      inspectorName,
      zoneName
    };
  }, [points, summary]);

  async function loadSummary(pinValue) {
    try {
      const { data, error } = await supabase.rpc("get_inspector_summary_by_pin", {
        p_pin: pinValue,
      });
      if (error) throw error;
      if (data && data.length > 0) {
        setSummary(data[0]);
      }
    } catch (e) {
      console.error("Failed to load summary:", e);
    }
  }

  async function loadPoints(pinValue) {
    try {
      setLoading(true);
      setError("");

      const { data, error } = await supabase.rpc("get_points_by_pin", {
        p_pin: pinValue,
      });

      if (error) throw error;

      const rows = (data || []).map((r) => ({
        ...r,
        // نخزن حالة موحدة
        visit_status: normalizeStatus(r),
      }));

      setPoints(rows);
      setSelected(null);
      setAuthedPin(pinValue);

      // Load summary after successful login
      await loadSummary(pinValue);
    } catch (e) {
      setError(e?.message || String(e));
      setPoints([]);
      setSelected(null);
      setAuthedPin("");
      setSummary(null);
    } finally {
      setLoading(false);
    }
  }

  async function login() {
    if (pin.length !== 4) return;
    await loadPoints(pin);
  }

  async function refresh() {
    if (!authedPin) return;
    await loadPoints(authedPin);
    await loadSummary(authedPin);
  }

  // شاشة الدخول
  if (!authedPin) {
    return (
      <div className="login-container">
        <div className="login-card glass">
          <div className="login-header">
            <h1>تسجيل الدخول</h1>
          </div>

          <div className="login-form">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={pin}
              autoFocus
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))}
              placeholder="••••"
              className="login-input"
            />
            <button
              onClick={login}
              disabled={loading || pin.length !== 4}
              className="login-btn"
            >
              {loading ? <span className="loader" /> : "دخول"}
            </button>
          </div>

          {error && <div className="login-error">{error}</div>}

          <div className="login-footer">
            ادارة الرقابة الشامله © {new Date().getFullYear()}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container" dir="rtl">
      {/* Top Stats Bar */}
      <div className="top-stats glass">
        <div className="stat-group">
          <div className="stat-item">
            <span className="stat-label">المراقب</span>
            <span className="stat-value">{stats.inspectorName}</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-label">النطاق</span>
            <span className="stat-value">{stats.zoneName}</span>
          </div>
        </div>
        <div className="stat-group">
          <div className="stat-item">
            <span className="stat-label">المعروض</span>
            <span className="stat-value">{stats.displayedCount} / {stats.total}</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-label">المنجز</span>
            <span className="stat-value text-success">{stats.done}</span>
          </div>
          <div className="stat-divider" />
          <div className="stat-item">
            <span className="stat-label">النسبة</span>
            <span className="stat-value text-primary">{stats.percent}%</span>
          </div>
        </div>
      </div>

      <MapContainer
        center={center}
        zoom={12}
        zoomControl={false}
        style={{ height: "100%", width: "100%", background: "var(--bg-darker)" }}
      >
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />

        {points.map((p) => {
          const lat = Number(p.lat);
          const lng = Number(p.lng);
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

          const status = normalizeStatus(p);
          const icon = pinIcon(colorForStatus(status));

          return (
            <Marker
              key={p.point_id}
              position={[lat, lng]}
              icon={icon}
              eventHandlers={{
                click: () => setSelected(p),
              }}
            />
          );
        })}
      </MapContainer>

      {/* Panel / Bottom Sheet */}
      {selected &&
        (isMobile ? (
          <BottomSheet
            point={selected}
            pin={authedPin}
            onClose={() => setSelected(null)}
            onSaved={(newStatus) => {
              setPoints((prev) =>
                prev.map((x) =>
                  x.point_id === selected.point_id
                    ? { ...x, visit_status: newStatus, status: newStatus }
                    : x
                )
              );
              setSelected((s) => (s ? { ...s, visit_status: newStatus, status: newStatus } : s));
              refresh();
            }}
          />
        ) : (
          <SidePanel
            point={selected}
            pin={authedPin}
            onClose={() => setSelected(null)}
            onSaved={(newStatus) => {
              setPoints((prev) =>
                prev.map((x) =>
                  x.point_id === selected.point_id
                    ? { ...x, visit_status: newStatus, status: newStatus }
                    : x
                )
              );
              setSelected((s) => (s ? { ...s, visit_status: newStatus, status: newStatus } : s));
              refresh();
            }}
          />
        ))}
    </div>
  );
}

// =====================
// Panels
// =====================
function SidePanel({ point, pin, onClose, onSaved }) {
  return (
    <div className="side-panel glass">
      <Header point={point} onClose={onClose} />
      <div className="panel-content">
        <Info point={point} />

        <a
          href={googleUrl(point.lat, point.lng)}
          target="_blank"
          rel="noreferrer"
          className="gmaps-btn"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
          فتح في خرائط جوجل
        </a>

        <div className="divider" />

        <VisitForm pin={pin} point={point} onSaved={onSaved} />
      </div>
    </div>
  );
}

function BottomSheet({ point, pin, onClose, onSaved }) {
  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet glass" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <Header point={point} onClose={onClose} />
        <div className="sheet-content">
          <Info point={point} />

          <a
            href={googleUrl(point.lat, point.lng)}
            target="_blank"
            rel="noreferrer"
            className="gmaps-btn"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
            فتح في خرائط جوجل
          </a>

          <div className="divider" />

          <VisitForm pin={pin} point={point} onSaved={onSaved} />
        </div>
      </div>
    </div>
  );
}

function Header({ point, onClose }) {
  return (
    <div className="panel-header">
      <div className="header-info">
        <h3>{point.name || "تفاصيل النقطة"}</h3>
      </div>

      <button onClick={onClose} className="close-btn">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
      </button>
    </div>
  );
}

function Info({ point }) {
  return (
    <div className="meta-grid">
      <div className="meta-item">
        <span className="label">اسم المراقب</span>
        <span className="value">{point.inspector_name || point.user_name || "---"}</span>
      </div>
      <div className="meta-item">
        <span className="label">اسم المنطقة</span>
        <span className="value">{point.zone_name || `نطاق: ${point.zone_id || "---"}`}</span>
      </div>
    </div>
  );
}

// =====================
// Visit Form (Compliance)
// =====================
function VisitForm({ pin, point, onSaved }) {
  const [hasCompliance, setHasCompliance] = useState(true);
  const [complianceNo, setComplianceNo] = useState("");
  const [otherNo, setOtherNo] = useState("");

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    // لما تتغير النقطة، نعيد ضبط الفورم حسب حالتها الحالية
    const s = normalizeStatus(point);
    const isHas = s !== "NON_COMPLIANT";
    setHasCompliance(isHas);
    setFormError("");
  }, [point?.point_id]);



  async function save() {
    try {
      setSaving(true);
      setFormError("");

      if (hasCompliance && !complianceNo.trim()) {
        setFormError("يرجى ادخال رقم الشهادة");
        return;
      }
      if (!hasCompliance && !otherNo.trim()) {
        setFormError("يرجى ادخال رقم الزياره");
        return;
      }

      const { error } = await supabase.rpc("create_visit_by_pin", {
        p_pin: pin,
        p_point_id: point.point_id,
        p_has_compliance: hasCompliance,
        p_compliance_no: hasCompliance ? complianceNo.trim() : null,
        p_other_no: !hasCompliance ? otherNo.trim() : null,
      });

      if (error) throw error;

      alert("تم الحفظ ✅");

      const newStatus = hasCompliance ? "COMPLIANT" : "NON_COMPLIANT";
      onSaved?.(newStatus);

      setComplianceNo("");
      setOtherNo("");
    } catch (e) {
      setFormError(e?.message || String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="visit-form">
      <div style={{ marginBottom: 24 }}>
        <label className="checkbox-field">
          <input
            type="checkbox"
            checked={hasCompliance}
            onChange={(e) => setHasCompliance(e.target.checked)}
          />
          <div className="checkbox-custom" />
          <span>له شهادة امتثال؟</span>
        </label>
      </div>

      {hasCompliance ? (
        <div className="input-group">
          <label>رقم شهادة الامتثال</label>
          <input
            value={complianceNo}
            onChange={(e) => {
              setComplianceNo(e.target.value);
              setFormError("");
            }}
            placeholder=""
            className="field-input"
            autoFocus
          />
        </div>
      ) : (

        <div className="input-group">
          <label>رقم الزياره</label>
          <input
            value={otherNo}
            onChange={(e) => {
              setOtherNo(e.target.value);
              setFormError("");
            }}
            placeholder=""
            className="field-input"
            autoFocus
          />
        </div>
      )}

      {formError && <div className="form-inline-error">{formError}</div>}



      <button
        onClick={save}
        disabled={saving}
        className={`submit-btn ${saving ? "loading" : ""}`}
      >
        {saving ? "جاري الحفظ..." : "حفظ الزيارة"}
      </button>
    </div>
  );
}

const styles = {}; // Inline styles removed

// =====================
// Styles (ATM-like)
// =====================
// Styles removed effectively
