-- O schema de produção da aplicação está em Back_end/database/schema.sql.
-- Ele cria as tabelas, chaves, índices espaciais e a extensão pgvector.

-- Ver geometrias da rede como GeoJSON:
SELECT city_code, name, kind, ST_AsGeoJSON(geom)::jsonb AS geometry
FROM network_assets
WHERE city_code = 'FSA'
ORDER BY kind, asset_key
LIMIT 100;

-- Procurar CTOs próximas de uma coordenada (lon/lat em WGS84):
SELECT a.name,
       ST_Distance(a.geom::geography, ST_SetSRID(ST_MakePoint(-38.966, -12.246), 4326)::geography) AS distancia_m
FROM network_assets AS a
WHERE a.kind = 'cto'
  AND ST_DWithin(a.geom::geography,
                 ST_SetSRID(ST_MakePoint(-38.966, -12.246), 4326)::geography,
                 500)
ORDER BY distancia_m;
