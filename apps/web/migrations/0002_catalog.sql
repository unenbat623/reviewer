-- The starting catalog: categories, items, one community per category and the first battles.
-- It holds no users, reviews or votes, so every rating on the site comes from a real account.
-- Pictures are hosted by Wikipedia. Film posters and covers there are used under "fair use".

INSERT INTO categories (id, slug, name, icon) VALUES
  (1, 'movies', 'Movies', '🎬'),
  (2, 'tv-shows', 'TV Shows', '📺'),
  (3, 'anime', 'Anime', '🌸'),
  (4, 'books', 'Books', '📚'),
  (5, 'games', 'Games', '🎮'),
  (6, 'restaurants', 'Restaurants', '🍜'),
  (7, 'cafes', 'Cafes', '☕'),
  (8, 'travel', 'Places', '🗺️'),
  (9, 'products', 'Products', '📱'),
  (10, 'music', 'Music', '🎵');

INSERT INTO items (id, category_id, slug, name, search, attributes, city, country_code, lat, lng, image_url, created_at) VALUES
  ('02447209-f222-50ad-8820-6f6fad3a4f04', 1, 'interstellar', 'Interstellar', 'interstellar', '{"year": 2014, "director": "Christopher Nolan"}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/b/bc/Interstellar_film_poster.jpg', '2026-08-07T00:00:00.000Z'),
  ('cf1f7c5d-809f-56e4-9732-38b0a841a5af', 1, 'parasite', 'Parasite', 'parasite', '{"year": 2019, "director": "Bong Joon-ho"}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/5/53/Parasite_%282019_film%29.png', '2026-08-07T00:00:00.000Z'),
  ('d443e849-b504-5944-ae2d-71a3453210ac', 1, 'spirited-away', 'Spirited Away', 'spirited away', '{"year": 2001, "director": "Hayao Miyazaki"}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/d/db/Spirited_Away_Japanese_poster.png', '2026-08-07T00:00:00.000Z'),
  ('7417f84c-af52-55bb-a67c-882a3b92dd8b', 3, 'attack-on-titan', 'Attack on Titan', 'attack on titan', '{"episodes": 87, "studio": "MAPPA / WIT"}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/d/d6/Shingeki_no_Kyojin_manga_volume_1.jpg', '2026-08-07T00:00:00.000Z'),
  ('00b257bf-0ac5-55c6-9c1a-2af68c720779', 3, 'frieren-beyond-journey-s-end', 'Frieren: Beyond Journey''s End', 'frieren: beyond journey''s end', '{"episodes": 28, "studio": "Madhouse"}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/6/60/Frieren_Beyond_Journey%27s_End.jpg', '2026-08-07T00:00:00.000Z'),
  ('4bcce9a3-7168-5c98-bcca-c8e6b9856ab4', 3, 'fullmetal-alchemist-brotherhood', 'Fullmetal Alchemist: Brotherhood', 'fullmetal alchemist: brotherhood', '{"episodes": 64, "studio": "Bones"}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/9/9d/Fullmetal123.jpg', '2026-08-07T00:00:00.000Z'),
  ('867e97cb-1fa4-59e3-8dae-35767240f07c', 4, 'atomic-habits', 'Atomic Habits', 'atomic habits', '{"author": "James Clear", "year": 2018}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/2/28/Atomic_Habits_book_cover.jpg', '2026-08-07T00:00:00.000Z'),
  ('44cb109d-593b-58f7-8061-fa011b9384fb', 4, 'dune', 'Dune', 'dune', '{"author": "Frank Herbert", "year": 1965}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/commons/b/be/Dune_by_Frank_Herbert_first_edition_cover.jpg', '2026-08-07T00:00:00.000Z'),
  ('8312bb9a-07b5-5352-8073-b8f38d42332c', 5, 'elden-ring', 'Elden Ring', 'elden ring', '{"platform": "PC/PS5/Xbox", "year": 2022}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/b/b9/Elden_Ring_Box_art.jpg', '2026-08-07T00:00:00.000Z'),
  ('3f310762-2b38-5726-9205-16067762f5f8', 5, 'the-legend-of-zelda-tears-of-the-kingdom', 'The Legend of Zelda: Tears of the Kingdom', 'the legend of zelda: tears of the kingdom', '{"platform": "Switch", "year": 2023}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/f/fb/The_Legend_of_Zelda_Tears_of_the_Kingdom_cover.jpg', '2026-08-07T00:00:00.000Z'),
  ('55c58958-e174-52af-8dde-22bfc7b541c2', 6, 'modern-nomads', 'Modern Nomads', 'modern nomads', '{"cuisine": "Mongolian"}', 'Ulaanbaatar', 'MN', 47.9203, 106.9257, 'https://upload.wikimedia.org/wikipedia/commons/3/3d/Dishes_of_Mongolian_cuisine.jpg', '2026-08-07T00:00:00.000Z'),
  ('81198e81-6aa2-5777-b61e-b70db8ff3a92', 6, 'ichiran-ramen-shibuya', 'Ichiran Ramen Shibuya', 'ichiran ramen shibuya', '{"cuisine": "Ramen"}', 'Tokyo', 'JP', 35.6613, 139.7007, 'https://upload.wikimedia.org/wikipedia/en/3/3a/Ichiran_logo.png', '2026-08-07T00:00:00.000Z'),
  ('86b96436-ce7a-57f8-a541-476bed68b2ad', 7, 'tom-n-toms-central-tower', 'Tom N Toms Central Tower', 'tom n toms central tower', '{"wifi": true}', 'Ulaanbaatar', 'MN', 47.9187, 106.92, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/8/84/HSY-_Koreatown%2C_Toms_and_Toms_Cafe.jpg/960px-HSY-_Koreatown%2C_Toms_and_Toms_Cafe.jpg', '2026-08-07T00:00:00.000Z'),
  ('0da2d8dd-f9a7-5ed4-b33c-77e6f9777983', 8, 'kharkhorin-erdene-zuu', 'Kharkhorin & Erdene Zuu', 'kharkhorin & erdene zuu', '{"type": "Historic site"}', 'Kharkhorin', 'MN', 47.2011, 102.8456, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/4/4c/%C5%9Awi%C4%85tynia_Zachodnia_w_klasztorze_Erdene_Dzuu_01.jpg/960px-%C5%9Awi%C4%85tynia_Zachodnia_w_klasztorze_Erdene_Dzuu_01.jpg', '2026-08-07T00:00:00.000Z'),
  ('a6f21850-baf3-5910-b3c0-9048176232fc', 8, 'fushimi-inari-shrine', 'Fushimi Inari Shrine', 'fushimi inari shrine', '{"type": "Shrine"}', 'Kyoto', 'JP', 34.9671, 135.7727, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Torii_path_with_lantern_at_Fushimi_Inari_Taisha_Shrine%2C_Kyoto%2C_Japan.jpg/960px-Torii_path_with_lantern_at_Fushimi_Inari_Taisha_Shrine%2C_Kyoto%2C_Japan.jpg', '2026-08-07T00:00:00.000Z'),
  ('006f451a-8519-5106-a548-e89e30b0d20c', 9, 'iphone-17-pro', 'iPhone 17 Pro', 'iphone 17 pro', '{"brand": "Apple", "year": 2025}', NULL, NULL, NULL, NULL, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/f/f5/IPhone_17_Pro_Vector.svg/960px-IPhone_17_Pro_Vector.svg.png', '2026-08-07T00:00:00.000Z'),
  ('b733128f-9a81-56ed-9908-acd20547d692', 10, 'random-access-memories', 'Random Access Memories', 'random access memories', '{"artist": "Daft Punk", "year": 2013}', NULL, NULL, NULL, NULL, 'https://upload.wikimedia.org/wikipedia/en/2/26/Daft_Punk_-_Random_Access_Memories.png', '2026-08-07T00:00:00.000Z');

INSERT INTO communities (id, category_id, slug, name, description, created_at) VALUES
  ('2f5c6395-c34d-5b92-9754-44485171294d', 1, 'movies', 'Movies Community', 'Hot takes, rewatches and hidden gems.', '2026-08-07T00:00:00.000Z'),
  ('ebd45ef1-089d-5035-9001-6a71381381ef', 2, 'tv-shows', 'TV Shows Community', 'Everything about tv shows.', '2026-08-07T00:00:00.000Z'),
  ('e3850822-3d5c-5277-82c7-f8290f80a6d3', 3, 'anime', 'Anime Community', 'Seasonal talk, manga spoilers tagged.', '2026-08-07T00:00:00.000Z'),
  ('a9c9f424-cb87-5ca0-bd67-0a018492f46d', 4, 'books', 'Books Community', 'What you''re reading and what it did to you.', '2026-08-07T00:00:00.000Z'),
  ('a9c66961-c230-518b-81b4-9ccdb22f6e76', 5, 'games', 'Games Community', 'Backlogs, builds and boss fights.', '2026-08-07T00:00:00.000Z'),
  ('26483f47-1e0f-5a83-b058-805337a60336', 6, 'restaurants', 'Restaurants Community', 'Where to actually eat.', '2026-08-07T00:00:00.000Z'),
  ('09db778c-dd55-51f1-856f-774f47fdb330', 7, 'cafes', 'Cafes Community', 'Everything about cafes.', '2026-08-07T00:00:00.000Z'),
  ('10e2cd93-504b-5521-b669-e9a7168f750e', 8, 'travel', 'Places Community', 'Routes, tips and places worth the trip.', '2026-08-07T00:00:00.000Z'),
  ('974aa23f-2847-5b48-bd0e-6735993895f5', 9, 'products', 'Products Community', 'Everything about products.', '2026-08-07T00:00:00.000Z'),
  ('44d61bc3-ab71-5a2b-b811-9d80244a44ee', 10, 'music', 'Music Community', 'Everything about music.', '2026-08-07T00:00:00.000Z');

INSERT INTO battles (id, item_a_id, item_b_id, created_at) VALUES
  ('46d30d09-c4ab-55b5-ae0b-ae1be47939a7', '02447209-f222-50ad-8820-6f6fad3a4f04', 'cf1f7c5d-809f-56e4-9732-38b0a841a5af', '2026-08-07T00:00:00.000Z'),
  ('a0b4e087-e604-506b-9412-247f34629bc0', '7417f84c-af52-55bb-a67c-882a3b92dd8b', '00b257bf-0ac5-55c6-9c1a-2af68c720779', '2026-08-07T00:00:00.000Z'),
  ('d081a797-eb31-562c-acbe-01f13d7bc15e', '8312bb9a-07b5-5352-8073-b8f38d42332c', '3f310762-2b38-5726-9205-16067762f5f8', '2026-08-07T00:00:00.000Z'),
  ('8470eb2c-3b24-5b97-bde0-ff92185d0c79', '81198e81-6aa2-5777-b61e-b70db8ff3a92', '55c58958-e174-52af-8dde-22bfc7b541c2', '2026-08-07T00:00:00.000Z');
