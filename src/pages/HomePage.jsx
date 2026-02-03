// src/pages/HomePage.jsx
import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../supabase";

// البلديات المدمجة في صفحة أبها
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

export default function HomePage() {
    const [municipalities, setMunicipalities] = useState([]);
    const [abhaCount, setAbhaCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        document.title = "AbdullMap - الصفحة الرئيسية";

        async function loadMunicipalities() {
            try {
                setLoading(true);

                // جلب البلديات مع عدد المنشآت
                const { data, error: dbError } = await supabase
                    .from("shelter_facilities")
                    .select("municipality");

                if (dbError) throw dbError;

                // تجميع البلديات وحساب العدد
                const counts = {};
                let abhaTotal = 0;

                data.forEach(item => {
                    const name = item.municipality;

                    // التحقق إذا كانت من فروع أبها
                    if (ABHA_MUNICIPALITIES.includes(name)) {
                        abhaTotal++;
                    } else {
                        const displayName = name || "غير محدد";
                        counts[displayName] = (counts[displayName] || 0) + 1;
                    }
                });

                setAbhaCount(abhaTotal);

                // تحويل لمصفوفة وترتيب بالعدد
                const sorted = Object.entries(counts)
                    .map(([name, count]) => ({ name, count }))
                    .sort((a, b) => b.count - a.count);

                setMunicipalities(sorted);
            } catch (e) {
                console.error("Failed to load municipalities:", e);
                setError(e?.message || "فشل تحميل البيانات");
            } finally {
                setLoading(false);
            }
        }

        loadMunicipalities();
    }, []);

    const totalFacilities = municipalities.reduce((sum, m) => sum + m.count, 0) + abhaCount;

    if (loading) {
        return (
            <div className="home-container">
                <div className="loading-overlay">
                    <div className="loader-spinner" />
                    <span>جاري التحميل...</span>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="home-container">
                <div className="error-banner">{error}</div>
            </div>
        );
    }

    return (
        <div className="home-container" dir="rtl">
            {/* Header */}
            <header className="home-header glass">
                <div className="header-stats">
                    <div className="stat-box">
                        <span className="stat-number">{totalFacilities}</span>
                        <span className="stat-label">منشأة</span>
                    </div>
                    <div className="stat-box">
                        <span className="stat-number">{municipalities.length + 1}</span>
                        <span className="stat-label">بلدية</span>
                    </div>
                </div>
            </header>

            {/* Grid of Municipalities */}
            <main className="municipalities-grid">
                {/* بطاقة أبها الموحدة في المقدمة */}
                <Link
                    to="/abha"
                    className="municipality-card glass abha-card"
                >

                    <h3 className="card-title">أبها وفروعها</h3>
                    <div className="card-count">
                        <span className="count-number">{abhaCount}</span>
                        <span className="count-label">منشأة</span>
                    </div>
                    <div className="card-arrow">←</div>
                </Link>

                {/* باقي البلديات */}
                {municipalities.map((m) => (
                    <Link
                        key={m.name}
                        to={`/municipality/${encodeURIComponent(m.name)}`}
                        className="municipality-card glass"
                    >

                        <h3 className="card-title">{m.name}</h3>
                        <div className="card-count">
                            <span className="count-number">{m.count}</span>
                            <span className="count-label">منشأة</span>
                        </div>
                        <div className="card-arrow">←</div>
                    </Link>
                ))}
            </main>

            {/* Footer */}
            <footer className="home-footer">
                <p>© 2026 نوره المطوع | إدارة الرقابة الشاملة | أمانة منطقة عسير - جميع الحقوق محفوظة</p>
            </footer>
        </div>
    );
}

