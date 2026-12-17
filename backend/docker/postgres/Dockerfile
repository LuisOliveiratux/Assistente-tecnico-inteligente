FROM pgvector/pgvector:0.8.7-pg16-bookworm

# Use the PostgreSQL-major-specific PostGIS package so both extensions share
# the same local database and persistent volume.
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-16-postgis-3 postgresql-16-postgis-3-scripts \
    && rm -rf /var/lib/apt/lists/*
