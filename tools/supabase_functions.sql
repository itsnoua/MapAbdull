-- =====================================================
-- SQL Functions for Compliance Monitoring System
-- Run in Supabase SQL Editor
-- =====================================================

-- =====================================================
-- 1) get_points_by_pin
-- Returns all points for the inspector's zone
-- with zone_name, inspector_name, and last visit status
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_points_by_pin(p_pin text)
RETURNS TABLE (
  point_id text,
  lat double precision,
  lng double precision,
  zone_id text,
  zone_name text,
  inspector_name text,
  visit_status text
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inspector_id bigint;
  v_zone_id text;
  v_inspector_name text;
BEGIN
  -- Get inspector by PIN
  SELECT i.inspector_id, i.zone_id, i.full_name
  INTO v_inspector_id, v_zone_id, v_inspector_name
  FROM inspectors i
  WHERE i.pin = p_pin
  LIMIT 1;

  -- If no inspector found, raise error
  IF v_inspector_id IS NULL THEN
    RAISE EXCEPTION 'PIN غير صحيح';
  END IF;

  -- Return points for this inspector's zone with visit status
  RETURN QUERY
  SELECT
    p.point_id,
    p.lat,
    p.lng,
    p.zone_id,
    COALESCE(z.zone_name, p.zone_id) AS zone_name,
    v_inspector_name AS inspector_name,
    COALESCE(
      (
        SELECT pv.status
        FROM point_visits pv
        WHERE pv.point_id = p.point_id
          AND pv.inspector_id = v_inspector_id
        ORDER BY pv.visited_at DESC
        LIMIT 1
      ),
      'UNVISITED'
    ) AS visit_status
  FROM points p
  LEFT JOIN zones z ON z.zone_id = p.zone_id
  WHERE p.zone_id = v_zone_id;
END;
$$;

-- =====================================================
-- 2) create_visit_by_pin
-- Registers a visit for a point
-- Prevents duplicate visits for same point by same inspector
-- =====================================================

CREATE OR REPLACE FUNCTION public.create_visit_by_pin(
  p_pin text,
  p_point_id text,
  p_has_compliance boolean,
  p_compliance_no text DEFAULT NULL,
  p_other_no text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inspector_id bigint;
  v_zone_id text;
  v_point_zone_id text;
  v_status text;
  v_existing_visit_id bigint;
BEGIN
  -- Get inspector by PIN
  SELECT i.inspector_id, i.zone_id
  INTO v_inspector_id, v_zone_id
  FROM inspectors i
  WHERE i.pin = p_pin
  LIMIT 1;

  -- If no inspector found
  IF v_inspector_id IS NULL THEN
    RAISE EXCEPTION 'PIN غير صحيح';
  END IF;

  -- Get point's zone
  SELECT zone_id INTO v_point_zone_id
  FROM points
  WHERE point_id = p_point_id;

  -- Point must exist
  IF v_point_zone_id IS NULL THEN
    RAISE EXCEPTION 'النقطة غير موجودة';
  END IF;

  -- Point must be in inspector's zone
  IF v_point_zone_id <> v_zone_id THEN
    RAISE EXCEPTION 'النقطة ليست في نطاقك';
  END IF;

  -- Determine status
  v_status := CASE WHEN p_has_compliance THEN 'COMPLIANT' ELSE 'NON_COMPLIANT' END;

  -- Check if visit already exists (update instead of insert)
  SELECT id INTO v_existing_visit_id
  FROM point_visits
  WHERE point_id = p_point_id
    AND inspector_id = v_inspector_id
  LIMIT 1;

  IF v_existing_visit_id IS NOT NULL THEN
    -- Update existing visit
    UPDATE point_visits
    SET
      status = v_status,
      compliance_no = p_compliance_no,
      other_no = p_other_no,
      visited_at = NOW()
    WHERE id = v_existing_visit_id;
  ELSE
    -- Insert new visit
    INSERT INTO point_visits (point_id, inspector_id, status, compliance_no, other_no, visited_at)
    VALUES (p_point_id, v_inspector_id, v_status, p_compliance_no, p_other_no, NOW());
  END IF;
END;
$$;

-- =====================================================
-- 3) get_inspector_summary_by_pin
-- Returns summary statistics for an inspector's zone
-- including total points and visit counts from database
-- =====================================================

CREATE OR REPLACE FUNCTION public.get_inspector_summary_by_pin(p_pin text)
RETURNS TABLE (
  zone_id text,
  zone_name text,
  inspector_name text,
  total_points bigint,
  visited_points bigint,
  compliant_points bigint,
  non_compliant_points bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_inspector_id bigint;
  v_zone_id text;
  v_inspector_name text;
BEGIN
  -- Get inspector by PIN
  SELECT i.inspector_id, i.zone_id, i.full_name
  INTO v_inspector_id, v_zone_id, v_inspector_name
  FROM inspectors i
  WHERE i.pin = p_pin
  LIMIT 1;

  IF v_inspector_id IS NULL THEN
    RAISE EXCEPTION 'PIN غير صحيح';
  END IF;

  RETURN QUERY
  SELECT
    v_zone_id AS zone_id,
    COALESCE(z.zone_name, v_zone_id) AS zone_name,
    v_inspector_name AS inspector_name,
    (SELECT COUNT(*) FROM points p WHERE p.zone_id = v_zone_id)::bigint AS total_points,
    (SELECT COUNT(DISTINCT pv.point_id) 
     FROM point_visits pv
     JOIN points p ON p.point_id = pv.point_id
     WHERE p.zone_id = v_zone_id)::bigint AS visited_points,
    (SELECT COUNT(DISTINCT pv.point_id) 
     FROM point_visits pv
     JOIN points p ON p.point_id = pv.point_id
     WHERE p.zone_id = v_zone_id AND pv.status = 'COMPLIANT')::bigint AS compliant_points,
    (SELECT COUNT(DISTINCT pv.point_id) 
     FROM point_visits pv
     JOIN points p ON p.point_id = pv.point_id
     WHERE p.zone_id = v_zone_id AND pv.status = 'NON_COMPLIANT')::bigint AS non_compliant_points
  FROM zones z
  WHERE z.zone_id = v_zone_id;
END;
$$;

-- =====================================================
-- Grant permissions (for authenticated/anon users)
-- =====================================================
GRANT EXECUTE ON FUNCTION public.get_points_by_pin(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_visit_by_pin(text, text, boolean, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_inspector_summary_by_pin(text) TO anon, authenticated;
