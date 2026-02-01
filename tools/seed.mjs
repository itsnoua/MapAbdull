// tools/seed.mjs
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

function readJson(relPath) {
  const p = path.resolve(process.cwd(), relPath);
  return JSON.parse(fs.readFileSync(p, "utf-8"));
}

function chunk(arr, size) {
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}

function toNumber(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

async function main() {
  // نفس مسارك الحالي
  const zonesGJ = readJson("public/data/zones.geojson");
  const pointsGJ = readJson("public/data/points.geojson");

  const zones = zonesGJ.features.map((f) => {
    const props = f.properties || {};
    const zone_id = String(props.ZoneID ?? "").trim();
    const zone_name = String(props.ZoneName ?? props.Name ?? "").trim();

    if (!zone_id) throw new Error("Zone without ZoneID found");

    return {
      zone_id,
      zone_name: zone_name || null,
      props,
      geojson: f.geometry, // نخزن geometry فقط
    };
  });

  // في ملف points عندك key اسمه "lng\n" !!!
  const points = pointsGJ.features.map((f) => {
    const props = f.properties || {};
    const point_id = String(props.PointID ?? "").trim();
    const zone_id = String(props.ZoneID ?? "").trim();

    const lat = toNumber(props.lat);
    const lng = toNumber(props["lng\n"]); // انتبهي هنا

    if (!point_id) throw new Error("Point without PointID found");
    if (!zone_id) throw new Error(`Point ${point_id} missing ZoneID`);
    if (lat === null || lng === null)
      throw new Error(`Point ${point_id} has invalid lat/lng`);

    return { point_id, zone_id, lat, lng, props };
  });

  console.log(`Zones: ${zones.length} Points: ${points.length}`);

  // 1) Upsert zones
  for (const c of chunk(zones, 200)) {
    const { error } = await sb.from("zones").upsert(c, { onConflict: "zone_id" });
    if (error) throw error;
  }
  console.log("✅ Zones upserted:", zones.length);

  // 2) Insert points (onConflict update)
  for (const c of chunk(points, 500)) {
    const { error } = await sb.from("points").upsert(c, { onConflict: "point_id" });
    if (error) throw error;
  }
  console.log("✅ Points upserted:", points.length);

  // Verify data persisted
  const { count: zoneCount } = await sb.from("zones").select("*", { count: "exact", head: true });
  const { count: pointCount } = await sb.from("points").select("*", { count: "exact", head: true });
  console.log(`📊 Database now has: ${zoneCount} zones, ${pointCount} points`);

  console.log("🎉 Done seeding");
}

main().catch((e) => {
  console.error("Seed failed:", e);
  process.exit(1);
});
