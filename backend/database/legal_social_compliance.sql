-- Vibe: migração aditiva para conformidade, privacidade e recursos sociais.
-- Execute em janela de manutenção e faça backup antes de aplicar.
ALTER TABLE users
    ADD COLUMN birth_date DATE NULL,
    ADD COLUMN terms_accepted_at DATETIME NULL,
    ADD COLUMN terms_version VARCHAR(20) NULL,
    ADD COLUMN accepted_ip VARCHAR(45) NULL,
    ADD COLUMN is_admin TINYINT(1) NOT NULL DEFAULT 0,
    ADD COLUMN allow_downloads TINYINT(1) NOT NULL DEFAULT 1,
    ADD COLUMN comment_policy ENUM('everyone', 'followers', 'none') NOT NULL DEFAULT 'everyone',
    ADD COLUMN hidden_words JSON NULL,
    ADD COLUMN suspended_at DATETIME NULL;

ALTER TABLE videos
    ADD COLUMN status ENUM('published', 'draft') NOT NULL DEFAULT 'published',
    ADD INDEX videos_status_index (status);

CREATE TABLE user_blocks (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    blocker_id BIGINT UNSIGNED NOT NULL,
    blocked_id BIGINT UNSIGNED NOT NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY user_blocks_blocker_blocked_unique (blocker_id, blocked_id),
    INDEX user_blocks_blocked_blocker_index (blocked_id, blocker_id),
    CONSTRAINT user_blocks_blocker_fk FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT user_blocks_blocked_fk FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE follow_requests (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    requester_id BIGINT UNSIGNED NOT NULL,
    requested_id BIGINT UNSIGNED NOT NULL,
    status ENUM('pending', 'accepted', 'rejected') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY follow_requests_requester_requested_unique (requester_id, requested_id),
    INDEX follow_requests_requested_status_index (requested_id, status),
    CONSTRAINT follow_requests_requester_fk FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT follow_requests_requested_fk FOREIGN KEY (requested_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE messages (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    sender_id BIGINT UNSIGNED NOT NULL,
    receiver_id BIGINT UNSIGNED NOT NULL,
    body TEXT NOT NULL,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    INDEX messages_receiver_read_created_index (receiver_id, read_at, created_at),
    INDEX messages_sender_receiver_created_index (sender_id, receiver_id, created_at),
    CONSTRAINT messages_sender_fk FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT messages_receiver_fk FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE reports (
    id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    reporter_id BIGINT UNSIGNED NOT NULL,
    target_type ENUM('video', 'comment', 'user') NOT NULL,
    target_id BIGINT UNSIGNED NOT NULL,
    reason VARCHAR(40) NOT NULL,
    details TEXT NULL,
    status ENUM('pending', 'reviewed', 'dismissed') NOT NULL DEFAULT 'pending',
    created_at TIMESTAMP NULL,
    updated_at TIMESTAMP NULL,
    UNIQUE KEY reports_reporter_target_unique (reporter_id, target_type, target_id),
    INDEX reports_status_created_index (status, created_at),
    INDEX reports_target_index (target_type, target_id),
    CONSTRAINT reports_reporter_fk FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Mantém no novo fluxo as denúncias que já existiam em video_reports.
INSERT IGNORE INTO reports
    (reporter_id, target_type, target_id, reason, details, status, created_at, updated_at)
SELECT user_id,
       IF(comment_id IS NULL, 'video', 'comment'),
       COALESCE(comment_id, video_id),
       IF(reason IN ('spam', 'hate', 'nudity', 'violence', 'copyright', 'minor', 'other'), reason, 'other'),
       NULL,
       CASE WHEN status IN ('pending', 'review') THEN 'pending'
            WHEN status = 'dismissed' THEN 'dismissed'
            ELSE 'reviewed' END,
       created_at,
       updated_at
FROM video_reports;
