CREATE TABLE `transaction` (
	`id` text PRIMARY KEY NOT NULL,
	`userId` text NOT NULL,
	`kind` text NOT NULL,
	`amount` integer NOT NULL,
	`category` text NOT NULL,
	`day` text NOT NULL,
	`note` text,
	`createdAt` integer NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "transaction_kind_check" CHECK("transaction"."kind" in ('in', 'out')),
	CONSTRAINT "transaction_amount_check" CHECK("transaction"."amount" > 0)
);
--> statement-breakpoint
CREATE INDEX `transaction_userId_day_idx` ON `transaction` (`userId`,`day`);