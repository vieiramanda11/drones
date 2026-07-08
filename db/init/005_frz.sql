-- FRZs adicionais (base ampliada da ICA 100-40). No MVP são polígonos
-- representativos; o importador (POST /api/frz/import) aceita GeoJSON real do DECEA.
-- Aeródromo de Viracopos (SBKP) ao sul do site — é de onde vem o tráfego ADS-B real.

INSERT INTO frz_zones (nome, categoria, geom) VALUES
  ('FRZ Aeródromo Viracopos (SBKP)', 'aerodromo',
   ST_GeogFromText('POLYGON((-47.169 -22.972, -47.099 -22.972, -47.099 -23.042, -47.169 -23.042, -47.169 -22.972))')),
  ('FRZ Subestação Elétrica Paulínia (exemplo)', 'infra_critica',
   ST_GeogFromText('POLYGON((-47.115 -22.705, -47.100 -22.705, -47.100 -22.718, -47.115 -22.718, -47.115 -22.705))'))
ON CONFLICT DO NOTHING;
