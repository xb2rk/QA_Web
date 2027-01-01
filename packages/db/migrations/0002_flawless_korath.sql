CREATE TABLE `project_qa_positions` (
	`id` char(36) NOT NULL,
	`project_id` char(36) NOT NULL,
	`user_id` char(36) NOT NULL,
	`position` enum('primary','secondary') NOT NULL,
	`assigned_by` char(36) NOT NULL,
	`created_at` datetime(3) NOT NULL,
	`updated_at` datetime(3) NOT NULL,
	CONSTRAINT `project_qa_positions_id` PRIMARY KEY(`id`),
	CONSTRAINT `project_qa_positions_project_position_unique` UNIQUE(`project_id`,`position`),
	CONSTRAINT `project_qa_positions_project_user_unique` UNIQUE(`project_id`,`user_id`)
);
--> statement-breakpoint
ALTER TABLE `projects` ADD `pic_user_id` char(36);--> statement-breakpoint
ALTER TABLE `project_qa_positions` ADD CONSTRAINT `project_qa_positions_project_id_projects_id_fk` FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON DELETE no action ON UPDATE no action;