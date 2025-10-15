-- Fix: Allow null values for model and normalized_key
-- The previous migration file was empty when applied

ALTER TABLE listings ALTER COLUMN model DROP NOT NULL;
ALTER TABLE listings ALTER COLUMN normalized_key DROP NOT NULL;
