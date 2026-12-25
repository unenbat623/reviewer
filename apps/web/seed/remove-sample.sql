-- Removes everything seed/sample.sql added, and what those accounts own.
DELETE FROM users WHERE email LIKE '%@sample.invalid';

UPDATE items SET (review_count, avg_rating, weighted_rating, rating_histogram) = (
  SELECT COUNT(*), ROUND(AVG(r.rating), 2),
    iif(COUNT(*) = 0, NULL, ROUND((SUM(r.rating * MAX(u.trust_score, 1) / 100.0) + 36.0) / (SUM(MAX(u.trust_score, 1) / 100.0) + 10), 3)),
    json_array(COUNT(*) FILTER (WHERE r.rating = 1), COUNT(*) FILTER (WHERE r.rating = 2), COUNT(*) FILTER (WHERE r.rating = 3),
      COUNT(*) FILTER (WHERE r.rating = 4), COUNT(*) FILTER (WHERE r.rating = 5))
  FROM reviews r JOIN users u ON u.id = r.user_id
  WHERE r.item_id = items.id AND r.status = 'published' AND r.visibility = 'public');
