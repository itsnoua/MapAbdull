// src/pages/AbhaPage.jsx
import { useState, useEffect, useMemo, useRef } from "react";
import { Link } from "react-router-dom";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import { supabase } from "../supabase";

// قائمة البلديات المدمجة لأبها
const ABHA_MUNICIPALITIES = [
    "نطاق خدمة مدينة أبها",
    "فرع مريه",
    "فرع مدينة سلطان",
    "فرع الشعف",
    "فرع السوده",
    "أمانة منطقة عسير",
    "بلدية العرين الفرعيه",
    null
];

// أيقونة الماركر
function pinIcon(color = "#3b82f6") {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="42" viewBox="0 0 32 42">
    <path d="M16 0C7.16 0 0 7.16 0 16c0 12 16 26 16 26s16-14 16-26C32 7.16 24.84 0 16 0z" fill="${color}"/>
    <circle cx="16" cy="14" r="6" fill="white"/>
  </svg>`;
    return L.divIcon({
        html: svg,
        className: "custom-marker",
        iconSize: [32, 42],
        iconAnchor: [16, 42],
        popupAnchor: [0, -42],
    });
}

// أيقونة الكلاستر
function createClusterCustomIcon(cluster) {
    const count = cluster.getChildCount();
    let size = "small";
    if (count > 50) size = "large";
    else if (count > 20) size = "medium";

    return L.divIcon({
        html: `<div class="cluster-icon cluster-${size}">${count}</div>`,
        className: "custom-cluster",
        iconSize: [40, 40],
    });
}

// تحقق الإحداثيات
function parseCoordinates(x, y) {
    const LAT_MIN = 16, LAT_MAX = 33;
    const LNG_MIN = 34, LNG_MAX = 56;

    const xNum = Number(x);
    const yNum = Number(y);

    if (!Number.isFinite(xNum) || !Number.isFinite(yNum)) {
        return { lat: 0, lng: 0, valid: false };
    }

    if (yNum >= LAT_MIN && yNum <= LAT_MAX && xNum >= LNG_MIN && xNum <= LNG_MAX) {
        return { lat: yNum, lng: xNum, valid: true };
    }

    if (xNum >= LAT_MIN && xNum <= LAT_MAX && yNum >= LNG_MIN && yNum <= LNG_MAX) {
        return { lat: xNum, lng: yNum, valid: true };
    }

    return { lat: 0, lng: 0, valid: false };
}

// مكون لضبط حدود الخريطة مرة واحدة فقط
function FitBoundsOnce({ bounds }) {
    const map = useMap();
    const hasFitted = useRef(false);

    useEffect(() => {
        if (bounds && bounds.isValid() && !hasFitted.current) {
            map.fitBounds(bounds, { padding: [50, 50], maxZoom: 13 });
            hasFitted.current = true;
        }
    }, [map, bounds]);

    return null;
}

// مكون الـ Popup مع خيار التحقق
function FacilityPopup({ facility, coords, onExistsChange }) {
    const [exists, setExists] = useState(facility.exists_on_ground !== false);
    const [updating, setUpdating] = useState(false);

    const googleMapsUrl = `https://www.google.com/maps?q=${coords.lat},${coords.lng}`;

    const handleExistsChange = async (e) => {
        const newValue = e.target.checked;
        setUpdating(true);

        try {
            const { error } = await supabase
                .from("shelter_facilities")
                .update({ exists_on_ground: newValue })
                .eq("id", facility.id);

            if (error) throw error;

            setExists(newValue);
            if (onExistsChange) onExistsChange(facility.id, newValue);
        } catch (err) {
            console.error("Failed to update:", err);
            alert("فشل تحديث الحالة");
        } finally {
            setUpdating(false);
        }
    };

    return (
        <div className="popup-content">
            <h3 className="popup-title">{facility.name_ar || "---"}</h3>
            <div className="popup-info">
                <div className="popup-row">
                    <span className="popup-label">الفرع:</span>
                    <span className="popup-value">{facility.municipality || "غير محدد"}</span>
                </div>
                <div className="popup-row">
                    <span className="popup-label">رقم الشهادة:</span>
                    <span className="popup-value">{facility.certificate_no || "---"}</span>
                </div>
                <div className="popup-row">
                    <span className="popup-label">تاريخ الإنشاء:</span>
                    <span className="popup-value">{facility.created_date || "---"}</span>
                </div>

                {/* خانة التحقق من الوجود */}
                <div className="popup-checkbox">
                    <label className="checkbox-label">
                        <input
                            type="checkbox"
                            checked={exists}
                            onChange={handleExistsChange}
                            disabled={updating}
                        />
                        <span className="checkbox-text">
                            {updating ? "جاري التحديث..." : "موجود على الطبيعة"}
                        </span>
                    </label>
                </div>

                {/* رابط قوقل ماب */}
                <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="popup-gmaps-btn"
                >
                    فتح في قوقل ماب
                </a>
            </div>
        </div>
    );
}

// مكون الماركر الفردي
function FacilityMarker({ facility, onExistsChange }) {
    const coords = parseCoordinates(facility.x, facility.y);
    if (!coords.valid) return null;

    // أخضر = موجود على الطبيعة، أحمر = غير موجود، أزرق = لم يتم التحقق
    let color = "#3b82f6"; // أزرق افتراضي
    if (facility.exists_on_ground === true) {
        color = "#10b981"; // أخضر - موجود
    } else if (facility.exists_on_ground === false) {
        color = "#ef4444"; // أحمر - غير موجود
    }

    return (
        <Marker
            position={[coords.lat, coords.lng]}
            icon={pinIcon(color)}
        >
            <Popup className="facility-popup">
                <FacilityPopup
                    facility={facility}
                    coords={coords}
                    onExistsChange={onExistsChange}
                />
            </Popup>
        </Marker>
    );
}

