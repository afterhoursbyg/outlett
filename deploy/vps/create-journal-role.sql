\set ON_ERROR_STOP on
CREATE ROLE outlett_journal LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA drizzle TO outlett_journal;
GRANT SELECT ON drizzle.__drizzle_migrations TO outlett_journal;
ALTER ROLE outlett_journal SET default_transaction_read_only = on;
