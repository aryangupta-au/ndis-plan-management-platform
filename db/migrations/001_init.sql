-- 001_init.sql — initial schema.
-- The canonical DDL lives in db/schema.sql; run that file for a fresh
-- database, then apply later migrations in order. This migration exists
-- so the migration history starts from an explicit baseline.
\i ../schema.sql
