// tools/seed.mjs
// سكربت لرفع بيانات منشآت الإيواء من CSV إلى Supabase
import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";

function mustEnv(name) {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}

const SUPABASE_URL = mustEnv("VITE_SUPABASE_URL");
const SERVICE_ROLE = mustEnv("SUPABASE_SERVICE_ROLE_KEY");

console.log("SEED URL =", SUPABASE_URL);

const sb = createClient(SUPABASE_URL, SERVICE_ROLE, {
  auth: { persistSession: false },
});

function parseCSV(csvText) {
  const lines = csvText.split("\n").filter(line => line.trim());
  if (lines.length === 0) return [];

  // أول سطر هو العناوين
  const headers = lines[0].split(",").map(h => h.trim());

  const rows = [];
  for (let i = 1; i < lines.length; i++) {
    const values = lines[i].split(",");
    const row = {};
    headers.forEach((header, index) => {
      row[header] = values[index]?.trim() || "";
    });
    rows.push(row);
  }
  return rows;
}

function toNumber(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

async function main() {
  // قراءة ملف CSV
  const csvPath = path.resolve(process.cwd(), "public/data/كامل منشأت الايواء.csv");
  const csvText = fs.readFileSync(csvPath, "utf-8");
  const csvRows = parseCSV(csvText);

  console.log(`📄 Found ${csvRows.length} rows in CSV`);

  // تحويل البيانات للصيغة المطلوبة
  const facilities = csvRows.map((row, index) => {
    const x = toNumber(row["X"]);
    const y = toNumber(row["Y"]);

    // تخطي الصفوف بدون إحداثيات
    if (x === null || y === null) {
      console.log(`⚠️ Row ${index + 1} skipped: missing coordinates`);
      return null;
    }

    return {
      name_ar: row["اسم المنشأة العربي"] || null,
      municipality: row["البلدية"] || null,
      certificate_no: String(row["رقم الشهادة"] || ""), // نص لتجنب التحويل العلمي
      created_date: row["تاريخ انشاء المنشأة"] || null,
      url: row["الرابط"] === "الرابط" ? null : (row["الرابط"] || null),
      x: x,
      y: y,
    };
  }).filter(Boolean);

  console.log(`✅ Valid facilities: ${facilities.length}`);

  // رفع البيانات على دفعات
  let uploaded = 0;
  for (const batch of chunk(facilities, 200)) {
    const { error } = await sb
      .from("shelter_facilities")
      .upsert(batch, { onConflict: "id" });

    if (error) {
      console.error("❌ Upload error:", error);
      throw error;
    }
    uploaded += batch.length;
    console.log(`📤 Uploaded ${uploaded}/${facilities.length}`);
  }

  // التحقق من البيانات
  const { count } = await sb
    .from("shelter_facilities")
    .select("*", { count: "exact", head: true });

  console.log(`📊 Database now has: ${count} facilities`);
  console.log("🎉 Done seeding!");
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
