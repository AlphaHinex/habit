## Purpose

Persists per-session conversation history (text and camera-captured images) locally using IndexedDB so the records survive page reloads and can be reviewed for supervision purposes, and lets records be exported for offline review.

## ADDED Requirements

### Requirement: Persist conversation history locally

The system SHALL store each message (role, timestamp, text, and any attached image binary) in IndexedDB, associated with its session, and SHALL restore the active session on page load so history is not lost across reloads or app restarts.

#### Scenario: Message is persisted on send
- **WHEN** user sends a message or receives an AI response
- **THEN** the message is written to IndexedDB with its timestamp, role, text, image data if present, and session identifier

#### Scenario: History survives reload
- **WHEN** the page is reloaded or the app is restarted
- **THEN** the active session's conversation is displayed again

#### Scenario: Sessions are independent
- **WHEN** user creates a new session and sends messages there
- **THEN** the previous session's messages remain stored separately

### Requirement: Manage sessions

The system SHALL allow creating new sessions and listing them, and SHALL NOT provide any user-facing control to delete a session or delete individual messages. The only removal mechanism SHALL be the built-in special command (see Requirement: Cleanup command).

#### Scenario: No delete affordance
- **WHEN** user browses the session list or a conversation
- **THEN** no button or menu item is available to delete a session or a message

### Requirement: Cleanup command

The system SHALL provide a built-in special command that, when issued as a user message, deletes all sessions older than seven days. The command SHALL be the only way sessions are removed. The system SHALL confirm the outcome to the user.

#### Scenario: Run cleanup command
- **WHEN** user submits the special cleanup command as a message
- **THEN** all sessions whose most recent activity is older than seven days are removed from IndexedDB, and the system reports how many sessions were deleted

#### Scenario: Recent sessions are kept
- **WHEN** the cleanup command is run and a session is younger than seven days
- **THEN** that session is not removed

#### Scenario: Cleanup is the only removal path
- **WHEN** user has not issued the cleanup command
- **THEN** no existing session or message is removed

### Requirement: Review stored history

The system SHALL provide a history view where the user (or a supervisor) can browse sessions, see timestamps, text, and images, and switch the active session to view its messages.

#### Scenario: Browse and open a session
- **WHEN** user opens the history view and selects a session
- **THEN** that session's messages are displayed with timestamps and images and the session becomes active

### Requirement: Export conversation records

The system SHALL allow exporting stored conversation records as a Markdown file and allow exporting stored images as image files, so the records can be handed to a supervisor or moved off the device.

#### Scenario: Export history to Markdown
- **WHEN** user requests an export of a session or of all stored history
- **THEN** a Markdown file is generated containing each message with its timestamp, role, text, and image references, and the file is offered for download or share

#### Scenario: Export images
- **WHEN** user requests image export
- **THEN** the stored images are provided as downloadable/shareable image files

#### Scenario: Export when no history exists
- **WHEN** user requests an export and no records are stored
- **THEN** the system informs the user that there is nothing to export and does not produce an empty file
