-- Runs once when the Postgres volume is first created: a separate DB for integration tests.
CREATE DATABASE cafe_test OWNER cafe;
