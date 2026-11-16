-- Runs once when the Postgres volume is first initialised.
-- The application database ("donate") is created by POSTGRES_DB.
CREATE ROLE dex WITH LOGIN PASSWORD 'dex';
CREATE DATABASE dex OWNER dex;
