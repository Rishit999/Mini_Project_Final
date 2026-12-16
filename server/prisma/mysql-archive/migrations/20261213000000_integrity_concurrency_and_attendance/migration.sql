-- AlterTable memberships
ALTER TABLE `memberships` ADD COLUMN `duration_months` INTEGER NOT NULL DEFAULT 1;

-- AlterTable payments
ALTER TABLE `payments`
    ADD COLUMN `refund_amount` DECIMAL(10, 2) NULL,
    ADD COLUMN `refunded_at` DATETIME(3) NULL,
    ADD COLUMN `is_test` BOOLEAN NOT NULL DEFAULT false,
    MODIFY COLUMN `status` ENUM('PENDING', 'PAID', 'COMPLETED', 'FAILED', 'REFUND_PENDING', 'REFUNDED', 'REFUND_FAILED') NOT NULL DEFAULT 'PAID';

-- Reconcile payments.membership_id foreign key ON DELETE SET NULL
ALTER TABLE `payments` DROP FOREIGN KEY `payments_membership_id_fkey`;
ALTER TABLE `payments` ADD CONSTRAINT `payments_membership_id_fkey` FOREIGN KEY (`membership_id`) REFERENCES `memberships`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable slot_bookings: allow rebooking after cancellation while enforcing one active booking per member+slot
ALTER TABLE `slot_bookings`
    ADD COLUMN `active_booking_key` VARCHAR(64) NULL,
    ADD COLUMN `checked_out_at` DATETIME(3) NULL,
    ADD COLUMN `cancel_reason` VARCHAR(255) NULL;

UPDATE `slot_bookings`
SET `active_booking_key` = CONCAT(`member_id`, ':', `slot_id`)
WHERE `status` IN ('CONFIRMED', 'PENDING', 'COMPLETED');

CREATE INDEX `slot_bookings_member_id_slot_id_idx` ON `slot_bookings`(`member_id`, `slot_id`);
CREATE INDEX `slot_bookings_slot_id_idx` ON `slot_bookings`(`slot_id`);
DROP INDEX `slot_bookings_member_id_slot_id_key` ON `slot_bookings`;
CREATE UNIQUE INDEX `slot_bookings_active_booking_key_key` ON `slot_bookings`(`active_booking_key`);

-- CreateTable idempotency_records
CREATE TABLE `idempotency_records` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `member_id` INTEGER NOT NULL,
    `scope` VARCHAR(50) NOT NULL,
    `key` VARCHAR(128) NOT NULL,
    `request_hash` VARCHAR(64) NOT NULL,
    `status_code` INTEGER NOT NULL,
    `response_json` JSON NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `idempotency_records_member_id_scope_key_key`(`member_id`, `scope`, `key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Integrity CHECK constraints (MySQL 8.0.16+)
ALTER TABLE `gym_slots` ADD CONSTRAINT `chk_gym_slots_capacity_pos` CHECK (`capacity` > 0);
ALTER TABLE `gym_slots` ADD CONSTRAINT `chk_gym_slots_booked_bounds` CHECK (`booked_count` >= 0 AND `booked_count` <= `capacity`);
ALTER TABLE `gym_sections` ADD CONSTRAINT `chk_gym_sections_occupancy_nonneg` CHECK (`current_occupancy` >= 0);
ALTER TABLE `coupons` ADD CONSTRAINT `chk_coupons_usage_bounds` CHECK (`used_count` >= 0 AND `used_count` <= `usage_limit`);
