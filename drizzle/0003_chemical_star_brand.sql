CREATE TABLE `push_devices` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`address` text NOT NULL,
	`revision` text NOT NULL,
	`requests` integer NOT NULL,
	`invites` integer NOT NULL,
	`updated` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `push_devices_owner` ON `push_devices` (`owner`,`updated`);