-- Migration: Allow null values for model and normalized_key
-- Purpose: Support simplified parser that cannot extract full product details
-- This allows Edge Function to store basic listing data without complete normalization

-- Allow model to be nullable (simplified parser cannot extract model names)
ALTER TABLE listings ALTER COLUMN model DROP NOT NULL;

-- Allow normalized_key to be nullable (may not be available without full normalization)
ALTER TABLE listings ALTER COLUMN normalized_key DROP NOT NULL;

-- Update comment to reflect this change
COMMENT ON COLUMN listings.model IS 'Product model name (may be null for incomplete parsing)';
COMMENT ON COLUMN listings.normalized_key IS 'Standardized product key for grouping (may be null for incomplete parsing)';
