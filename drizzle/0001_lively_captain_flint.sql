CREATE TABLE `player_records` (
	`owner` text NOT NULL,
	`key` text NOT NULL,
	`value` text,
	`revision` integer NOT NULL,
	PRIMARY KEY(`owner`, `key`)
);
--> statement-breakpoint
CREATE TABLE `players` (
	`owner` text PRIMARY KEY NOT NULL,
	`tag` text NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `players_tag_unique` ON `players` (`tag`);