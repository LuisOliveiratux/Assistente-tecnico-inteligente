-- Função	Finalidade
-- ST_MakePoint	Criar ponto
-- ST_SetSRID	Definir sistema de referência
-- ST_Transform	Converter sistema de referência
-- ST_Distance	Calcular distância
-- ST_DWithin	Buscar por proximidade
-- ST_Length	Calcular comprimento
-- ST_Area	Calcular área
-- ST_Intersects	Verificar interseção
-- ST_Contains	Verificar contenção
-- ST_Buffer	Criar região de influência
-- ST_ClosestPoint	Encontrar ponto mais próximo
-- ST_AsGeoJSON	Exportar para mapas web
-- ST_AsText	Representar geometria como texto
-- ST_IsValid	Validar geometria

CREATE TABLE ctos (
    nome VARCHAR(100) UNIQUE NOT NULL PRIMARY KEY,
    ramal INTEGER NOT NULL,
    splitter INTEGER,
    localizacao GEOMETRY(Point, 4326) NOT NULL
);

CREATE TABLE ceos (
    nome varchar(100) UNIQUE NOT NULL PRIMARY KEY,
    localizacao GEOMETRY(Point, 4326) NOT NULL
)
CREATE TABLE cabos_ (
    id SERIAL PRIMARY KEY,
    nome VARCHAR(100) NOT NULL,
    origem VARCHAR(100) REFERENCES ctos(nome) OR REFERENCES ceos(nome) OR REFERENCES pops(nome) ON DELETE CASCADE,
    destino VARCHAR(100) REFERENCES ctos(nome) OR REFERENCES ceos(nome) OR REFERENCES pops(nome) ON DELETE CASCADE,
    comprimento FLOAT NOT NULL,
    quantidade_fibras INTEGER NOT NULL,
    geom GEOMETRY(LineString, 4326) NOT NULL
)

CREATE TABLE pops (
    nome VARCHAR(100) UNIQUE NOT NULL PRIMARY KEY,
    portas_dio INTEGER NOT NULL,
    localizacao GEOMETRY(Point, 4326) NOT NULL
)

