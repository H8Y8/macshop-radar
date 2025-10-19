-- Migration: Add 'orange' to color_family_enum for iPhone 17 Pro Cosmic Orange
-- Fixes: "invalid input value for enum color_family_enum: 'orange'" error

-- Add 'orange' to the color_family_enum type
alter type color_family_enum add value 'orange';
