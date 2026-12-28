CREATE TABLE `jigsaw_art` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`created` integer NOT NULL,
	`subject` text,
	`style` text,
	`state` text NOT NULL,
	`jpeg` text,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `jigsaw_created` ON `jigsaw_art` (`created`,`owner`);--> statement-breakpoint
CREATE INDEX `jigsaw_owner_state` ON `jigsaw_art` (`owner`,`state`,`created`);