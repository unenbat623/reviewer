-- SAMPLE DATA, NOT REAL PEOPLE OR REVIEWS. Optional, for trying the app on your own computer:
--   npm run db:sample:local          adds it
--   npm run db:sample:remove:local   takes it away again
-- The accounts have no password, so nobody can sign in to them. Do not load this on a public site.

INSERT INTO users (id, username, email, display_name, bio, trust_score, xp, created_at) VALUES
  ('df25dd06-2dce-58db-9713-954b9c4b8a12', 'sample_demo', 'demo@sample.invalid', 'Demo User (sample)', 'Sample account. Reviewing everything I experience.', 72.0, 75, '2026-08-07T00:00:00.000Z'),
  ('f751ad6e-f431-5da8-a545-4fdf9b81c353', 'sample_bilguun', 'bilguun@sample.invalid', 'Bilguun (sample)', 'Sample account. Film & anime enjoyer', 61.0, 75, '2026-08-07T00:00:00.000Z'),
  ('73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', 'sample_saraa', 'saraa@sample.invalid', 'Saraa (sample)', 'Sample account. Travel + food. UB based.', 68.0, 100, '2026-08-07T00:00:00.000Z');

INSERT INTO follows (follower_id, followee_id, created_at) VALUES
  ('df25dd06-2dce-58db-9713-954b9c4b8a12', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('df25dd06-2dce-58db-9713-954b9c4b8a12', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('f751ad6e-f431-5da8-a545-4fdf9b81c353', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z');

INSERT INTO reviews (id, user_id, item_id, rating, title, body, search, pros, cons, tags, experienced_on, mood, would_recommend, created_at) VALUES
  ('ff0ff87e-cbc8-5e0e-ab1d-8a2b3ab9c4e6', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '02447209-f222-50ad-8820-6f6fad3a4f04', 5, 'A decade later, still unmatched', 'The docking scene alone is worth the ticket. Hans Zimmer''s organ still gives me chills.', 'a decade later, still unmatched the docking scene alone is worth the ticket. hans zimmer''s organ still gives me chills.', '["Visuals", "Score", "Emotional core"]', '["Third act exposition"]', '["sample"]', '2025-11-02', 'awe', 1, '2026-08-07T00:00:00.000Z'),
  ('3291d0b5-7998-5c7e-baa0-dbb475026dfc', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '00b257bf-0ac5-55c6-9c1a-2af68c720779', 5, 'Quiet, patient, perfect', 'A fantasy about grief and time that trusts its audience. Best anime of the decade so far.', 'quiet, patient, perfect a fantasy about grief and time that trusts its audience. best anime of the decade so far.', '["Pacing", "Atmosphere"]', '[]', '["sample"]', '2026-01-15', 'cozy', 1, '2026-08-07T00:01:00.000Z'),
  ('26030a64-2d03-57fc-bcd1-7c37bf4a35aa', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '55c58958-e174-52af-8dde-22bfc7b541c2', 4, 'Best khorkhog in the city', 'Great for taking foreign guests — the khorkhog and buuz are consistently good.', 'best khorkhog in the city great for taking foreign guests — the khorkhog and buuz are consistently good.', '["Authentic menu", "Service"]', '["Gets loud on weekends"]', '["sample"]', '2026-06-20', 'happy', 1, '2026-08-07T00:02:00.000Z'),
  ('0d9dbaa4-e229-52f6-91c5-abe8d1548ec4', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '02447209-f222-50ad-8820-6f6fad3a4f04', 5, 'Cinema at its peak', 'Nolan''s best. No notes.', 'cinema at its peak nolan''s best. no notes.', '["Everything"]', '[]', '["sample"]', '2024-08-10', 'awe', 1, '2026-08-07T00:03:00.000Z'),
  ('3db1a918-c914-5080-8b5f-c7e67e484c37', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '7417f84c-af52-55bb-a67c-882a3b92dd8b', 4, 'Messy ending, incredible ride', 'Seasons 1-3 are flawless television. The finale divides people for a reason.', 'messy ending, incredible ride seasons 1-3 are flawless television. the finale divides people for a reason.', '["Worldbuilding", "Music"]', '["Rushed final arc"]', '["sample"]', '2024-12-01', 'intense', 1, '2026-08-07T00:04:00.000Z'),
  ('2031840b-bc7f-5acf-be08-53ef65b884f3', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '8312bb9a-07b5-5352-8073-b8f38d42332c', 5, 'GOTY forever', '150 hours in and still finding secrets. FromSoftware''s open world formula just works.', 'goty forever 150 hours in and still finding secrets. fromsoftware''s open world formula just works.', '["Exploration", "Boss design"]', '["Performance on launch"]', '["sample"]', '2025-03-05', 'hyped', 1, '2026-08-07T00:05:00.000Z'),
  ('5b2eb184-8d03-5fbd-9ae2-a1bd4da6a9b3', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '81198e81-6aa2-5777-b61e-b70db8ff3a92', 5, 'Worth the queue', 'Solo booth ramen at 1am after Shibuya crossing — a core memory. Order extra chashu.', 'worth the queue solo booth ramen at 1am after shibuya crossing — a core memory. order extra chashu.', '["Broth", "Experience"]', '["30 min queue"]', '["sample"]', '2025-10-12', 'happy', 1, '2026-08-07T00:06:00.000Z'),
  ('813d57f4-a717-5e22-b471-920f51e7600e', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', 'a6f21850-baf3-5910-b3c0-9048176232fc', 5, 'Go at sunrise', 'We started at 6am and had the top gates to ourselves. By 9am it''s a crowd river.', 'go at sunrise we started at 6am and had the top gates to ourselves. by 9am it''s a crowd river.', '["Free", "Unforgettable views"]', '["Crowds after 9am"]', '["sample"]', '2025-10-14', 'awe', 1, '2026-08-07T00:07:00.000Z'),
  ('a951d27d-cfa2-5398-810f-af766e2f3565', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '86b96436-ce7a-57f8-a541-476bed68b2ad', 3, 'Fine for meetings', 'Reliable wifi and seating, coffee is average. It''s a workspace, not a café experience.', 'fine for meetings reliable wifi and seating, coffee is average. it''s a workspace, not a café experience.', '["Location", "Wifi"]', '["Coffee quality", "Price"]', '["sample"]', '2026-07-01', 'neutral', 0, '2026-08-07T00:08:00.000Z'),
  ('a1885cd5-e6fa-58c5-80b2-5c8cd14a83e5', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '0da2d8dd-f9a7-5ed4-b33c-77e6f9777983', 5, 'Every Mongolian should go once', 'The drive is long but standing inside Erdene Zuu at sunset is worth every kilometer.', 'every mongolian should go once the drive is long but standing inside erdene zuu at sunset is worth every kilometer.', '["History", "Scenery"]', '["Road quality"]', '["sample"]', '2025-07-18', 'proud', 1, '2026-08-07T00:09:00.000Z');

INSERT INTO community_members (community_id, user_id, joined_at) VALUES
  ('2f5c6395-c34d-5b92-9754-44485171294d', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('2f5c6395-c34d-5b92-9754-44485171294d', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('2f5c6395-c34d-5b92-9754-44485171294d', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('ebd45ef1-089d-5035-9001-6a71381381ef', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('ebd45ef1-089d-5035-9001-6a71381381ef', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('ebd45ef1-089d-5035-9001-6a71381381ef', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('e3850822-3d5c-5277-82c7-f8290f80a6d3', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('e3850822-3d5c-5277-82c7-f8290f80a6d3', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('e3850822-3d5c-5277-82c7-f8290f80a6d3', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('a9c9f424-cb87-5ca0-bd67-0a018492f46d', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('a9c9f424-cb87-5ca0-bd67-0a018492f46d', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('a9c9f424-cb87-5ca0-bd67-0a018492f46d', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('a9c66961-c230-518b-81b4-9ccdb22f6e76', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('a9c66961-c230-518b-81b4-9ccdb22f6e76', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('a9c66961-c230-518b-81b4-9ccdb22f6e76', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('26483f47-1e0f-5a83-b058-805337a60336', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('26483f47-1e0f-5a83-b058-805337a60336', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('26483f47-1e0f-5a83-b058-805337a60336', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('09db778c-dd55-51f1-856f-774f47fdb330', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('09db778c-dd55-51f1-856f-774f47fdb330', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('09db778c-dd55-51f1-856f-774f47fdb330', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('10e2cd93-504b-5521-b669-e9a7168f750e', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('10e2cd93-504b-5521-b669-e9a7168f750e', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('10e2cd93-504b-5521-b669-e9a7168f750e', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('974aa23f-2847-5b48-bd0e-6735993895f5', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('974aa23f-2847-5b48-bd0e-6735993895f5', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('974aa23f-2847-5b48-bd0e-6735993895f5', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z'),
  ('44d61bc3-ab71-5a2b-b811-9d80244a44ee', 'df25dd06-2dce-58db-9713-954b9c4b8a12', '2026-08-07T00:00:00.000Z'),
  ('44d61bc3-ab71-5a2b-b811-9d80244a44ee', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', '2026-08-07T00:00:00.000Z'),
  ('44d61bc3-ab71-5a2b-b811-9d80244a44ee', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', '2026-08-07T00:00:00.000Z');

INSERT INTO battle_votes (battle_id, user_id, choice, created_at) VALUES
  ('46d30d09-c4ab-55b5-ae0b-ae1be47939a7', 'df25dd06-2dce-58db-9713-954b9c4b8a12', 'a', '2026-08-07T00:00:00.000Z'),
  ('46d30d09-c4ab-55b5-ae0b-ae1be47939a7', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', 'a', '2026-08-07T00:00:00.000Z'),
  ('46d30d09-c4ab-55b5-ae0b-ae1be47939a7', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', 'b', '2026-08-07T00:00:00.000Z'),
  ('a0b4e087-e604-506b-9412-247f34629bc0', 'df25dd06-2dce-58db-9713-954b9c4b8a12', 'a', '2026-08-07T00:00:00.000Z'),
  ('a0b4e087-e604-506b-9412-247f34629bc0', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', 'a', '2026-08-07T00:00:00.000Z'),
  ('a0b4e087-e604-506b-9412-247f34629bc0', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', 'b', '2026-08-07T00:00:00.000Z'),
  ('d081a797-eb31-562c-acbe-01f13d7bc15e', 'df25dd06-2dce-58db-9713-954b9c4b8a12', 'a', '2026-08-07T00:00:00.000Z'),
  ('d081a797-eb31-562c-acbe-01f13d7bc15e', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', 'a', '2026-08-07T00:00:00.000Z'),
  ('d081a797-eb31-562c-acbe-01f13d7bc15e', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', 'b', '2026-08-07T00:00:00.000Z'),
  ('8470eb2c-3b24-5b97-bde0-ff92185d0c79', 'df25dd06-2dce-58db-9713-954b9c4b8a12', 'a', '2026-08-07T00:00:00.000Z'),
  ('8470eb2c-3b24-5b97-bde0-ff92185d0c79', 'f751ad6e-f431-5da8-a545-4fdf9b81c353', 'a', '2026-08-07T00:00:00.000Z'),
  ('8470eb2c-3b24-5b97-bde0-ff92185d0c79', '73edfe4b-81b5-5a4a-bf45-49f5e02b9f6a', 'b', '2026-08-07T00:00:00.000Z');

UPDATE items SET (review_count, avg_rating, weighted_rating, rating_histogram) = (
  SELECT COUNT(*), ROUND(AVG(r.rating), 2),
    iif(COUNT(*) = 0, NULL, ROUND((SUM(r.rating * MAX(u.trust_score, 1) / 100.0) + 36.0) / (SUM(MAX(u.trust_score, 1) / 100.0) + 10), 3)),
    json_array(COUNT(*) FILTER (WHERE r.rating = 1), COUNT(*) FILTER (WHERE r.rating = 2), COUNT(*) FILTER (WHERE r.rating = 3),
      COUNT(*) FILTER (WHERE r.rating = 4), COUNT(*) FILTER (WHERE r.rating = 5))
  FROM reviews r JOIN users u ON u.id = r.user_id
  WHERE r.item_id = items.id AND r.status = 'published' AND r.visibility = 'public');
