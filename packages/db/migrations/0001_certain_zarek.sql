CREATE TABLE `project_links` (
	`id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`title` varchar(160) NOT NULL,
	`url` varchar(1024) NOT NULL,
	`sort_order` int NOT NULL DEFAULT 0,
	`created_by` char(36) NOT NULL,
	`deleted_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `project_links_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `project_member_grants` (
	`id` char(36) NOT NULL,
	`member_id` char(36) NOT NULL,
	`capability` enum('schedule:read') NOT NULL,
	`granted_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	CONSTRAINT `project_member_grants_id` PRIMARY KEY(`id`),
	CONSTRAINT `project_member_grants_member_capability_unique` UNIQUE(`member_id`,`capability`)
);
--> statement-breakpoint
CREATE TABLE `project_members` (
	`id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`role` enum('manager','member','viewer') NOT NULL,
	`status` enum('active','inactive') NOT NULL DEFAULT 'active',
	`created_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `project_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `project_members_project_user_unique` UNIQUE(`project_id`,`user_id`)
);
--> statement-breakpoint
CREATE TABLE `projects` (
	`id` char(36) NOT NULL,
	`code` varchar(16) NOT NULL,
	`name` varchar(160) NOT NULL,
	`description` text,
	`status` enum('active','archived') NOT NULL DEFAULT 'active',
	`revision` int NOT NULL DEFAULT 1,
	`created_by` char(36) NOT NULL,
	`archived_at` datetime(3),
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `projects_id` PRIMARY KEY(`id`),
	CONSTRAINT `projects_code_unique` UNIQUE(`code`)
);
--> statement-breakpoint
ALTER TABLE `project_links` ADD CONSTRAINT `project_links_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `project_member_grants` ADD CONSTRAINT `project_member_grants_member_id_project_members_id_fk` FOREIGN KEY (`member_id`) REFERENCES `project_members`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `project_members` ADD CONSTRAINT `project_members_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `project_links_project_idx` ON `project_links` (`project_id`,`deleted_at`,`sort_order`);--> statement-breakpoint
CREATE INDEX `project_members_user_status_idx` ON `project_members` (`user_id`,`status`);--> statement-breakpoint
CREATE INDEX `project_members_project_status_idx` ON `project_members` (`project_id`,`status`);--> statement-breakpoint
CREATE INDEX `projects_status_idx` ON `projects` (`status`);