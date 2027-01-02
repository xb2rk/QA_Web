CREATE TABLE `qa_session_events` (
	`id` char(36) NOT NULL,
	`qa_session_id` char(36) NOT NULL,
	`actor_user_id` char(36),
	`action` enum('created','updated','completed','cancelled') NOT NULL,
	`from_status` enum('scheduled','completed','cancelled'),
	`to_status` enum('scheduled','completed','cancelled') NOT NULL,
	`changed_fields` json,
	`reason` varchar(500),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `qa_session_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `qa_sessions` ADD `idempotency_key` varchar(80);--> statement-breakpoint
ALTER TABLE `qa_sessions` ADD `payload_hash` char(64);--> statement-breakpoint
ALTER TABLE `qa_sessions` ADD CONSTRAINT `qa_sessions_creator_idempotency_unique` UNIQUE(`created_by`,`idempotency_key`);--> statement-breakpoint
ALTER TABLE `qa_session_events` ADD CONSTRAINT `qa_session_events_qa_session_id_qa_sessions_id_fk` FOREIGN KEY (`qa_session_id`) REFERENCES `qa_sessions`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `qa_session_events_session_created_idx` ON `qa_session_events` (`qa_session_id`,`created_at`,`id`);