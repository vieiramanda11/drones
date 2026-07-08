-- Seed de demonstração: 1 tenant, 1 site (refinaria fictícia em Paulínia/SP),
-- perímetro de alerta, FRZ de presídio próxima, watchlist e usuários.
-- Login: admin@demo.com / demo1234

INSERT INTO tenants (id, nome, plano) VALUES
  ('11111111-1111-1111-1111-111111111111', 'Demo Segurança Patrimonial', 'tier1');

INSERT INTO users (id, tenant_id, nome, email, senha_hash, papel) VALUES
  ('22222222-2222-2222-2222-222222222222', '11111111-1111-1111-1111-111111111111',
   'Admin Demo', 'admin@demo.com', crypt('demo1234', gen_salt('bf', 10)), 'admin'),
  ('22222222-2222-2222-2222-222222222223', '11111111-1111-1111-1111-111111111111',
   'Operador Demo', 'operador@demo.com', crypt('demo1234', gen_salt('bf', 10)), 'operador');

INSERT INTO sites (id, tenant_id, nome, lat, lon) VALUES
  ('33333333-3333-3333-3333-333333333333', '11111111-1111-1111-1111-111111111111',
   'Refinaria Demo — Paulínia/SP', -22.7230, -47.1350);

INSERT INTO sensors (id, site_id, nome, tipo, modelo, source, lat, lon) VALUES
  ('44444444-4444-4444-4444-444444444441', '33333333-3333-3333-3333-333333333333',
   'RF-Norte', 'rf_passivo', 'Kit v0 (RTL-SDR)', 'dji_droneid', -22.7180, -47.1350),
  ('44444444-4444-4444-4444-444444444442', '33333333-3333-3333-3333-333333333333',
   'RF-Sul', 'rf_passivo', 'Kit v0 (RTL-SDR)', 'dji_droneid', -22.7280, -47.1350);

-- Perímetro da planta (~1,6 km x 1,6 km) — severidade alta
INSERT INTO geofences (id, site_id, nome, geom, severidade, regras) VALUES
  ('55555555-5555-5555-5555-555555555551', '33333333-3333-3333-3333-333333333333',
   'Perímetro da planta',
   ST_GeogFromText('POLYGON((-47.1425 -22.7155, -47.1275 -22.7155, -47.1275 -22.7305, -47.1425 -22.7305, -47.1425 -22.7155))'),
   'alta',
   '{"canais": ["whatsapp", "email", "link_publico"], "cooldown_s": 120, "whitelist_passa": true}'),
  ('55555555-5555-5555-5555-555555555552', '33333333-3333-3333-3333-333333333333',
   'Zona crítica — tancagem',
   ST_GeogFromText('POLYGON((-47.1380 -22.7200, -47.1320 -22.7200, -47.1320 -22.7260, -47.1380 -22.7260, -47.1380 -22.7200))'),
   'critica',
   '{"canais": ["whatsapp", "email", "link_publico"], "cooldown_s": 60, "whitelist_passa": false}');

-- FRZs embutidas (base v0 da ICA 100-40): a própria planta é infra crítica; presídio fictício ao norte.
INSERT INTO frz_zones (nome, categoria, geom) VALUES
  ('FRZ Infraestrutura Crítica — Refinaria Paulínia', 'infra_critica',
   ST_GeogFromText('POLYGON((-47.1450 -22.7130, -47.1250 -22.7130, -47.1250 -22.7330, -47.1450 -22.7330, -47.1450 -22.7130))')),
  ('FRZ Unidade Prisional — Paulínia (fictícia)', 'presidio',
   ST_GeogFromText('POLYGON((-47.1230 -22.7020, -47.1130 -22.7020, -47.1130 -22.7120, -47.1230 -22.7120, -47.1230 -22.7020))'));

-- Drone da equipe de inspeção (whitelist) e reincidente conhecido (blacklist)
INSERT INTO watchlist (tenant_id, tipo, drone_serial, nota, autor_id) VALUES
  ('11111111-1111-1111-1111-111111111111', 'white', 'DJI-INSPECAO-001',
   'Mavic 3E da equipe de inspeção de dutos — voos autorizados via SARPAS',
   '22222222-2222-2222-2222-222222222222'),
  ('11111111-1111-1111-1111-111111111111', 'black', 'DJI-1581F5FKB233900A',
   'Reincidente: 3 sobrevoos noturnos em maio/2026', '22222222-2222-2222-2222-222222222222');
