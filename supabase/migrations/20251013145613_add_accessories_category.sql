-- Migration: Add accessories category for HomePod, AppleTV, Displays, and other Apple accessories
-- This expands the category_enum to support products beyond the original 5 categories

-- Add 'accessories' value to the existing category_enum type
-- Note: ALTER TYPE ... ADD VALUE cannot be run inside a transaction block
-- but Supabase migrations handle this correctly
ALTER TYPE category_enum ADD VALUE IF NOT EXISTS 'accessories';

-- Add comment for documentation
COMMENT ON TYPE category_enum IS 'Product categories: iphone, ipad, mac, watch, airpods, accessories (HomePod, AppleTV, Displays, etc.)';
