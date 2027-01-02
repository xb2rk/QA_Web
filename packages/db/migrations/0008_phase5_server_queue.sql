CREATE TABLE `evidence_files` (
	`id` char(36) NOT NULL,
	`run_id` char(36) NOT NULL,
	`request_id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`storage_key` varchar(255) NOT NULL,
	`filename` varchar(255) NOT NULL,
	`mime_type` varchar(64) NOT NULL,
	`size_bytes` int NOT NULL,
	`sha256` char(64) NOT NULL,
	`uploaded_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `evidence_files_id` PRIMARY KEY(`id`),
	CONSTRAINT `evidence_files_storage_key_unique` UNIQUE(`storage_key`)
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`kind` varchar(48) NOT NULL,
	`title` varchar(255) NOT NULL,
	`body` varchar(500),
	`target_type` varchar(32) NOT NULL,
	`target_id` char(36) NOT NULL,
	`read_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `server_queue_state` (
	`id` char(36) NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `server_queue_state_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `server_run_events` (
	`id` char(36) NOT NULL,
	`run_id` char(36) NOT NULL,
	`request_id` char(36) NOT NULL,
	`actor_user_id` char(36),
	`action` enum('created','placed','rescheduled','unplaced','reordered','started','blocked','requeued','completed','cancelled') NOT NULL,
	`from_status` enum('queued','scheduled','in_progress','blocked','completed','cancelled'),
	`to_status` enum('queued','scheduled','in_progress','blocked','completed','cancelled') NOT NULL,
	`reason` varchar(500),
	`snapshot` json,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `server_run_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `server_runs` (
	`id` char(36) NOT NULL,
	`request_id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`mode` enum('test','draft') NOT NULL,
	`duration_minutes` int NOT NULL,
	`status` enum('queued','scheduled','in_progress','blocked','completed','cancelled') NOT NULL DEFAULT 'queued',
	`queue_position` int,
	`planned_lane` int,
	`planned_start_at` datetime(3),
	`planned_end_at` datetime(3),
	`actual_start_at` datetime(3),
	`actual_end_at` datetime(3),
	`blocked_at` datetime(3),
	`blocked_reason` varchar(500),
	`revision` int NOT NULL DEFAULT 1,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `server_runs_id` PRIMARY KEY(`id`),
	CONSTRAINT `server_runs_request_unique` UNIQUE(`request_id`),
	CONSTRAINT `server_runs_queue_position_check` CHECK(((`status` IN ('queued','scheduled') AND `queue_position` IS NOT NULL) OR (`status` NOT IN ('queued','scheduled') AND `queue_position` IS NULL))),
	CONSTRAINT `server_runs_lane_check` CHECK(`planned_lane` IS NULL OR `planned_lane` IN (1,2)),
	CONSTRAINT `server_runs_in_progress_check` CHECK(`status` <> 'in_progress' OR `actual_start_at` IS NOT NULL),
	CONSTRAINT `server_runs_blocked_check` CHECK(`status` <> 'blocked' OR (`blocked_at` IS NOT NULL AND `blocked_reason` IS NOT NULL)),
	CONSTRAINT `server_runs_completed_check` CHECK(`status` <> 'completed' OR `actual_end_at` IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE `evidence_files` ADD CONSTRAINT `evidence_files_run_id_server_runs_id_fk` FOREIGN KEY (`run_id`) REFERENCES `server_runs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `evidence_files` ADD CONSTRAINT `evidence_files_request_id_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `evidence_files` ADD CONSTRAINT `evidence_files_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `server_run_events` ADD CONSTRAINT `server_run_events_run_id_server_runs_id_fk` FOREIGN KEY (`run_id`) REFERENCES `server_runs`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `server_run_events` ADD CONSTRAINT `server_run_events_request_id_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `server_runs` ADD CONSTRAINT `server_runs_request_id_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `server_runs` ADD CONSTRAINT `server_runs_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `evidence_files_run_created_idx` ON `evidence_files` (`run_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `notifications_user_read_created_idx` ON `notifications` (`user_id`,`read_at`,`created_at`);--> statement-breakpoint
CREATE INDEX `notifications_user_created_idx` ON `notifications` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `server_run_events_run_created_idx` ON `server_run_events` (`run_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `server_runs_status_position_idx` ON `server_runs` (`status`,`queue_position`);--> statement-breakpoint
CREATE INDEX `server_runs_lane_start_idx` ON `server_runs` (`planned_lane`,`status`,`planned_start_at`);--> statement-breakpoint
CREATE INDEX `server_runs_project_status_idx` ON `server_runs` (`project_id`,`status`);