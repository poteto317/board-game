ALTER TABLE `rooms` ADD `audience` text;--> statement-breakpoint
ALTER TABLE `rooms` ADD `audience_key` text;--> statement-breakpoint
CREATE UNIQUE INDEX `rooms_audience_key` ON `rooms` (`audience_key`);