export default function AbhaPage() {
    const [facilities, setFacilities] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        document.title = "أبها وفروعها";

        async function loadFacilities() {
            try {
                setLoading(true);
                setError("");

                const { data, error: dbError } = await supabase
                    .from("shelter_facilities")
                    .select("*")
                    .or(
                        ABHA_MUNICIPALITIES
                            .map(m => m === null ? "municipality.is.null" : `municipality.eq.${m}`)
                            .join(",")
                    );

                if (dbError) throw dbError;

                setFacilities(data || []);
            } catch (e) {
                console.error("Failed to load facilities:", e);
                setError(e?.message || "فشل تحميل البيانات");
            } finally {
                setLoading(false);
            }
        }

        loadFacilities();
    }, []);

    // تحديث حالة الوجود محلياً بدون إعادة تحميل
    const handleExistsChange = (id, newValue) => {
        setFacilities(prev =>
            prev.map(f => f.id === id ? { ...f, exists_on_ground: newValue } : f)
        );
    };

    // حساب حدود جميع النقاط
    const bounds = useMemo(() => {
        const validCoords = facilities
            .map(f => parseCoordinates(f.x, f.y))
            .filter(c => c.valid);

        if (validCoords.length === 0) return null;

        const latLngs = validCoords.map(c => [c.lat, c.lng]);
        return L.latLngBounds(latLngs);
    }, [facilities]);

    const defaultCenter = [18.2164, 42.5053];

    // حساب الإحصائيات
    const stats = useMemo(() => {
        const total = facilities.length;
        const valid = facilities.filter(f => parseCoordinates(f.x, f.y).valid).length;
        const noCoords = total - valid;
        const existsCount = facilities.filter(f => f.exists_on_ground === true).length;
        const notExistsCount = facilities.filter(f => f.exists_on_ground === false).length;
        return { total, valid, noCoords, exists: existsCount, notExists: notExistsCount };
    }, [facilities]);

    // المنشآت بدون إحداثيات
    const facilitiesWithoutCoords = useMemo(() => {
        return facilities.filter(f => !parseCoordinates(f.x, f.y).valid);
    }, [facilities]);

    const [showNoCoords, setShowNoCoords] = useState(false);

    return (
        <div className="municipality-page" dir="rtl">
            {/* Top Bar */}
            <div className="municipality-header glass">
                <Link to="/" className="back-button">
                    <span className="back-arrow">→</span>
                    <span>الرئيسية</span>
                </Link>

                <div className="municipality-title">
                    <h1>أبها وفروعها</h1>
                </div>

                <div className="municipality-stats">
                    <div className="stat-item">
                        <span className="stat-value">{stats.valid}</span>
                        <span className="stat-label">الكل</span>
                    </div>
                    <div className="stat-item stat-exists">
                        <span className="stat-value">{stats.exists}</span>
                        <span className="stat-label">موجود</span>
                    </div>
                    <div className="stat-item stat-not-exists">
                        <span className="stat-value">{stats.notExists}</span>
                        <span className="stat-label">غير موجود</span>
                    </div>
                    {stats.noCoords > 0 && (
                        <div
                            className="stat-item stat-no-coords"
                            onClick={() => setShowNoCoords(!showNoCoords)}
                            style={{ cursor: 'pointer' }}
                        >
                            <span className="stat-value">{stats.noCoords}</span>
                            <span className="stat-label">بدون إحداثيات</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Loading/Error States */}
            {loading && (
                <div className="loading-overlay">
                    <div className="loader-spinner" />
                    <span>جاري التحميل...</span>
                </div>
            )}

            {error && <div className="error-banner">{error}</div>}

            {/* قائمة المنشآت بدون إحداثيات */}
            {showNoCoords && facilitiesWithoutCoords.length > 0 && (
                <div className="no-coords-panel glass">
                    <div className="no-coords-header">
                        <h3>منشآت بدون إحداثيات ({facilitiesWithoutCoords.length})</h3>
                        <button className="close-btn" onClick={() => setShowNoCoords(false)}>✕</button>
                    </div>
                    <div className="no-coords-list">
                        {facilitiesWithoutCoords.map(f => (
                            <div key={f.id} className="no-coords-item">
                                <span className="no-coords-name">{f.name_ar || '---'}</span>
                                <span className="no-coords-cert">{f.certificate_no || '---'}</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Map */}
            <MapContainer
                center={defaultCenter}
                zoom={10}
                zoomControl={false}
                style={{ height: "100%", width: "100%", background: "var(--bg-darker)" }}
            >
                <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                {bounds && <FitBoundsOnce bounds={bounds} />}

                <MarkerClusterGroup
                    chunkedLoading
                    maxClusterRadius={60}
                    spiderfyOnMaxZoom={true}
                    showCoverageOnHover={false}
                    iconCreateFunction={createClusterCustomIcon}
                    disableClusteringAtZoom={18}
                    removeOutsideVisibleBounds={true}
                    animate={false}
                >
                    {facilities.map((f) => (
                        <FacilityMarker
                            key={f.id}
                            facility={f}
                            onExistsChange={handleExistsChange}
                        />
                    ))}
                </MarkerClusterGroup>
            </MapContainer>
        </div>
    );
}
