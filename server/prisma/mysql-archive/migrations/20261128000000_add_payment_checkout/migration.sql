-- AlterTable trainers
ALTER TABLE `trainers` ADD COLUMN `price_per_slot` DECIMAL(10, 2) NOT NULL DEFAULT 299.00;

-- AlterTable slot_bookings
ALTER TABLE `slot_bookings` ADD COLUMN `trainer_id` INTEGER NULL;
ALTER TABLE `slot_bookings` ADD CONSTRAINT `slot_bookings_trainer_id_fkey` FOREIGN KEY (`trainer_id`) REFERENCES `trainers`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateTable coupons
CREATE TABLE `coupons` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `code` VARCHAR(50) NOT NULL,
    `discount_type` ENUM('PERCENT', 'FLAT') NOT NULL DEFAULT 'PERCENT',
    `value` DECIMAL(10, 2) NOT NULL,
    `valid_from` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `valid_to` DATETIME(3) NOT NULL,
    `active` BOOLEAN NOT NULL DEFAULT true,
    `usage_limit` INTEGER NOT NULL DEFAULT 100,
    `used_count` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `coupons_code_key`(`code`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AlterTable payments
ALTER TABLE `payments` MODIFY `membership_id` INTEGER NULL;
ALTER TABLE `payments` ADD COLUMN `booking_id` INTEGER NULL;
ALTER TABLE `payments` ADD COLUMN `discount` DECIMAL(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE `payments` ADD COLUMN `coupon_code` VARCHAR(50) NULL;
ALTER TABLE `payments` ADD COLUMN `coupon_id` INTEGER NULL;
ALTER TABLE `payments` ADD COLUMN `final_amount` DECIMAL(10, 2) NOT NULL DEFAULT 0;
ALTER TABLE `payments` ADD COLUMN `transaction_id` VARCHAR(100) NULL;
ALTER TABLE `payments` ADD COLUMN `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3);
ALTER TABLE `payments` MODIFY `status` ENUM('PENDING', 'PAID', 'COMPLETED', 'FAILED', 'REFUNDED') NOT NULL DEFAULT 'PAID';

CREATE UNIQUE INDEX `payments_transaction_id_key` ON `payments`(`transaction_id`);
ALTER TABLE `payments` ADD CONSTRAINT `payments_booking_id_fkey` FOREIGN KEY (`booking_id`) REFERENCES `slot_bookings`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE `payments` ADD CONSTRAINT `payments_coupon_id_fkey` FOREIGN KEY (`coupon_id`) REFERENCES `coupons`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
