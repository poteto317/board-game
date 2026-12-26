CREATE TABLE `friendships` (
	`id` text PRIMARY KEY NOT NULL,
	`a` text NOT NULL,
	`b` text NOT NULL,
	`sender` text NOT NULL,
	`accepted` integer NOT NULL,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `friendships_pair` ON `friendships` (`a`,`b`);--> statement-breakpoint
CREATE INDEX `friendships_b` ON `friendships` (`b`);--> statement-breakpoint
ALTER TABLE `rooms` ADD `friendship` text;--> statement-breakpoint
ALTER TABLE `rooms` ADD `invitation` text;--> statement-breakpoint
CREATE INDEX `rooms_friendship` ON `rooms` (`friendship`);--> statement-breakpoint
CREATE UNIQUE INDEX `rooms_invitation` ON `rooms` (`invitation`);