-- AlterTable payments
ALTER TABLE `payments` ADD COLUMN `membership_discount` DECIMAL(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE `payments` ADD COLUMN `membership_tier` VARCHAR(20) NULL;
ALTER TABLE `payments` ADD COLUMN `free_trainer_session_used` BOOLEAN NOT NULL DEFAULT false;

-- AlterTable slot_bookings
ALTER TABLE `slot_bookings` ADD COLUMN `free_trainer_session_used` BOOLEAN NOT NULL DEFAULT false;
