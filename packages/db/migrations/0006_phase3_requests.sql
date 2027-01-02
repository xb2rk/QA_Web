CREATE TABLE `qa_sessions` (
	`id` char(36) NOT NULL,
	`request_id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`assignee_id` char(36) NOT NULL,
	`starts_at` datetime(3) NOT NULL,
	`ends_at` datetime(3) NOT NULL,
	`status` enum('scheduled','completed','cancelled') NOT NULL DEFAULT 'scheduled',
	`note` varchar(1000),
	`created_by` char(36) NOT NULL,
	`completed_at` datetime(3),
	`completed_by` char(36),
	`cancelled_at` datetime(3),
	`cancelled_by` char(36),
	`cancel_reason` varchar(500),
	`revision` int NOT NULL DEFAULT 1,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `qa_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `qa_sessions_time_check` CHECK(`starts_at` < `ends_at`)
);
--> statement-breakpoint
CREATE TABLE `request_events` (
	`id` char(36) NOT NULL,
	`request_id` char(36) NOT NULL,
	`actor_user_id` char(36),
	`action` enum('created','updated','accepted','completed','cancelled') NOT NULL,
	`from_status` enum('submitted','accepted','completed','cancelled'),
	`to_status` enum('submitted','accepted','completed','cancelled') NOT NULL,
	`changed_fields` json,
	`reason` varchar(500),
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `request_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `requests` (
	`id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`kind` enum('qa','server') NOT NULL,
	`title` varchar(160) NOT NULL,
	`description` text NOT NULL DEFAULT (''),
	`priority` enum('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
	`requester_id` char(36) NOT NULL,
	`status` enum('submitted','accepted','completed','cancelled') NOT NULL DEFAULT 'submitted',
	`revision` int NOT NULL DEFAULT 1,
	`estimated_minutes` int,
	`mode` enum('test','draft'),
	`duration_minutes` int,
	`accepted_at` datetime(3),
	`accepted_by` char(36),
	`completed_at` datetime(3),
	`completed_by` char(36),
	`cancelled_at` datetime(3),
	`cancelled_by` char(36),
	`cancel_reason` varchar(500),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `requests_id` PRIMARY KEY(`id`),
	CONSTRAINT `requests_kind_fields_check` CHECK((`kind` = 'qa' AND `mode` IS NULL AND `duration_minutes` IS NULL) OR (`kind` = 'server' AND `estimated_minutes` IS NULL AND `mode` IS NOT NULL AND `duration_minutes` IS NOT NULL)),
	CONSTRAINT `requests_completed_check` CHECK(`status` <> 'completed' OR (`completed_at` IS NOT NULL AND `completed_by` IS NOT NULL AND `cancelled_at` IS NULL)),
	CONSTRAINT `requests_cancelled_check` CHECK(`status` <> 'cancelled' OR (`cancelled_at` IS NOT NULL AND `cancelled_by` IS NOT NULL AND `cancel_reason` IS NOT NULL))
);
--> statement-breakpoint
ALTER TABLE `qa_sessions` ADD CONSTRAINT `qa_sessions_request_id_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `qa_sessions` ADD CONSTRAINT `qa_sessions_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `request_events` ADD CONSTRAINT `request_events_request_id_requests_id_fk` FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `requests` ADD CONSTRAINT `requests_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `qa_sessions_assignee_status_time_idx` ON `qa_sessions` (`assignee_id`,`status`,`starts_at`,`ends_at`);--> statement-breakpoint
CREATE INDEX `qa_sessions_request_status_idx` ON `qa_sessions` (`request_id`,`status`);--> statement-breakpoint
CREATE INDEX `request_events_request_created_idx` ON `request_events` (`request_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `requests_project_status_priority_idx` ON `requests` (`project_id`,`status`,`priority`,`created_at`);--> statement-breakpoint
CREATE INDEX `requests_status_kind_priority_idx` ON `requests` (`status`,`kind`,`priority`,`created_at`);--> statement-breakpoint
CREATE INDEX `requests_requester_created_idx` ON `requests` (`requester_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `requests_status_created_idx` ON `requests` (`status`,`created_at`);